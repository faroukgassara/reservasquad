import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { ProductAnalyticsQueryDto } from './dto/product-analytics-query.dto';
import { toTunisDayKey } from '../pos/pos.utils';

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
  const [yearStr, monthStr, dayStr] = dateKey.split('-');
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
    const closeDay = Prisma.sql`(ps."closedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Tunis')`;
    const startDay = toTunisDayKey(query.startDate);
    const endDay = toTunisDayKey(query.endDate);
    const sessionWhereClauses: Prisma.Sql[] = [Prisma.sql`ps."status" = 'CLOSED'`];
    if (startDay) sessionWhereClauses.push(Prisma.sql`${closeDay}::date >= ${startDay}::date`);
    if (endDay) sessionWhereClauses.push(Prisma.sql`${closeDay}::date <= ${endDay}::date`);

    const sessionFilter = Prisma.join(sessionWhereClauses, ' AND ');
    const paidOrders = Prisma.sql`po."status" IN ('PAID', 'REFUND')`;
    const lineContext = Prisma.sql`
      ${closeDay} AS "saleDate",
      ps."id" AS "sessionId",
      po."id" AS "orderId"
      FROM "PosOrderLine" pol
      JOIN "PosOrder" po ON po."id" = pol."orderId"
      JOIN "PosSession" ps ON ps."id" = po."sessionId"
    `;
    // A live category id, or null when the product has none (those lines are "Other").
    const categoryIdSql = Prisma.sql`CASE WHEN c."id" IS NOT NULL AND c."deletedAt" IS NULL THEN c."id"::text ELSE NULL END`;
    const categoryNameSql = Prisma.sql`CASE WHEN c."id" IS NOT NULL AND c."deletedAt" IS NULL THEN c."name" ELSE NULL END`;

    const scopeParts: Prisma.Sql[] = [];
    if (productId) scopeParts.push(Prisma.sql`"productId" = ${productId}`);
    if (categoryId === OTHER_CATEGORY_ID) scopeParts.push(Prisma.sql`"categoryId" IS NULL`);
    else if (categoryId) scopeParts.push(Prisma.sql`"categoryId" = ${categoryId}`);
    const scopeFilter = scopeParts.length > 0 ? Prisma.join(scopeParts, ' AND ') : Prisma.sql`TRUE`;

    // One product keeps its own line total. "Other" also receives whatever collected cash
    // the lines do not explain, so the category cards add up to the session total.
    const sliceOfCollected = !productId && (!categoryId || categoryId === OTHER_CATEGORY_ID);
    const showCollectedTotal = !productId && !categoryId;

    // Every till line is attributed once: catalog product, abonnement/pass product,
    // commande lines (split by what was paid), or Other (invoice, credit, reste).
    const attributedBody = Prisma.sql`
      SELECT
        pol."productId"::text AS "productId",
        COALESCE(p."name", pol."productName") AS "productName",
        p."imageUrl" AS "imageUrl",
        COALESCE(p."price", pol."unitPrice")::numeric AS "currentPrice",
        ${categoryIdSql} AS "categoryId",
        ${categoryNameSql} AS "categoryName",
        pol."quantity"::numeric AS "quantity",
        pol."total"::numeric AS "revenue",
        ${lineContext}
      LEFT JOIN "PosProduct" p ON p."id" = pol."productId"
      LEFT JOIN "PosCategory" c ON c."id" = p."categoryId"
      WHERE ${sessionFilter} AND ${paidOrders}
        AND pol."productId" IS NOT NULL
        AND pol."subscriptionId" IS NULL
        AND pol."saleOrderId" IS NULL

      UNION ALL

      SELECT
        COALESCE(sub."productId"::text, 'doc:' || md5(lower(btrim(sub."productName")))) AS "productId",
        COALESCE(p."name", sub."productName") AS "productName",
        p."imageUrl" AS "imageUrl",
        COALESCE(p."price", sub."unitPrice")::numeric AS "currentPrice",
        ${categoryIdSql} AS "categoryId",
        ${categoryNameSql} AS "categoryName",
        (CASE
          WHEN sub."total" <> 0 THEN pol."quantity" * (pol."total" / sub."total")
          ELSE pol."quantity"
        END)::numeric AS "quantity",
        pol."total"::numeric AS "revenue",
        ${lineContext}
      JOIN "Subscription" sub ON sub."id" = pol."subscriptionId"
      LEFT JOIN "PosProduct" p ON p."id" = sub."productId"
      LEFT JOIN "PosCategory" c ON c."id" = p."categoryId"
      WHERE ${sessionFilter} AND ${paidOrders}
        AND pol."subscriptionId" IS NOT NULL
        AND pol."saleOrderId" IS NULL

      UNION ALL

      SELECT
        -- A room booked in the app is one product per room at its hourly price, not one per booking.
        COALESCE(sol."productId"::text, 'doc:' || md5(lower(btrim(COALESCE(room."name", sol."productName"))))) AS "productId",
        COALESCE(p."name", room."name", sol."productName") AS "productName",
        p."imageUrl" AS "imageUrl",
        COALESCE(p."price", room."pricePerHour", sol."unitPrice")::numeric AS "currentPrice",
        ${categoryIdSql} AS "categoryId",
        ${categoryNameSql} AS "categoryName",
        (CASE
          WHEN so."total" <> 0 THEN sol."quantity" * (pol."total" / so."total")
          ELSE sol."quantity"
        END)::numeric AS "quantity",
        (CASE
          WHEN so."total" <> 0 THEN sol."total" * (pol."total" / so."total")
          ELSE pol."total" / NULLIF(COUNT(*) OVER (PARTITION BY pol."id"), 0)
        END)::numeric AS "revenue",
        ${lineContext}
      JOIN "SaleOrder" so ON so."id" = pol."saleOrderId"
      JOIN "SaleOrderLine" sol ON sol."saleOrderId" = so."id"
      LEFT JOIN "PosProduct" p ON p."id" = sol."productId"
      LEFT JOIN "PosCategory" c ON c."id" = p."categoryId"
      LEFT JOIN "Reservation" booking ON booking."saleOrderId" = so."id" AND sol."productId" IS NULL
      LEFT JOIN "Room" room ON room."id" = booking."roomId"
      WHERE ${sessionFilter} AND ${paidOrders}
        AND pol."saleOrderId" IS NOT NULL
        AND pol."subscriptionId" IS NULL

      UNION ALL

      SELECT
        'doc:' || md5(lower(btrim(pol."productName"))) AS "productId",
        pol."productName" AS "productName",
        NULL::text AS "imageUrl",
        pol."unitPrice"::numeric AS "currentPrice",
        NULL::text AS "categoryId",
        NULL::text AS "categoryName",
        pol."quantity"::numeric AS "quantity",
        pol."total"::numeric AS "revenue",
        ${lineContext}
      WHERE ${sessionFilter} AND ${paidOrders}
        AND (
          (pol."productId" IS NULL AND pol."subscriptionId" IS NULL AND pol."saleOrderId" IS NULL)
          OR (
            pol."saleOrderId" IS NOT NULL
            AND pol."subscriptionId" IS NULL
            AND NOT EXISTS (
              SELECT 1 FROM "SaleOrderLine" sol WHERE sol."saleOrderId" = pol."saleOrderId"
            )
          )
        )
    `;

    const salesCte = Prisma.sql`
      WITH attributed AS (${attributedBody}),
      product_sales AS (
        SELECT * FROM attributed WHERE ${scopeFilter}
      )
    `;

    const attributedCte = Prisma.sql`
      WITH attributed AS (${attributedBody})
    `;

    // Same formula as the session closing summary: cash (minus change given) + bank payments.
    const sessionRevenueCte = Prisma.sql`
      WITH session_revenue AS (
        SELECT
          ps."id" AS "sessionId",
          ps."number" AS "sessionNumber",
          ps."openedAt" AS "openedAt",
          ps."closedAt" AS "closedAt",
          ${closeDay} AS "saleDate",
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
        WHERE ${Prisma.join(sessionWhereClauses, ' AND ')}
      )
    `;

    // 1. Overall Summary
    const summaryQuery = Prisma.sql`
      ${salesCte}
      SELECT
        COALESCE(SUM("quantity"), 0)::numeric AS "totalUnitsSold",
        COALESCE(SUM("revenue"), 0)::numeric AS "totalRevenue",
        COUNT(DISTINCT "orderId")::int AS "totalOrdersCount",
        COUNT(DISTINCT "productId")::int AS "productsCount"
      FROM product_sales
    `;

    const sessionSummaryQuery = Prisma.sql`
      ${sessionRevenueCte}
      SELECT
        COALESCE(SUM("revenue"), 0)::numeric AS "totalRevenue",
        COUNT(*)::int AS "sessionsCount"
      FROM session_revenue
    `;

    // 2. Aggregated Products for Ranked Leaderboard
    const productsQuery = Prisma.sql`
      ${salesCte}
      SELECT
        "productId",
        "productName",
        "imageUrl",
        "currentPrice"::numeric AS "price",
        "categoryName",
        COALESCE(SUM("quantity"), 0)::numeric AS "unitsSold",
        COALESCE(SUM("revenue"), 0)::numeric AS "totalRevenue",
        COUNT(DISTINCT "orderId")::int AS "ordersCount"
      FROM product_sales
      GROUP BY "productId", "productName", "imageUrl", "currentPrice", "categoryName"
      HAVING SUM("quantity") <> 0 OR SUM("revenue") <> 0
    `;

    // 3. Trends: one point per closed session for short ranges, one point per closing month otherwise
    const perSession =
      query.interval === 'day' ||
      (query.interval !== 'month' &&
        !!startDate &&
        !!endDate &&
        endDate.getTime() - startDate.getTime() <= 35 * 86400 * 1000);

    const periodKey = perSession
      ? Prisma.sql`"sessionId"`
      : Prisma.sql`TO_CHAR(DATE_TRUNC('month', "saleDate"), 'YYYY-MM')`;

    const trendsQuery = Prisma.sql`
      ${salesCte}
      SELECT
        ${periodKey} AS "period",
        COALESCE(SUM("quantity"), 0)::numeric AS "unitsSold",
        COALESCE(SUM("revenue"), 0)::numeric AS "totalRevenue",
        COUNT(DISTINCT "orderId")::int AS "ordersCount"
      FROM product_sales
      GROUP BY 1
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

    const attributedRevenueQuery = Prisma.sql`
      ${attributedCte}
      SELECT COALESCE(SUM("revenue"), 0)::numeric AS "totalRevenue"
      FROM attributed
    `;

    const attributedTrendsQuery = Prisma.sql`
      ${attributedCte}
      SELECT
        ${periodKey} AS "period",
        COALESCE(SUM("revenue"), 0)::numeric AS "totalRevenue"
      FROM attributed
      GROUP BY 1
    `;

    // Execute queries in parallel
    const [summaryRows, sessionSummaryRows, productRows, trendRows, sessionTrendRows, attributedRevenueRows, attributedTrendRows] = await Promise.all([
      this.prismaService.$queryRaw<
        Array<{
          totalUnitsSold: number | string | null;
          totalRevenue: number | string | null;
          totalOrdersCount: number | null;
          productsCount: number | null;
        }>
      >(summaryQuery),
      this.prismaService.$queryRaw<
        Array<{ totalRevenue: number | string | null; sessionsCount: number | null }>
      >(sessionSummaryQuery),
      this.prismaService.$queryRaw<
        Array<{
          productId: string;
          productName: string;
          imageUrl: string | null;
          price: number | string | null;
          categoryName: string | null;
          unitsSold: number | string | null;
          totalRevenue: number | string | null;
          ordersCount: number | null;
        }>
      >(productsQuery),
      this.prismaService.$queryRaw<
        Array<{
          period: string;
          unitsSold: number | string | null;
          totalRevenue: number | string | null;
          ordersCount: number | null;
        }>
      >(trendsQuery),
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
      this.prismaService.$queryRaw<Array<{ totalRevenue: number | string | null }>>(attributedRevenueQuery),
      this.prismaService.$queryRaw<
        Array<{ period: string; totalRevenue: number | string | null }>
      >(attributedTrendsQuery),
    ]);

    const rawSummary = summaryRows[0];
    const totalUnitsSold = round3(Number(rawSummary?.totalUnitsSold ?? 0));
    const lineRevenue = round3(Number(rawSummary?.totalRevenue ?? 0));
    const totalOrdersCount = Number(rawSummary?.totalOrdersCount ?? 0);
    const productsCount = Number(rawSummary?.productsCount ?? 0);
    const sessionRevenue = round3(Number(sessionSummaryRows[0]?.totalRevenue ?? 0));
    const sessionsCount = Number(sessionSummaryRows[0]?.sessionsCount ?? 0);
    const attributedRevenue = round3(Number(attributedRevenueRows[0]?.totalRevenue ?? 0));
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
    const normalizedProducts = productRows.map((row) => {
      const units = round3(Number(row.unitsSold ?? 0));
      const rev = round3(Number(row.totalRevenue ?? 0));
      const pct = totalRevenue > 0 ? round2((rev / totalRevenue) * 100) : 0;
      return {
        productId: row.productId,
        productName: row.productName,
        categoryName: row.categoryName,
        imageUrl: row.imageUrl,
        price: round3(Number(row.price ?? 0)),
        unitsSold: units,
        totalRevenue: rev,
        ordersCount: Number(row.ordersCount ?? 0),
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
    const linePeriods = new Map(
      trendRows.map((row) => [
        row.period,
        {
          unitsSold: round3(Number(row.unitsSold ?? 0)),
          lineRevenue: round3(Number(row.totalRevenue ?? 0)),
          ordersCount: Number(row.ordersCount ?? 0),
        },
      ]),
    );
    const sessionPeriods = new Map(sessionTrendRows.map((row) => [row.period, row]));
    const attributedPeriods = new Map(
      attributedTrendRows.map((row) => [row.period, round3(Number(row.totalRevenue ?? 0))]),
    );

    const trendItem = (key: string, label: string): MonthlySalesTrendItem => {
      const line = linePeriods.get(key);
      const sessionAmount = round3(Number(sessionPeriods.get(key)?.totalRevenue ?? 0));
      const lineAmount = line?.lineRevenue ?? 0;
      const total = showCollectedTotal
        ? sessionAmount
        : sliceOfCollected
          ? round3(lineAmount + sessionAmount - (attributedPeriods.get(key) ?? 0))
          : lineAmount;
      return {
        month: key,
        label,
        unitsSold: line?.unitsSold ?? 0,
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
      : [...new Set([...linePeriods.keys(), ...sessionPeriods.keys()])]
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
