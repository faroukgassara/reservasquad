'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { useQuery } from '@tanstack/react-query'
import { useTranslations } from 'next-intl'
import LayoutWrapper from '@/components/Layouts/LayoutWrapper'
import PosExportInventoryModal from '@/components/Modals/PosExportInventoryModal/PosExportInventoryModal'
import PosMenuQrModal from '@/components/Modals/PosMenuQrModal/PosMenuQrModal'
import PosProductStats from '@/components/Organisms/Pos/PosProductStats'
import PosThumbnail from '@/components/Organisms/Pos/PosThumbnail'
import Badge from '@/components/Primitives/Badge/Badge'
import Button from '@/components/Primitives/Button/Button'
import Div from '@/components/Primitives/Div/Div'
import Dropdown from '@/components/Primitives/Dropdown/Dropdown'
import Icon from '@/components/Primitives/Icon/Icon'
import Input from '@/components/Primitives/Input/Input'
import Label from '@/components/Primitives/Label/Label'
import Spinner from '@/components/Primitives/Spinner/Spinner'
import Tabs from '@/components/Primitives/Tabs/Tabs'
import { useModal } from '@/contexts/ModalContext'
import { useAuthorization } from '@/hooks/useAuthorization'
import { formatMoney } from '@/lib/daily-income-api'
import { Routes } from '@/lib/routes'
import {
  fetchPosCategories,
  fetchPosProducts,
  fetchPosProductsInventory,
  toAmount,
  type PosProduct,
  type PosProductType,
} from '@/lib/pos-api'
import {
  EBadgeSize,
  EBadgeType,
  EButtonSize,
  EButtonType,
  ESize,
  EVariantLabel,
  IconComponentsEnum,
} from '@/Enum/Enum'

type AvailabilityFilter =
  | 'all'
  | 'available'
  | 'hidden'
  | 'low-stock'
  | 'out-of-stock'
  | 'missing-cost'
  | 'points-eligible'
  | 'points-ineligible'
type ProductsView = 'catalogue' | 'stats'
type ProductTypeFilter = 'all' | PosProductType

const ALL = 'all'
const PER_PAGE = 30
const BUVETTE_CATEGORY_NAME = 'Buvette'

function ProductCard({ product }: Readonly<{ product: PosProduct }>) {
  const t = useTranslations('pos.products')
  const stock = toAmount(product.stockQty)
  const minStock =
    product.minStock !== null && product.minStock !== undefined
      ? toAmount(product.minStock)
      : 10
  const isStockable = product.type === 'STOCKABLE'
  const isLowStock = isStockable && stock > 0 && stock <= minStock
  const isOut = isStockable && stock <= 0

  return (
    <Link
      href={Routes.Pos.product(product.id)}
      className="flex items-center gap-4 rounded-xl border border-gray-100 bg-white p-3 shadow-sm transition-colors hover:border-primary-200 hover:bg-gray-25"
    >
      <PosThumbnail
        imageUrl={product.imageUrl}
        alt={product.name}
        className="size-16 rounded-lg"
      />
      <Div className="flex min-w-0 flex-1 flex-col gap-1">
        <Label
          variant={EVariantLabel.bodySmall}
          color="text-gray-900"
          className="truncate font-semibold"
        >
          {product.name}
        </Label>
        <Label
          variant={EVariantLabel.caption}
          color="text-gray-600"
          className="tabular-nums"
        >
          {t('priceValue', { value: formatMoney(toAmount(product.price)) })}
        </Label>
        {isStockable || !product.availableInPos ? (
          <Div className="flex flex-wrap items-center gap-1">
            {isStockable ? (
              <Badge
                id={`pos-product-stock-${product.id}`}
                text={t('units', { count: stock })}
                type={isOut ? EBadgeType.error : isLowStock ? EBadgeType.warning : EBadgeType.success}
                size={EBadgeSize.small}
              />
            ) : null}
            {isOut ? (
              <Badge
                id={`pos-product-out-stock-${product.id}`}
                text={t('outOfStockBadge')}
                type={EBadgeType.error}
                size={EBadgeSize.small}
              />
            ) : isLowStock ? (
              <Badge
                id={`pos-product-low-stock-${product.id}`}
                text={t('lowStockBadge', { min: minStock })}
                type={EBadgeType.warning}
                size={EBadgeSize.small}
              />
            ) : null}
            {product.availableInPos ? null : (
              <Badge
                id={`pos-product-hidden-${product.id}`}
                text={t('onlyHidden')}
                type={EBadgeType.warning}
                size={EBadgeSize.small}
              />
            )}
          </Div>
        ) : null}
      </Div>
    </Link>
  )
}

