import { assertNoHistory } from 'src/common/history/assert-no-history';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { Prisma } from 'src/generated/prisma/client';
import { ProxyPrismaModel } from 'src/common/pagination/proxy';
import { PaginationData } from 'src/common/pagination/types';
import { FileUploadService } from 'src/common/common-services/file-upload.service';
import {
  AdjustPosStockDto,
  CreatePosCategoryDto,
  CreatePosProductDto,
  CreatePosStockEntryDto,
  FetchPosProductsDto,
  UpdatePosCategoryDto,
  UpdatePosProductDto,
} from 'src/dto/pos/posCatalog.dto';
import { AuditService } from '../audit/audit.service';
import { POS_AUDIT, round3 } from './pos.utils';
import { formatAuditMoney } from 'src/common/utils/audit-format.util';

const CATEGORY_IMAGES_TYPE = 'pos-categories';
const PRODUCT_IMAGES_TYPE = 'pos-products';

const categorySelect = { id: true, name: true, imageUrl: true } satisfies Prisma.PosCategorySelect;

const productInclude = {
  category: { select: categorySelect },
  barcodes: { select: { code: true }, orderBy: { createdAt: 'asc' as const } },
} satisfies Prisma.PosProductInclude;

type ProductWithBarcodes = Prisma.PosProductGetPayload<{ include: typeof productInclude }>;

function isBase64DataUrl(value: string): boolean {
  return value.startsWith('data:image/') && value.includes(';base64,');
}

function trimOrNull(value?: string | null): string | null {
  return value?.trim() || null;
}

