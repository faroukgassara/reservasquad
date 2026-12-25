import { BadRequestException, Injectable } from '@nestjs/common';
import { EPosProductType, Prisma } from 'src/generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { PosCatalogService } from './pos-catalog.service';
import { round3, toTunisDayKey } from './pos.utils';
import { soldItems } from './sold-items';

export interface ProductStatsRange {
  startDate?: string;
  endDate?: string;
}

interface MarginTotals {
  unitsSold: number;
  revenue: number;
  ordersCount: number;
  /** Margin over the lines whose cost was known; null when none was. */
  margin: number | null;
  marginPct: number | null;
  costOfSales: number;
  /** Share of the revenue whose cost is known (0-100); null without sales. */
  costCoveragePct: number | null;
}

interface MarginRow {
  unitsSold: number | string | null;
  revenue: number | string | null;
  ordersCount: number | null;
  knownRevenue: number | string | null;
  knownCost: number | string | null;
  knownLines: number | null;
}

const MAX_BULK_IDS = 100;
const SESSION_TREND_MAX_DAYS = 35;

const MARGIN_COLUMNS = Prisma.sql`
  COALESCE(SUM(item."quantity"), 0) AS "unitsSold",
  COALESCE(SUM(item."amount"), 0) AS "revenue",
  COUNT(DISTINCT item."ticketId")::int AS "ordersCount",
  COALESCE(SUM(item."amount") FILTER (WHERE item."cost" IS NOT NULL), 0) AS "knownRevenue",
  COALESCE(SUM(item."cost"), 0) AS "knownCost",
  COUNT(item."cost")::int AS "knownLines"`;

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function toMarginTotals(row: MarginRow | undefined): MarginTotals {
  const revenue = round3(Number(row?.revenue ?? 0));
  const knownRevenue = round3(Number(row?.knownRevenue ?? 0));
  const knownCost = round3(Number(row?.knownCost ?? 0));
  const margin = Number(row?.knownLines ?? 0) > 0 ? round3(knownRevenue - knownCost) : null;
  return {
    unitsSold: round3(Number(row?.unitsSold ?? 0)),
    revenue,
    ordersCount: Number(row?.ordersCount ?? 0),
    margin,
    marginPct: margin !== null && knownRevenue !== 0 ? round2((margin / knownRevenue) * 100) : null,
    costOfSales: knownCost,
    costCoveragePct: revenue !== 0 ? round2(Math.min(100, (knownRevenue / revenue) * 100)) : null,
  };
}

function dayLabel(dayKey: string): string {
  const [, month, day] = dayKey.split('-').map(Number);
  return `${day} ${MONTH_NAMES[month - 1] ?? ''}`.trim();
}

function monthLabel(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number);
  return `${MONTH_NAMES[month - 1] ?? ''} ${year}`.trim();
}

/**
 * Product sales statistics with margins: what soldItems says, dated on the Tunisian day the session closed,
 * like Sales Analytics. Margins use the cost frozen on each sale line, so a later cost change never rewrites
 * past figures.
 */
