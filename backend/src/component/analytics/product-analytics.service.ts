import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { ProductAnalyticsQueryDto } from './dto/product-analytics-query.dto';
import { toTunisDayKey } from '../pos/pos.utils';
import { soldItems } from '../pos/sold-items';

export interface ProductLeaderboardItem {
  rank: number;
  productId: string;
  productName: string;
  categoryName: string | null;
  imageUrl: string | null;
  price: number;
  unitsSold: number;
  totalRevenue: number;
  ordersCount: number;
  percentageOfTotalSales: number;
}

export interface MonthlySalesTrendItem {
  month: string; // '2026-01', or the session id when grouped per session
  label: string; // 'Jan 2026' or '#569 · 1 Oct'
  unitsSold: number;
  totalRevenue: number;
  ordersCount: number;
  sessionNumber?: number;
  openedAt?: string;
  closedAt?: string;
}

export interface ProductAnalyticsSummary {
  totalUnitsSold: number;
  totalRevenue: number;
  totalOrdersCount: number;
  productsCount: number;
  sessionsCount: number;
}

export interface ProductBreakdownDetails {
  product: {
    id: string;
    name: string;
    imageUrl: string | null;
    price: number;
    cost: number;
    stockQty: number;
    categoryName: string | null;
  };
  totalUnitsSold: number;
  totalRevenue: number;
  ordersCount: number;
  monthlyTrends: MonthlySalesTrendItem[];
}

export interface ProductAnalyticsResponse {
  timeframe: {
    startDate: string | null;
    endDate: string | null;
    limit: number | null;
    granularity: 'session' | 'month';
  };
  summary: ProductAnalyticsSummary;
  topSellingByQuantity: ProductLeaderboardItem[];
  topSellingByRevenue: ProductLeaderboardItem[];
  monthlyTrends: MonthlySalesTrendItem[];
  productBreakdown: ProductBreakdownDetails | null;
}

/** Category filter value for lines that belong to no catalog category. */
const OTHER_CATEGORY_ID = '__other__';

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function round3(val: number): number {
  return Math.round(val * 1000) / 1000;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

function parseBoundDate(input?: string, bound?: 'start' | 'end'): Date | undefined {
  if (!input) return undefined;
  const trimmed = input.trim();
  if (!trimmed) return undefined;

  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return undefined;

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    if (bound === 'start') {
      d.setUTCHours(0, 0, 0, 0);
    } else if (bound === 'end') {
      d.setUTCHours(23, 59, 59, 999);
    }
  }
  return d;
}

function formatMonthLabelFromKey(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const year = Number(yearStr);
  const monthIdx = Number(monthStr) - 1;
  if (!Number.isNaN(year) && monthIdx >= 0 && monthIdx < 12) {
    return `${MONTH_NAMES[monthIdx]} ${year}`;
  }
  return monthKey;
}

function formatDayLabelFromKey(dateKey: string): string {
  const [, monthStr, dayStr] = dateKey.split('-');
  const monthIdx = Number(monthStr) - 1;
  const day = Number(dayStr);
  if (!Number.isNaN(day) && monthIdx >= 0 && monthIdx < 12) {
    return `${day} ${MONTH_NAMES[monthIdx]}`;
  }
  return dateKey;
}

@Injectable()
export class ProductAnalyticsService {
  constructor(private readonly prismaService: PrismaService) {}