/** Dedupe case-insensitively; first entry becomes the primary barcode. */
function normalizeBarcodes(barcodes?: string[] | null, fallback?: string | null): string[] {
  const raw = barcodes?.length ? barcodes : fallback ? [fallback] : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of raw) {
    const trimmed = value?.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

function mapProduct(product: ProductWithBarcodes) {
  const { barcodes, ...rest } = product;
  return {
    ...rest,
    barcodes: barcodes.map((b) => b.code),
  };
}

/** A product is a subscription only when both duration and unit are set. */
function subscriptionPeriod(dto: Pick<CreatePosProductDto, 'subscriptionDuration' | 'subscriptionUnit'>) {
  const complete = !!dto.subscriptionDuration && !!dto.subscriptionUnit;
  return {
    subscriptionDuration: complete ? dto.subscriptionDuration! : null,
    subscriptionUnit: complete ? dto.subscriptionUnit! : null,
  };
}

@Injectable()
export class PosCatalogService {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly fileUploadService: FileUploadService,
    private readonly auditService: AuditService,
  ) {}

  async uploadImage(type: string, file: Express.Multer.File): Promise<string> {
    return this.fileUploadService.upload(type, file);
  }

  private async resolveImage(type: string, value?: string | null): Promise<string | null> {
    if (!value?.trim()) return null;
    if (isBase64DataUrl(value)) {
      throw new BadRequestException(
        'Sending base64 images inside JSON is disabled. Please upload images via multipart.',
      );
    }
    return value.trim();
  }

  private async log(
    entityType: string,
    entityId: string,
    action: 'CREATE' | 'UPDATE' | 'DELETE',
    summary: string,
    actorId?: string,
  ) {
    await this.auditService.log({ entityType, entityId, action, userId: actorId, summary });
  }

  /** Reference must be unique among non-deleted products. */
  private async assertUniqueProductCode(
    field: 'reference',
    value: string | null | undefined,
    excludeId?: string,
  ) {
    const trimmed = value?.trim();
    if (!trimmed) return;
    const existing = await this.prismaService.posProduct.findFirst({
      where: {
        deletedAt: null,
        ...(excludeId ? { id: { not: excludeId } } : {}),
        [field]: { equals: trimmed, mode: 'insensitive' },
      },
      select: { id: true, name: true },
    });
    if (!existing) return;
    throw new BadRequestException(
      `Another product already uses this reference ("${existing.name}"). Choose a different reference.`,
    );
  }

  /** Every barcode must be unique across active products (case-insensitive). */
  private async assertUniqueBarcodes(codes: string[], excludeProductId?: string) {
    for (const code of codes) {
      const onTable = await this.prismaService.posProductBarcode.findFirst({
        where: {
          code: { equals: code, mode: 'insensitive' },
          ...(excludeProductId ? { productId: { not: excludeProductId } } : {}),
          product: { deletedAt: null },
        },
        select: { product: { select: { name: true } } },
      });
      if (onTable) {
        throw new BadRequestException(
          `Another product already uses this barcode ("${onTable.product.name}"). Choose a different barcode.`,
        );
      }
      const onPrimary = await this.prismaService.posProduct.findFirst({
        where: {
          deletedAt: null,
          ...(excludeProductId ? { id: { not: excludeProductId } } : {}),
          barcode: { equals: code, mode: 'insensitive' },
        },
        select: { name: true },
      });
      if (onPrimary) {
        throw new BadRequestException(
          `Another product already uses this barcode ("${onPrimary.name}"). Choose a different barcode.`,
        );
      }
    }
  }

  private async replaceProductBarcodes(
    tx: Prisma.TransactionClient,
    productId: string,
    codes: string[],
  ) {
    await tx.posProductBarcode.deleteMany({ where: { productId } });
    if (!codes.length) return;
    await tx.posProductBarcode.createMany({
      data: codes.map((code) => ({ productId, code })),
    });
  }

  private async assertCategory(categoryId?: string | null) {
    if (!categoryId) return;
    const category = await this.prismaService.posCategory.findFirst({
      where: { id: categoryId, deletedAt: null },
      select: { id: true },
    });
    if (!category) throw new BadRequestException('Category not found');
  }

  // Categories

  async listCategories() {
    const categories = await this.prismaService.posCategory.findMany({
      where: { deletedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        _count: { select: { products: { where: { deletedAt: null } } } },
      },
    });
    return categories.map(({ _count, ...category }) => ({
      ...category,
      productCount: _count.products,
    }));
  }

  async getCategoryById(id: string) {
    const category = await this.prismaService.posCategory.findFirst({
      where: { id, deletedAt: null },
    });
    if (!category) throw new NotFoundException('Category not found');
    return category;
  }

  async createCategory(dto: CreatePosCategoryDto, actorId?: string) {
    const category = await this.prismaService.posCategory.create({
      data: {
        name: dto.name.trim(),
        sortOrder: dto.sortOrder ?? 0,
        showOnMenu: dto.showOnMenu ?? true,
        imageUrl: await this.resolveImage(CATEGORY_IMAGES_TYPE, dto.imageUrl),
      },
    });
    await this.log(POS_AUDIT.category, category.id, 'CREATE', `Catégorie caisse "${category.name}" créée`, actorId);
    return category;
  }

  async updateCategory(id: string, dto: UpdatePosCategoryDto, actorId?: string) {
    await this.getCategoryById(id);
    const data: Prisma.PosCategoryUpdateInput = {
      ...(dto.name !== undefined && { name: dto.name.trim() }),
      ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
      ...(dto.showOnMenu !== undefined && { showOnMenu: dto.showOnMenu }),
    };
    if (dto.imageUrl !== undefined) {
      data.imageUrl = await this.resolveImage(CATEGORY_IMAGES_TYPE, dto.imageUrl);
    }
    const category = await this.prismaService.posCategory.update({ where: { id }, data });
    await this.log(POS_AUDIT.category, category.id, 'UPDATE', `Catégorie caisse "${category.name}" modifiée`, actorId);
    return category;
  }

  async deleteCategory(id: string, actorId?: string) {
    await this.getCategoryById(id);
    const [category] = await this.prismaService.$transaction([
      this.prismaService.posCategory.update({
        where: { id },
        data: { deletedAt: new Date() },
      }),
      this.prismaService.posProduct.updateMany({
        where: { categoryId: id },
        data: { categoryId: null },
      }),
    ]);
    await this.log(POS_AUDIT.category, category.id, 'DELETE', `Catégorie caisse "${category.name}" supprimée`, actorId);
    return category;
  }

  // Products

  async listProducts(
    query: FetchPosProductsDto,
    pagination: PaginationData,
    orderBy: Record<string, unknown>[],
  ) {
    const search = query.search?.trim();
    const where: Prisma.PosProductWhereInput = {
      deletedAt: null,
      ...(query.categoryId && { categoryId: query.categoryId }),
      ...(query.availableInPos !== undefined && { availableInPos: query.availableInPos }),
      ...(query.stockableOnly && { type: 'STOCKABLE' }),
      ...(query.subscription && { subscriptionDuration: { not: null }, subscriptionUnit: { not: null } }),
      ...(query.lowStockOnly && {
        type: 'STOCKABLE',
        availableInPos: true,
        stockQty: { gt: 0 },
      }),
      ...(query.outOfStockOnly && {
        type: 'STOCKABLE',
        stockQty: { lte: 0 },
      }),
      ...(query.type && { type: query.type }),
      ...(query.missingCostOnly && { cost: { lte: 0 } }),
      ...(query.eligibleForPoints !== undefined && { eligibleForPoints: query.eligibleForPoints }),
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { barcode: { contains: search, mode: 'insensitive' } },
          { reference: { contains: search, mode: 'insensitive' } },
          { barcodes: { some: { code: { contains: search, mode: 'insensitive' } } } },
        ],
      }),
    };

    if (query.lowStockOnly) {
      const allMatching = await this.prismaService.posProduct.findMany({
        where,
        include: productInclude,
        orderBy: orderBy?.length ? orderBy : [{ name: 'asc' }],
      });
      const filtered = allMatching.filter((p) => {
        const min = p.minStock !== null && p.minStock !== undefined ? Number(p.minStock) : 10;
        const stock = Number(p.stockQty);
        return stock > 0 && stock <= min;
      });
      const total = filtered.length;
      const page = pagination.page ?? 1;
      const perPage = pagination.perPage ?? 10;
      const start = (page - 1) * perPage;
      const paginatedData = filtered.slice(start, start + perPage).map(mapProduct);
      return {
        data: paginatedData,
        meta: {
          total,
          lastPage: Math.ceil(total / perPage) || 1,
          currentPage: page,
          perPage,
          prev: page > 1 ? page - 1 : null,
          next: start + perPage < total ? page + 1 : null,
        },
      };
    }

    const proxied = ProxyPrismaModel(this.prismaService.posProduct as any);
    const result = await proxied.findManyPaginated(
      { where, orderBy, include: productInclude },
      pagination,
    );
    return {
      ...result,
      data: (result.data as ProductWithBarcodes[]).map(mapProduct),
    };
  }

  async getLowStockProducts(limit = 10) {
    const products = await this.prismaService.posProduct.findMany({
      where: {
        deletedAt: null,
        type: 'STOCKABLE',
        availableInPos: true,
        stockQty: { gt: 0 },
      },
      include: productInclude,
      orderBy: { name: 'asc' },
    });

    const lowStock = products
      .filter((p) => {
        const min = p.minStock !== null && p.minStock !== undefined ? Number(p.minStock) : 10;
        const stock = Number(p.stockQty);
        return stock > 0 && stock <= min;
      })
      .sort((a, b) => {
        const minA = a.minStock !== null && a.minStock !== undefined ? Number(a.minStock) : 10;
        const minB = b.minStock !== null && b.minStock !== undefined ? Number(b.minStock) : 10;
        const diffA = Number(a.stockQty) - minA;
        const diffB = Number(b.stockQty) - minB;
        if (diffA !== diffB) return diffA - diffB;
        return Number(a.stockQty) - Number(b.stockQty);
      })
      .map(mapProduct);

    return {
      total: lowStock.length,
      items: limit > 0 ? lowStock.slice(0, limit) : lowStock,
    };
  }

  async listAvailableProducts() {
    const products = await this.prismaService.posProduct.findMany({
      where: { deletedAt: null, availableInPos: true, subscriptionDuration: null },
      orderBy: { name: 'asc' },
      include: productInclude,
    });
    return products.map(mapProduct);
  }

  /**
   * Public café menu: sellable, in-stock products grouped by category, without any internal data (cost, stock…).
   * Categories switched off with `showOnMenu` (e.g. the library) are left out entirely.
   */
  async getPublicMenu() {
    const [categories, products] = await Promise.all([
      this.prismaService.posCategory.findMany({
        where: { deletedAt: null, showOnMenu: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        select: { id: true, name: true, imageUrl: true },
      }),
      this.prismaService.posProduct.findMany({
        where: {
          deletedAt: null,
          availableInPos: true,
          visibleToClients: true,
          subscriptionDuration: null,
          // Hidden categories stay off the menu; products without a category are listed under "Other".
          OR: [
            { categoryId: null },
            { category: { is: { deletedAt: null, showOnMenu: true } } },
            { category: { is: { deletedAt: { not: null } } } },
          ],
          // Out-of-stock items are not offered to customers.
          NOT: { type: 'STOCKABLE', stockQty: { lte: 0 } },
        },
        orderBy: { name: 'asc' },
        select: { id: true, name: true, price: true, imageUrl: true, categoryId: true },
      }),
    ]);

    const toMenuItem = (product: (typeof products)[number]) => ({
      id: product.id,
      name: product.name,
      price: Number(product.price),
      imageUrl: product.imageUrl,
    });

    const sections = categories
      .map((category) => ({
        ...category,
        products: products.filter((product) => product.categoryId === category.id).map(toMenuItem),
      }))
      .filter((section) => section.products.length > 0);

    const knownCategoryIds = new Set(categories.map((category) => category.id));
    const uncategorized = products
      .filter((product) => !product.categoryId || !knownCategoryIds.has(product.categoryId))
      .map(toMenuItem);
    if (uncategorized.length > 0) {
      sections.push({ id: 'other', name: null, imageUrl: null, products: uncategorized });
    }

    return { categories: sections, updatedAt: new Date().toISOString() };
  }

  async listAllProductsForInventory(query?: FetchPosProductsDto) {
    const search = query?.search?.trim();
    const where: Prisma.PosProductWhereInput = {
      deletedAt: null,
      ...(query?.categoryId && { categoryId: query.categoryId }),
      ...(query?.availableInPos !== undefined && { availableInPos: query.availableInPos }),
      ...(query?.stockableOnly && { type: 'STOCKABLE' }),
      ...(query?.subscription && { subscriptionDuration: { not: null }, subscriptionUnit: { not: null } }),
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { barcode: { contains: search, mode: 'insensitive' } },
          { reference: { contains: search, mode: 'insensitive' } },
          { barcodes: { some: { code: { contains: search, mode: 'insensitive' } } } },
        ],
      }),
    };
    const products = await this.prismaService.posProduct.findMany({
      where,
      orderBy: [{ category: { name: 'asc' } }, { name: 'asc' }],
      include: productInclude,
    });
    return products.map(mapProduct);
  }

  async getProductById(id: string) {
    const product = await this.prismaService.posProduct.findFirst({
      where: { id, deletedAt: null },
      include: productInclude,
    });
    if (!product) throw new NotFoundException('Product not found');
    return mapProduct(product);
  }

  async createProduct(dto: CreatePosProductDto, actorId?: string) {
    await this.assertCategory(dto.categoryId);
    const codes = normalizeBarcodes(dto.barcodes, dto.barcode);
    const reference = trimOrNull(dto.reference);
    await this.assertUniqueBarcodes(codes);
    await this.assertUniqueProductCode('reference', reference);
    const period = subscriptionPeriod(dto);
    const imageUrl = await this.resolveImage(PRODUCT_IMAGES_TYPE, dto.imageUrl);
    const productId = await this.prismaService.$transaction(async (tx) => {
      const created = await tx.posProduct.create({
        data: {
          name: dto.name.trim(),
          categoryId: dto.categoryId || null,
          price: dto.price,
          cost: dto.cost ?? 0,
          ...(dto.type && { type: dto.type }),
          availableInPos: !period.subscriptionDuration && (dto.availableInPos ?? true),
          ...(dto.minStock !== undefined && {
            minStock: dto.minStock !== null ? dto.minStock : null,
          }),
          barcode: codes[0] ?? null,
          reference,
          imageUrl,
          taxRate: dto.taxRate ?? 0,
          eligibleForPoints: dto.eligibleForPoints ?? true,
          visibleToClients: dto.visibleToClients ?? true,
          ...period,
        },
      });
      await this.replaceProductBarcodes(tx, created.id, codes);
      return created.id;
    });
    const product = await this.getProductById(productId);
    await this.log(POS_AUDIT.product, product.id, 'CREATE', `Produit caisse "${product.name}" créé · Prix : ${formatAuditMoney(product.price)}`, actorId);
    return product;
  }

  async updateProduct(id: string, dto: UpdatePosProductDto, actorId?: string) {
    const existing = await this.getProductById(id);
    if (dto.categoryId !== undefined) await this.assertCategory(dto.categoryId);
    const syncBarcodes = dto.barcodes !== undefined || dto.barcode !== undefined;
    const codes = syncBarcodes
      ? normalizeBarcodes(dto.barcodes, dto.barcode)
      : undefined;
    if (codes) await this.assertUniqueBarcodes(codes, id);
    if (dto.reference !== undefined) {
      await this.assertUniqueProductCode('reference', trimOrNull(dto.reference), id);
    }
    const periodChanged = dto.subscriptionDuration !== undefined || dto.subscriptionUnit !== undefined;
    const isSubscription = periodChanged ? !!subscriptionPeriod(dto).subscriptionDuration : !!existing.subscriptionDuration;
    const data: Prisma.PosProductUncheckedUpdateInput = {
      ...(dto.name !== undefined && { name: dto.name.trim() }),
      ...(dto.categoryId !== undefined && { categoryId: dto.categoryId || null }),
      ...(dto.price !== undefined && { price: dto.price }),
      ...(dto.cost !== undefined && { cost: dto.cost }),
      ...(dto.type !== undefined && { type: dto.type }),
      ...(dto.availableInPos !== undefined && { availableInPos: dto.availableInPos }),
      ...(dto.minStock !== undefined && {
        minStock: dto.minStock !== null ? dto.minStock : null,
      }),
      ...(codes && { barcode: codes[0] ?? null }),
      ...(dto.reference !== undefined && { reference: trimOrNull(dto.reference) }),
      ...(dto.taxRate !== undefined && { taxRate: dto.taxRate }),
      ...(dto.eligibleForPoints !== undefined && { eligibleForPoints: dto.eligibleForPoints }),
      ...(dto.visibleToClients !== undefined && { visibleToClients: dto.visibleToClients }),
      ...(periodChanged && subscriptionPeriod(dto)),
      ...(isSubscription && { availableInPos: false }),
    };
    if (dto.imageUrl !== undefined) {
      data.imageUrl = await this.resolveImage(PRODUCT_IMAGES_TYPE, dto.imageUrl);
    }
    await this.prismaService.$transaction(async (tx) => {
      await tx.posProduct.update({ where: { id }, data });
      if (codes) await this.replaceProductBarcodes(tx, id, codes);
      if (dto.cost !== undefined) {
        const firstCost = await this.firstKnownCost(tx, id, dto.cost);
        if (firstCost !== null) await this.fillUnknownUnitCosts(tx, id, firstCost);
      }
    });
    const product = await this.getProductById(id);
    await this.log(POS_AUDIT.product, product.id, 'UPDATE', `Produit caisse "${product.name}" modifié · Prix : ${formatAuditMoney(product.price)}`, actorId);
    return product;
  }

  async deleteProduct(id: string, actorId?: string) {
    await this.getProductById(id);
    const product = await this.prismaService.posProduct.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    await this.log(POS_AUDIT.product, product.id, 'DELETE', `Produit caisse "${product.name}" supprimé`, actorId);
    return product;
  }

  async getDeletedProductById(id: string) {
    const product = await this.prismaService.posProduct.findFirst({
      where: { id, deletedAt: { not: null } },
      include: productInclude,
    });
    if (!product) throw new NotFoundException('Deleted product not found');
    return mapProduct(product);
  }

  async listDeletedProducts(
    pagination: PaginationData,
    orderBy: Record<string, unknown>[],
    query?: FetchPosProductsDto,
  ) {
    const search = query?.search?.trim();
    const where: Prisma.PosProductWhereInput = {
      deletedAt: { not: null },
      ...(query?.categoryId && { categoryId: query.categoryId }),
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { barcode: { contains: search, mode: 'insensitive' } },
          { reference: { contains: search, mode: 'insensitive' } },
          { barcodes: { some: { code: { contains: search, mode: 'insensitive' } } } },
        ],
      }),
    };
    const proxied = ProxyPrismaModel(this.prismaService.posProduct as any);
    const result = await proxied.findManyPaginated(
      {
        where,
        include: productInclude,
        orderBy: orderBy?.length ? orderBy : [{ deletedAt: 'desc' }],
      },
      pagination,
    );
    return {
      ...result,
      data: (result.data as ProductWithBarcodes[]).map(mapProduct),
    };
  }

  async restoreProduct(id: string, actorId?: string) {
    await this.getDeletedProductById(id);
    await this.prismaService.posProduct.update({
      where: { id },
      data: { deletedAt: null },
    });
    const restored = await this.getProductById(id);
    await this.log(
      POS_AUDIT.product,
      restored.id,
      'UPDATE',
      `Produit caisse "${restored.name}" restauré`,
      actorId,
    );
    return restored;
  }

  async hardDeleteProduct(id: string, actorId?: string) {
    const existing = await this.getDeletedProductById(id);
    const where = { productId: id };
    assertNoHistory('product', {
      'purchase entries': await this.prismaService.posStockEntry.count({ where }),
      'till sales': await this.prismaService.posOrderLine.count({ where }),
      'sale order lines': await this.prismaService.saleOrderLine.count({ where }),
      'invoice lines': await this.prismaService.invoiceLine.count({ where }),
      subscriptions: await this.prismaService.subscription.count({ where }),
      debts: await this.prismaService.credit.count({ where }),
    });
    const removed = await this.prismaService.posProduct.delete({
      where: { id },
    });
    await this.log(
      POS_AUDIT.product,
      id,
      'DELETE',
      `Produit caisse "${existing.name}" supprimé définitivement`,
      actorId,
    );
    return removed;
  }

  /** All-time stock movements: quantities bought, sold (register, credit, sale orders) and in stock. */
  async getStockMovements(id: string) {
    const product = await this.getProductById(id);
    const stock = round3(Number(product.stockQty));

    const [stockEntriesSum, posLines, creditSales, saleOrderSales] = await Promise.all([
      this.prismaService.posStockEntry.aggregate({
        where: { productId: id },
        _sum: { quantity: true },
      }),
      this.prismaService.posOrderLine.findMany({
        where: { productId: id },
        select: {
          quantity: true,
          orderId: true,
          order: { select: { id: true, status: true } },
        },
      }),
      this.prismaService.credit.findMany({
        where: { productId: id, deletedAt: null },
        select: { id: true, quantity: true },
      }),
      this.prismaService.saleOrderLine.findMany({
        where: { productId: id, saleOrder: { status: 'CONFIRMED' } },
        select: { id: true, quantity: true, saleOrderId: true },
      }),
    ]);

    const bought = round3(Number(stockEntriesSum._sum.quantity ?? 0));

    let posSoldQty = 0;
    const paidOrderIds = new Set<string>();
    for (const line of posLines) {
      posSoldQty += Number(line.quantity) || 0;
      if (line.order?.status === 'PAID') {
        paidOrderIds.add(line.orderId);
      }
    }

    let creditSoldQty = 0;
    for (const credit of creditSales) {
      creditSoldQty += Number(credit.quantity) || 0;
    }

    let saleOrderSoldQty = 0;
    const saleOrderIds = new Set<string>();
    for (const line of saleOrderSales) {
      saleOrderSoldQty += Number(line.quantity) || 0;
      if (line.saleOrderId) {
        saleOrderIds.add(line.saleOrderId);
      }
    }

    const sold = Math.max(0, round3(posSoldQty + creditSoldQty + saleOrderSoldQty));
    const soldOrdersCount = paidOrderIds.size + creditSales.length + saleOrderIds.size;

    return {
      bought,
      sold,
      soldOrdersCount,
      remaining: stock,
      stock,
    };
  }

  async listStockEntries(productId: string) {
    await this.getProductById(productId);
    return this.prismaService.posStockEntry.findMany({
      where: { productId },
      orderBy: { createdAt: 'desc' },
      include: { createdBy: { select: { id: true, firstName: true, lastName: true } } },
    });
  }

  /**
   * Sales recorded before any cost existed take the product's first purchase
   * cost, so their margin stops being unknown. Sales made after that keep the
   * cost snapshot taken at sale time (always the latest known cost).
   */
  private async firstKnownCost(
    client: Prisma.TransactionClient,
    productId: string,
    fallbackCost?: number,
  ): Promise<number | null> {
    const firstPurchase = await client.posStockEntry.findFirst({
      where: { productId, unitCost: { gt: 0 } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { unitCost: true },
    });
    if (firstPurchase) return round3(Number(firstPurchase.unitCost));
    return fallbackCost !== undefined && fallbackCost > 0 ? round3(fallbackCost) : null;
  }

  private fillUnknownUnitCosts(client: Prisma.TransactionClient, productId: string, cost: number) {
    return client.posOrderLine.updateMany({
      where: { productId, unitCost: null },
      data: { unitCost: cost },
    });
  }

  /** Manual inventory correction: sets the stock aside from any purchase. */
  async setStock(productId: string, dto: AdjustPosStockDto, actorId?: string) {
    const product = await this.getProductById(productId);
    const previous = round3(Number(product.stockQty));
    const stock = round3(dto.stock);
    if (stock === previous) return product;

    await this.prismaService.posProduct.update({
      where: { id: productId },
      data: { stockQty: stock },
    });
    await this.log(
      POS_AUDIT.product,
      productId,
      'UPDATE',
      `Stock ajusté de ${previous} à ${stock} unité(s) pour "${product.name}"`,
      actorId,
    );
    return this.getProductById(productId);
  }

  async createStockEntry(productId: string, dto: CreatePosStockEntryDto, actorId?: string) {
    const product = await this.getProductById(productId);
    // A purchase price becomes the product's last known cost, used for future sales only.
    const newCost = dto.unitCost !== undefined && dto.unitCost > 0 ? round3(dto.unitCost) : null;
    const entry = await this.prismaService.$transaction(async (tx) => {
      const created = await tx.posStockEntry.create({
        data: {
          productId,
          quantity: dto.quantity,
          unitCost: dto.unitCost ?? 0,
          supplier: trimOrNull(dto.supplier),
          note: trimOrNull(dto.note),
          createdById: actorId || null,
        },
      });
      await tx.posProduct.update({
        where: { id: productId },
        data: { stockQty: { increment: dto.quantity }, ...(newCost !== null && { cost: newCost }) },
      });
      const firstCost = await this.firstKnownCost(tx, productId, newCost ?? undefined);
      if (firstCost !== null) await this.fillUnknownUnitCosts(tx, productId, firstCost);
      return created;
    });
    const costChanged = newCost !== null && newCost !== round3(Number(product.cost));
    await this.log(
      POS_AUDIT.product,
      productId,
      'UPDATE',
      `Ajout de ${dto.quantity} unité(s) au stock de "${product.name}"${
        costChanged ? ` · Nouveau coût : ${formatAuditMoney(newCost)}` : ''
      }`,
      actorId,
    );
    return entry;
  }

  /**
   * Cancels a purchase recorded by mistake: the row goes and its quantity leaves the stock.
   * The product's last known cost and the costs already frozen on past sales are left alone.
   */
  async deleteStockEntry(productId: string, entryId: string, actorId?: string) {
    const product = await this.getProductById(productId);
    const entry = await this.prismaService.posStockEntry.findFirst({ where: { id: entryId, productId } });
    if (!entry) throw new NotFoundException('Purchase not found');
    const quantity = round3(Number(entry.quantity));
    if (round3(Number(product.stockQty)) < quantity) {
      throw new BadRequestException(
        'This purchase cannot be cancelled: part of its stock was already sold. Adjust the stock instead.',
      );
    }
    await this.prismaService.$transaction([
      this.prismaService.posStockEntry.delete({ where: { id: entryId } }),
      this.prismaService.posProduct.update({
        where: { id: productId },
        data: { stockQty: { decrement: quantity } },
      }),
    ]);
    await this.log(
      POS_AUDIT.product,
      productId,
      'UPDATE',
      `Achat de ${quantity} unité(s) annulé pour "${product.name}"`,
      actorId,
    );
    return { success: true };
  }
}