@Injectable()
export class PosProductStatsService {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly catalogService: PosCatalogService,
  ) {}

  private soldWhere(range: ProductStatsRange, productFilter: Prisma.Sql): Prisma.Sql {
    const clauses: Prisma.Sql[] = [Prisma.sql`item."closingDay" IS NOT NULL`, productFilter];
    const startDay = toTunisDayKey(range.startDate);
    const endDay = toTunisDayKey(range.endDate);
    if (startDay) clauses.push(Prisma.sql`item."closingDay" >= ${startDay}::date`);
    if (endDay) clauses.push(Prisma.sql`item."closingDay" <= ${endDay}::date`);
    return Prisma.join(clauses, ' AND ');
  }

  private async loadSales(range: ProductStatsRange, productFilter: Prisma.Sql) {
    const startDay = toTunisDayKey(range.startDate);
    const endDay = toTunisDayKey(range.endDate);
    const perSession =
      !!startDay &&
      !!endDay &&
      (Date.parse(endDay) - Date.parse(startDay)) / 86_400_000 <= SESSION_TREND_MAX_DAYS;

    // A row for each session or month, and one with no period for the total.
    const rows = await this.prismaService.$queryRaw<
      Array<MarginRow & { period: string | null; sessionNumber: number; closeDay: string }>
    >(Prisma.sql`
      SELECT ${perSession ? Prisma.sql`ps."id"` : Prisma.sql`TO_CHAR(item."closingDay", 'YYYY-MM')`} AS "period",
             MIN(ps."number") AS "sessionNumber",
             TO_CHAR(MIN(item."closingDay"), 'YYYY-MM-DD') AS "closeDay",
             ${MARGIN_COLUMNS}
      FROM ${soldItems(new Date())} item
      JOIN "PosSession" ps ON ps."id" = item."sessionId"
      WHERE ${this.soldWhere(range, productFilter)}
      GROUP BY ROLLUP (1)
      ORDER BY MIN(ps."closedAt")`);

    const sales = toMarginTotals(rows.find((row) => row.period === null));
    return {
      granularity: perSession ? ('session' as const) : ('month' as const),
      sales: {
        ...sales,
        avgSellingPrice: sales.unitsSold > 0 ? round3(sales.revenue / sales.unitsSold) : null,
      },
      trend: rows.flatMap((row) => {
        if (row.period === null) return [];
        const totals = toMarginTotals(row);
        return {
          key: row.period,
          label: perSession ? `#${row.sessionNumber} · ${dayLabel(row.closeDay)}` : monthLabel(row.period),
          unitsSold: totals.unitsSold,
          revenue: totals.revenue,
          margin: totals.margin,
        };
      }),
    };
  }

  async getProductStats(id: string, range: ProductStatsRange) {
    const [product, { granularity, sales, trend }, purchases, lastPurchase, stock] = await Promise.all([
      this.catalogService.getProductById(id),
      this.loadSales(range, Prisma.sql`item."productId" = ${id}`),
      this.prismaService.$queryRaw<
        Array<{ bought: number | string | null; costedQty: number | string | null; totalSpent: number | string | null }>
      >(Prisma.sql`
        SELECT
          COALESCE(SUM("quantity"), 0)::numeric AS "bought",
          COALESCE(SUM(CASE WHEN "unitCost" > 0 THEN "quantity" END), 0)::numeric AS "costedQty",
          COALESCE(SUM(CASE WHEN "unitCost" > 0 THEN "quantity" * "unitCost" END), 0)::numeric AS "totalSpent"
        FROM "PosStockEntry"
        WHERE "productId" = ${id}`),
      this.prismaService.posStockEntry.findFirst({
        where: { productId: id, unitCost: { gt: 0 } },
        orderBy: { createdAt: 'desc' },
        select: { unitCost: true, createdAt: true },
      }),
      this.catalogService.getStockMovements(id),
    ]);

    const costedQty = Number(purchases[0]?.costedQty ?? 0);
    const totalSpent = round3(Number(purchases[0]?.totalSpent ?? 0));
    const currentCost = Number(product.cost);

    return {
      granularity,
      sales,
      trend,
      purchases: {
        bought: round3(Number(purchases[0]?.bought ?? 0)),
        totalSpent,
        avgPurchaseCost: costedQty > 0 ? round3(totalSpent / costedQty) : null,
        lastPurchaseCost: lastPurchase ? round3(Number(lastPurchase.unitCost)) : null,
        lastPurchaseAt: lastPurchase?.createdAt.toISOString() ?? null,
      },
      stock: {
        stock: stock.stock,
        sold: stock.sold,
        currentCost: currentCost > 0 ? round3(currentCost) : null,
      },
    };
  }

  /** Aggregate figures over the products of a category (or the whole catalogue when no category is given), optionally narrowed to one product type. */
  async getCatalogStats(range: ProductStatsRange, categoryId?: string, type?: EPosProductType) {
    const scope = Prisma.sql`
      SELECT "id" FROM "PosProduct"
      WHERE ${Prisma.join(
        [
          Prisma.sql`"deletedAt" IS NULL`,
          ...(categoryId ? [Prisma.sql`"categoryId" = ${categoryId}`] : []),
          ...(type ? [Prisma.sql`"type" = ${type}`] : []),
        ],
        ' AND ',
      )}`;

    const [{ granularity, sales, trend }, purchases, soldRows, stockRows] = await Promise.all([
      this.loadSales(range, Prisma.sql`item."productId" IN (${scope})`),
      this.prismaService.$queryRaw<
        Array<{ bought: number | string | null; costedQty: number | string | null; totalSpent: number | string | null }>
      >(Prisma.sql`
        SELECT
          COALESCE(SUM("quantity"), 0)::numeric AS "bought",
          COALESCE(SUM(CASE WHEN "unitCost" > 0 THEN "quantity" END), 0)::numeric AS "costedQty",
          COALESCE(SUM(CASE WHEN "unitCost" > 0 THEN "quantity" * "unitCost" END), 0)::numeric AS "totalSpent"
        FROM "PosStockEntry"
        WHERE "productId" IN (${scope})`),
      this.prismaService.$queryRaw<Array<{ sold: number | string | null }>>(Prisma.sql`
        SELECT COALESCE(SUM(item."quantity"), 0) AS "sold"
        FROM ${soldItems(new Date())} item
        WHERE ${this.soldWhere({}, Prisma.sql`item."productId" IN (${scope})`)}`),
      // Only a STOCKABLE product has a stock: the quantity of the others just goes down as they are sold.
      this.prismaService.posProduct.aggregate({
        where: {
          deletedAt: null,
          ...(categoryId ? { categoryId } : {}),
          AND: [{ type: 'STOCKABLE' }, ...(type ? [{ type }] : [])],
        },
        _sum: { stockQty: true },
      }),
    ]);

    const costedQty = Number(purchases[0]?.costedQty ?? 0);
    const totalSpent = round3(Number(purchases[0]?.totalSpent ?? 0));

    return {
      granularity,
      sales,
      trend,
      purchases: {
        bought: round3(Number(purchases[0]?.bought ?? 0)),
        totalSpent,
        avgPurchaseCost: costedQty > 0 ? round3(totalSpent / costedQty) : null,
        lastPurchaseCost: null,
        lastPurchaseAt: null,
      },
      stock: {
        stock: round3(Number(stockRows._sum.stockQty ?? 0)),
        sold: round3(Number(soldRows[0]?.sold ?? 0)),
        currentCost: null,
      },
    };
  }

  /** Compact per-product figures for the products list. */
  async getProductsStats(idsParam: string | undefined, range: ProductStatsRange) {
    const ids = [...new Set((idsParam ?? '').split(',').map((id) => id.trim()).filter(Boolean))];
    if (ids.length === 0) return [];
    if (ids.length > MAX_BULK_IDS) throw new BadRequestException(`At most ${MAX_BULK_IDS} products at once`);

    const rows = await this.prismaService.$queryRaw<Array<MarginRow & { productId: string }>>(Prisma.sql`
      SELECT item."productId", ${MARGIN_COLUMNS}
      FROM ${soldItems(new Date())} item
      WHERE ${this.soldWhere(range, Prisma.sql`item."productId" IN (${Prisma.join(ids)})`)}
      GROUP BY item."productId"`);

    return rows.map((row) => {
      const totals = toMarginTotals(row);
      return {
        productId: row.productId,
        unitsSold: totals.unitsSold,
        revenue: totals.revenue,
        margin: totals.margin,
        marginPct: totals.marginPct,
        costCoveragePct: totals.costCoveragePct,
      };
    });
  }
}