  async getProductAnalytics(query: ProductAnalyticsQueryDto): Promise<ProductAnalyticsResponse> {
    const startDate = parseBoundDate(query.startDate, 'start');
    const endDate = parseBoundDate(query.endDate, 'end');
    const limit = query.limit && query.limit > 0 ? query.limit : null;
    const productId = query.productId?.trim() || undefined;

    const categoryId = query.categoryId?.trim() || undefined;

    // Check product existence if productId is specified
    let targetProduct: {
      id: string;
      name: string;
      imageUrl: string | null;
      price: Prisma.Decimal;
      cost: Prisma.Decimal;
      stockQty: Prisma.Decimal;
      category: { name: string } | null;
    } | null = null;

    if (productId) {
      targetProduct = await this.prismaService.posProduct.findUnique({
        where: { id: productId },
        select: {
          id: true,
          name: true,
          imageUrl: true,
          price: true,
          cost: true,
          stockQty: true,
          category: { select: { name: true } },
        },
      });
      if (!targetProduct) {
        throw new NotFoundException(`Product with ID "${productId}" not found`);
      }
    }

    // Every figure comes from closed Caisse sessions, dated on the Tunisian day they closed (like their daily income entry).
    const now = new Date();
    const startDay = toTunisDayKey(query.startDate);
    const endDay = toTunisDayKey(query.endDate);
    const inPeriod = (closingDay: Prisma.Sql) =>
      Prisma.join(
        [
          Prisma.sql`${closingDay} IS NOT NULL`,
          ...(startDay ? [Prisma.sql`${closingDay} >= ${startDay}::date`] : []),
          ...(endDay ? [Prisma.sql`${closingDay} <= ${endDay}::date`] : []),
        ],
        ' AND ',
      );

    const scopeParts: Prisma.Sql[] = [];
    if (productId) scopeParts.push(Prisma.sql`"productId" = ${productId}`);
    if (categoryId === OTHER_CATEGORY_ID) scopeParts.push(Prisma.sql`"categoryId" IS NULL`);
    else if (categoryId) scopeParts.push(Prisma.sql`"categoryId" = ${categoryId}`);
    const scopeFilter = scopeParts.length > 0 ? Prisma.join(scopeParts, ' AND ') : Prisma.sql`TRUE`;

    // One product keeps its own line total. "Other" also receives whatever collected cash
    // the lines do not explain, so the category cards add up to the session total.
    const sliceOfCollected = !productId && (!categoryId || categoryId === OTHER_CATEGORY_ID);
    const showCollectedTotal = !productId && !categoryId;

    // Trends: one point per closed session for short ranges, one point per closing month otherwise
    const perSession =
      query.interval === 'day' ||
      (query.interval !== 'month' &&
        !!startDate &&
        !!endDate &&
        endDate.getTime() - startDate.getTime() <= 35 * 86400 * 1000);

    const periodKey = perSession
      ? Prisma.sql`"sessionId"`
      : Prisma.sql`TO_CHAR("saleDate", 'YYYY-MM')`;

    // 1. What was sold, in one pass: the total, a row per product and a row per period. No live category is
    // "Other"; a room is priced by the hour.
    const soldQuery = Prisma.sql`
      WITH attributed AS (
        SELECT
          COALESCE(item."productId", 'doc:' || md5(lower(item."name"))) AS "productId",
          item."name" AS "productName",
          p."imageUrl",
          COALESCE(p."price", room."pricePerHour", item."unitPrice") AS "currentPrice",
          c."id" AS "categoryId",
          c."name" AS "categoryName",
          item."quantity",
          item."amount" AS "revenue",
          item."closingDay" AS "saleDate",
          item."sessionId",
          item."ticketId" AS "orderId"
        FROM ${soldItems(now)} item
        LEFT JOIN "PosProduct" p ON p."id" = item."productId"
        LEFT JOIN "PosCategory" c ON c."id" = p."categoryId" AND c."deletedAt" IS NULL
        LEFT JOIN "Room" room ON room."id" = item."roomId"
        WHERE ${inPeriod(Prisma.sql`item."closingDay"`)}
      )
      SELECT
        "productId",
        ${periodKey} AS "period",
        MIN("productName") AS "productName",
        MIN("imageUrl") AS "imageUrl",
        MAX("currentPrice") AS "price",
        MIN("categoryName") AS "categoryName",
        COALESCE(SUM("quantity") FILTER (WHERE ${scopeFilter}), 0) AS "unitsSold",
        COALESCE(SUM("revenue") FILTER (WHERE ${scopeFilter}), 0) AS "totalRevenue",
        COUNT(DISTINCT "orderId") FILTER (WHERE ${scopeFilter})::int AS "ordersCount",
        COUNT(DISTINCT "productId") FILTER (WHERE ${scopeFilter})::int AS "productsCount",
        COALESCE(SUM("revenue"), 0) AS "attributedRevenue"
      FROM attributed
      GROUP BY GROUPING SETS ((), ("productId"), (2))
    `;

    // Same formula as the session closing summary: cash (minus change given) + bank payments.
    const closingDay = Prisma.sql`(ps."closedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Tunis')::date`;
    const sessionRevenueCte = Prisma.sql`
      WITH session_revenue AS (
        SELECT
          ps."id" AS "sessionId",
          ps."number" AS "sessionNumber",
          ps."openedAt" AS "openedAt",
          ps."closedAt" AS "closedAt",
          ${closingDay} AS "saleDate",
          (
            COALESCE((
              SELECT SUM(pp."amount")
              FROM "PosPayment" pp
              JOIN "PosOrder" o ON o."id" = pp."orderId"
              WHERE o."sessionId" = ps."id" AND pp."method" IN ('CASH', 'BANK')
            ), 0)
            - COALESCE((SELECT SUM(o."change") FROM "PosOrder" o WHERE o."sessionId" = ps."id"), 0)
          )::numeric AS "revenue"
        FROM "PosSession" ps
        WHERE ps."status" = 'CLOSED' AND ps."closedAt" <= ${now} AND ${inPeriod(closingDay)}
      )
    `;

    // 2. What the till collected
    const sessionSummaryQuery = Prisma.sql`
      ${sessionRevenueCte}
      SELECT
        COALESCE(SUM("revenue"), 0)::numeric AS "totalRevenue",
        COUNT(*)::int AS "sessionsCount"
      FROM session_revenue
    `;

    const sessionTrendsQuery = Prisma.sql`
      ${sessionRevenueCte}
      SELECT
        ${periodKey} AS "period",
        MIN("sessionNumber")::int AS "sessionNumber",
        MIN("openedAt") AS "openedAt",
        MAX("closedAt") AS "closedAt",
        TO_CHAR(MAX("saleDate"), 'YYYY-MM-DD') AS "closeDay",
        COALESCE(SUM("revenue"), 0)::numeric AS "totalRevenue"
      FROM session_revenue
      GROUP BY 1
      ORDER BY MAX("closedAt") ASC
    `;

    // Execute queries in parallel
    const [soldRows, sessionSummaryRows, sessionTrendRows] = await Promise.all([
      this.prismaService.$queryRaw<
        Array<{
          productId: string | null;
          period: string | null;
          productName: string;
          imageUrl: string | null;
          price: number | string | null;
          categoryName: string | null;
          unitsSold: number | string;
          totalRevenue: number | string;
          ordersCount: number;
          productsCount: number;
          attributedRevenue: number | string;
        }>
      >(soldQuery),
      this.prismaService.$queryRaw<
        Array<{ totalRevenue: number | string | null; sessionsCount: number | null }>
      >(sessionSummaryQuery),
      this.prismaService.$queryRaw<
        Array<{
          period: string;
          sessionNumber: number;
          openedAt: Date;
          closedAt: Date;
          closeDay: string;
          totalRevenue: number | string | null;
        }>
      >(sessionTrendsQuery),
    ]);

    const sold = soldRows.find((row) => row.productId === null && row.period === null);
    const totalUnitsSold = round3(Number(sold?.unitsSold ?? 0));
    const lineRevenue = round3(Number(sold?.totalRevenue ?? 0));
    const totalOrdersCount = sold?.ordersCount ?? 0;
    const productsCount = sold?.productsCount ?? 0;
    const sessionRevenue = round3(Number(sessionSummaryRows[0]?.totalRevenue ?? 0));
    const sessionsCount = Number(sessionSummaryRows[0]?.sessionsCount ?? 0);
    const attributedRevenue = round3(Number(sold?.attributedRevenue ?? 0));
    // Cash the lines do not explain (rounding, or a payment with no line) stays in Other.
    const residual = round3(sessionRevenue - attributedRevenue);
    const totalRevenue = showCollectedTotal
      ? sessionRevenue
      : sliceOfCollected
        ? round3(lineRevenue + residual)
        : lineRevenue;

    const summary: ProductAnalyticsSummary = {
      totalUnitsSold,
      totalRevenue,
      totalOrdersCount,
      productsCount,
      sessionsCount,
    };

    // Parse and normalize product rows
    const normalizedProducts = soldRows.flatMap((row) => {
      const units = round3(Number(row.unitsSold));
      const rev = round3(Number(row.totalRevenue));
      if (row.productId === null || (units === 0 && rev === 0)) return [];
      const pct = totalRevenue > 0 ? round2((rev / totalRevenue) * 100) : 0;
      return {
        productId: row.productId,
        productName: row.productName,
        categoryName: row.categoryName,
        imageUrl: row.imageUrl,
        price: round3(Number(row.price ?? 0)),
        unitsSold: units,
        totalRevenue: rev,
        ordersCount: row.ordersCount,
        percentageOfTotalSales: pct,
      };
    });

    // Ranked by Quantity Sold
    const sortedByQuantity = [...normalizedProducts].sort((a, b) => {
      if (b.unitsSold !== a.unitsSold) return b.unitsSold - a.unitsSold;
      return b.totalRevenue - a.totalRevenue;
    });
    const topSellingByQuantity: ProductLeaderboardItem[] = (
      limit ? sortedByQuantity.slice(0, limit) : sortedByQuantity
    ).map((item, idx) => ({ ...item, rank: idx + 1 }));

    // Ranked by Revenue Generated
    const sortedByRevenue = [...normalizedProducts].sort((a, b) => {
      if (b.totalRevenue !== a.totalRevenue) return b.totalRevenue - a.totalRevenue;
      return b.unitsSold - a.unitsSold;
    });
    const topSellingByRevenue: ProductLeaderboardItem[] = (
      limit ? sortedByRevenue.slice(0, limit) : sortedByRevenue
    ).map((item, idx) => ({ ...item, rank: idx + 1 }));

    // Units come from the attributed lines. Amounts are the collected cash for that slice.
    const linePeriods = new Map(soldRows.filter((row) => row.period !== null).map((row) => [row.period, row]));
    const sessionPeriods = new Map(sessionTrendRows.map((row) => [row.period, row]));

    const trendItem = (key: string, label: string): MonthlySalesTrendItem => {
      const line = linePeriods.get(key);
      const sessionAmount = round3(Number(sessionPeriods.get(key)?.totalRevenue ?? 0));
      const lineAmount = round3(Number(line?.totalRevenue ?? 0));
      const total = showCollectedTotal
        ? sessionAmount
        : sliceOfCollected
          ? round3(lineAmount + sessionAmount - Number(line?.attributedRevenue ?? 0))
          : lineAmount;
      return {
        month: key,
        label,
        unitsSold: round3(Number(line?.unitsSold ?? 0)),
        totalRevenue: total,
        ordersCount: line?.ordersCount ?? 0,
      };
    };

    const monthlyTrends: MonthlySalesTrendItem[] = perSession
      ? sessionTrendRows.map((row) => ({
          ...trendItem(
            row.period,
            `#${row.sessionNumber} · ${formatDayLabelFromKey(row.closeDay)}`,
          ),
          sessionNumber: row.sessionNumber,
          openedAt: new Date(row.openedAt).toISOString(),
          closedAt: new Date(row.closedAt).toISOString(),
        }))
      : [...sessionPeriods.keys()]
          .sort()
          .map((key) => trendItem(key, formatMonthLabelFromKey(key)));

    // Product Breakdown if targetProduct is selected
    let productBreakdown: ProductBreakdownDetails | null = null;
    if (targetProduct) {
      productBreakdown = {
        product: {
          id: targetProduct.id,
          name: targetProduct.name,
          imageUrl: targetProduct.imageUrl,
          price: round3(Number(targetProduct.price)),
          cost: round3(Number(targetProduct.cost)),
          stockQty: round3(Number(targetProduct.stockQty)),
          categoryName: targetProduct.category?.name ?? null,
        },
        totalUnitsSold,
        totalRevenue,
        ordersCount: totalOrdersCount,
        monthlyTrends,
      };
    }

    return {
      timeframe: {
        startDate: startDate ? startDate.toISOString() : null,
        endDate: endDate ? endDate.toISOString() : null,
        limit: limit ?? normalizedProducts.length,
        granularity: perSession ? 'session' : 'month',
      },
      summary,
      topSellingByQuantity,
      topSellingByRevenue,
      monthlyTrends,
      productBreakdown,
    };
  }
}