export default function PosProductsPage() {
  const t = useTranslations('pos.products')
  const tCommon = useTranslations('common')
  const router = useRouter()
  const searchParams = useSearchParams()
  const urlFilter = searchParams.get('filter')
  const initialFilter: AvailabilityFilter =
    urlFilter === 'low-stock'
      ? 'low-stock'
      : urlFilter === 'out-of-stock'
        ? 'out-of-stock'
        : urlFilter === 'missing-cost'
          ? 'missing-cost'
          : 'all'
  const { status: authStatus } = useSession()
  const { isAllowed } = useAuthorization()
  const isAdmin = isAllowed({ anyRoles: ['ADMIN'] })
  const { openModal: openExportModal, modalPortal: exportModalPortal } = useModal()
  const { openModal: openMenuQrModal, modalPortal: menuQrModalPortal } = useModal()
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [page, setPage] = useState(1)
  const [categoryFilter, setCategoryFilter] = useState<string>(ALL)
  const [typeFilter, setTypeFilter] = useState<ProductTypeFilter>(ALL)
  const [availability, setAvailability] = useState<AvailabilityFilter>(initialFilter)
  const [view, setView] = useState<ProductsView>('catalogue')
  const [selectedProductId, setSelectedProductId] = useState<string>(ALL)

  useEffect(() => {
    if (authStatus !== 'loading' && !isAdmin) {
      router.replace(Routes.Pos.index)
    }
  }, [authStatus, isAdmin, router])

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [search])

  const { data: categories = [] } = useQuery({
    queryKey: ['pos-categories'],
    queryFn: fetchPosCategories,
    enabled: isAdmin,
  })

  const { data, isLoading } = useQuery({
    queryKey: [
      'pos-products',
      page,
      debouncedSearch,
      categoryFilter,
      typeFilter,
      availability,
    ],
    queryFn: () =>
      fetchPosProducts({
        page,
        perPage: PER_PAGE,
        search: debouncedSearch || undefined,
        categoryId: categoryFilter === ALL ? undefined : categoryFilter,
        type: typeFilter === ALL ? undefined : typeFilter,
        availableInPos:
          availability === 'available'
            ? true
            : availability === 'hidden'
              ? false
              : undefined,
        lowStockOnly: availability === 'low-stock' ? true : undefined,
        outOfStockOnly: availability === 'out-of-stock' ? true : undefined,
        missingCostOnly: availability === 'missing-cost' ? true : undefined,
        eligibleForPoints:
          availability === 'points-eligible'
            ? true
            : availability === 'points-ineligible'
              ? false
              : undefined,
      }),
    enabled: isAdmin,
  })

  const products = data?.data ?? []

  const { data: inventoryProducts = [], isLoading: inventoryLoading } = useQuery({
    queryKey: ['pos-products-inventory'],
    queryFn: () => fetchPosProductsInventory(),
    enabled: isAdmin && view === 'stats',
  })

  const buvetteCategoryId = categories.find(
    (category) => category.name.trim().toLowerCase() === BUVETTE_CATEGORY_NAME.toLowerCase(),
  )?.id
  const statsProducts = (
    buvetteCategoryId
      ? inventoryProducts.filter((product) => product.categoryId === buvetteCategoryId)
      : inventoryProducts
  ).filter((product) => product.type === 'STOCKABLE')
  const isAggregate = selectedProductId === ALL
  const selectedProduct = statsProducts.find((product) => product.id === selectedProductId)

  const total = data?.meta?.total ?? 0
  const lastPage = data?.meta?.lastPage ?? 1
  const from = total === 0 ? 0 : (page - 1) * PER_PAGE + 1
  const to = Math.min(page * PER_PAGE, total)

  const categoryOptions = [
    { value: ALL, label: t('allCategories') },
    ...categories.map((c) => ({ value: c.id, label: c.name })),
  ]

  const typeOptions = [
    { value: ALL, label: t('allTypes') },
    { value: 'STOCKABLE', label: t('typeStockable') },
    { value: 'CONSUMABLE', label: t('typeConsumable') },
  ]

  const availabilityOptions = [
    { value: 'all', label: t('allProducts') },
    { value: 'available', label: t('onlyAvailable') },
    { value: 'hidden', label: t('onlyHidden') },
    { value: 'low-stock', label: t('lowStockOnlyFilter') },
    { value: 'out-of-stock', label: t('outOfStockOnlyFilter') },
    { value: 'missing-cost', label: t('missingCostOnlyFilter') },
    { value: 'points-eligible', label: t('pointsEligibleFilter') },
    { value: 'points-ineligible', label: t('pointsIneligibleFilter') },
  ]

  if (authStatus === 'loading' || !isAdmin) {
    return null
  }

  return (
    <>
      {exportModalPortal(
        <PosExportInventoryModal
          categories={categories}
          initialCategoryId={categoryFilter}
        />
      )}
      {menuQrModalPortal(<PosMenuQrModal />)}
      <LayoutWrapper
        title={t('title')}
        subTitle={t('subtitle')}
        rightActions={
          <Div className="flex w-full flex-wrap items-center gap-2">
            <Button
              id="pos-products-menu-qr-btn"
              type={EButtonType.secondary}
              size={EButtonSize.medium}
              iconPosition="left"
              icon={{
                name: IconComponentsEnum.squaresFour,
                size: ESize.sm,
                color: 'text-primary-600',
              }}
              text={t('menuQrButton')}
              onClick={openMenuQrModal}
            />
            <Button
              id="pos-products-export-inventory-btn"
              type={EButtonType.secondary}
              size={EButtonSize.medium}
              iconPosition="left"
              icon={{
                name: IconComponentsEnum.filetext,
                size: ESize.sm,
                color: 'text-primary-600',
              }}
              text={t('exportInventory')}
              onClick={openExportModal}
            />
            <Button
              id="pos-product-add-btn"
              type={EButtonType.primary}
              size={EButtonSize.medium}
              iconPosition="left"
              icon={{
                name: IconComponentsEnum.plus,
                size: ESize.sm,
                color: 'text-white',
              }}
              text={t('create')}
              onClick={() => router.push(Routes.Pos.product('new'))}
            />
          </Div>
        }
      mainSection={
        <Div className="space-y-4">
          <Tabs
            variant="pills"
            options={[
              { value: 'catalogue', label: t('viewCatalogue') },
              { value: 'stats', label: t('tabStats') },
            ]}
            value={view}
            onChange={(value) => {
              if (value === 'catalogue' || value === 'stats') setView(value)
            }}
            className="w-full sm:w-auto"
          />

          {view === 'catalogue' ? (
            <>
          <Div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <Input
              id="pos-products-search"
              leftIcon={IconComponentsEnum.search}
              rightIcon={search ? IconComponentsEnum.close : undefined}
              onRightIconClick={() => setSearch('')}
              placeholder={t('searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setSearch('')
              }}
              containerClassName="w-full lg:max-w-sm"
            />
            <Dropdown
              leftIcon="filter"
              options={categoryOptions}
              value={categoryFilter}
              onChange={(value) => {
                if (typeof value === 'string') {
                  setCategoryFilter(value)
                  setPage(1)
                }
              }}
              className={categoryFilter !== ALL ? 'border-primary-300 bg-primary-50/20' : ''}
              containerClassName="w-full lg:w-56"
            />
            <Dropdown
              leftIcon="filter"
              options={availabilityOptions}
              value={availability}
              onChange={(value) => {
                if (
                  value === 'all' ||
                  value === 'available' ||
                  value === 'hidden' ||
                  value === 'low-stock' ||
                  value === 'out-of-stock' ||
                  value === 'missing-cost' ||
                  value === 'points-eligible' ||
                  value === 'points-ineligible'
                ) {
                  setAvailability(value)
                  setPage(1)
                }
              }}
              className={availability !== 'all' ? 'border-primary-300 bg-primary-50/20' : ''}
              containerClassName="w-full lg:w-56"
            />
            <Dropdown
              leftIcon="filter"
              options={typeOptions}
              value={typeFilter}
              onChange={(value) => {
                if (value === 'all' || value === 'STOCKABLE' || value === 'CONSUMABLE') {
                  setTypeFilter(value)
                  setPage(1)
                }
              }}
              className={typeFilter !== ALL ? 'border-primary-300 bg-primary-50/20' : ''}
              containerClassName="w-full lg:w-56"
            />
            <Div className="flex items-center justify-end gap-3 lg:ms-auto">
              <Label
                variant={EVariantLabel.caption}
                color="text-gray-600"
                className="tabular-nums text-xs font-medium"
              >
                {tCommon('showingRange', { from, to, total })}
              </Label>
              <div className="flex items-center gap-1 rounded-xl border border-gray-200 bg-white p-0.5 shadow-2xs">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage(page - 1)}
                  aria-label="Previous page"
                  className="flex size-8 items-center justify-center rounded-lg text-gray-700 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:text-gray-300 disabled:hover:bg-transparent"
                >
                  <Icon
                    name={IconComponentsEnum.chevronLeft}
                    size={ESize.sm}
                    color={page > 1 ? 'text-gray-700' : 'text-gray-300'}
                  />
                </button>
                <span className="px-2 text-xs font-semibold text-gray-700 tabular-nums">
                  {page} / {Math.max(lastPage, 1)}
                </span>
                <button
                  type="button"
                  disabled={page >= lastPage}
                  onClick={() => setPage(page + 1)}
                  aria-label="Next page"
                  className="flex size-8 items-center justify-center rounded-lg text-gray-700 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:text-gray-300 disabled:hover:bg-transparent"
                >
                  <Icon
                    name={IconComponentsEnum.chevronRight}
                    size={ESize.sm}
                    color={page < lastPage ? 'text-gray-700' : 'text-gray-300'}
                  />
                </button>
              </div>
            </Div>
          </Div>

          {isLoading ? (
            <Div className="flex justify-center py-16">
              <Spinner size={ESize.lg} color="text-primary-500" />
            </Div>
          ) : null}

          {!isLoading && products.length === 0 ? (
            <Div className="rounded-xl border border-dashed border-gray-200 py-16 text-center">
              <Label variant={EVariantLabel.bodySmall} color="text-gray-500">
                {t('empty')}
              </Label>
            </Div>
          ) : null}

          <Div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </Div>
            </>
          ) : (
            <Div className="space-y-4">
              <Div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <Dropdown
                  leftIcon="filter"
                  options={[
                    { value: ALL, label: t('allProducts') },
                    ...statsProducts.map((product) => ({
                      value: product.id,
                      label: product.name,
                    })),
                  ]}
                  value={selectedProductId}
                  onChange={(value) => {
                    if (typeof value === 'string') setSelectedProductId(value)
                  }}
                  containerClassName="w-full sm:w-80"
                />
                <Label variant={EVariantLabel.caption} color="text-gray-500">
                  {t('statsSelectHint')}
                </Label>
              </Div>
              {inventoryLoading ? (
                <Div className="flex justify-center py-16">
                  <Spinner size={ESize.lg} color="text-primary-500" />
                </Div>
              ) : isAggregate ? (
                <PosProductStats categoryId={buvetteCategoryId} type="STOCKABLE" />
              ) : selectedProduct ? (
                <PosProductStats product={selectedProduct} />
              ) : (
                <Div className="rounded-xl border border-dashed border-gray-200 py-16 text-center">
                  <Label variant={EVariantLabel.bodySmall} color="text-gray-500">
                    {t('empty')}
                  </Label>
                </Div>
              )}
            </Div>
          )}
        </Div>
      }
    />
    </>
  )
}
