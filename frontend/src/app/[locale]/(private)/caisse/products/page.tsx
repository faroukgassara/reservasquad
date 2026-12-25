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
import { FilterBar, FilterSelect, Segmented, filterFieldClass } from '@/components/Organisms/Pos/PosFilterControls'
import DatePickerField from '@/components/Primitives/DatePicker/DatePickerField'
import PosThumbnail from '@/components/Organisms/Pos/PosThumbnail'
import Badge from '@/components/Primitives/Badge/Badge'
import Button from '@/components/Primitives/Button/Button'
import PosPagination from '@/components/Organisms/Pos/PosPagination'
import Div from '@/components/Primitives/Div/Div'
import ErrorState from '@/components/Primitives/ErrorState/ErrorState'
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
  type PosStatsRange,
} from '@/lib/pos-api'
import {
  EBadgeSize,
  EBadgeType,
  EButtonSize,
  EButtonType,
  EInputSize,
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
  const isTillOnly = product.availableInPos && !product.visibleToClients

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
        {isStockable || !product.availableInPos || isTillOnly ? (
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
            {isTillOnly ? (
              <Badge
                id={`pos-product-till-only-${product.id}`}
                text={t('tillOnly')}
                type={EBadgeType.revprimary}
                size={EBadgeSize.small}
              />
            ) : null}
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
  const [statsCategory, setStatsCategory] = useState<string>(ALL)
  const [statsType, setStatsType] = useState<ProductTypeFilter>(ALL)
  const [statsMode, setStatsMode] = useState<'all' | 'custom'>('all')
  const [statsStart, setStatsStart] = useState('')
  const [statsEnd, setStatsEnd] = useState('')
  // The dates apply as soon as they are picked: no separate Apply step.
  const statsRange: PosStatsRange =
    statsMode === 'custom' ? { startDate: statsStart || undefined, endDate: statsEnd || undefined } : {}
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

  const { data: categories = [], isError: categoriesFailed, refetch: refetchCategories } = useQuery({
    queryKey: ['pos-categories'],
    queryFn: fetchPosCategories,
    enabled: isAdmin,
  })

  const { data, isLoading, isError, refetch } = useQuery({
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

  const {
    data: inventoryProducts = [],
    isLoading: inventoryLoading,
    isError: inventoryFailed,
    refetch: refetchInventory,
  } = useQuery({
    queryKey: ['pos-products-inventory'],
    queryFn: () => fetchPosProductsInventory(),
    enabled: isAdmin && view === 'stats',
  })

  const statsCategoryId = statsCategory === ALL ? undefined : statsCategory
  const statsProducts = inventoryProducts.filter(
    (product) =>
      (statsType === ALL || product.type === statsType) &&
      (!statsCategoryId || product.categoryId === statsCategoryId),
  )
  const isAggregate = selectedProductId === ALL
  const selectedProduct = statsProducts.find((product) => product.id === selectedProductId)

  const total = data?.meta?.total ?? 0
  const filtered = !!search || categoryFilter !== ALL || typeFilter !== ALL || availability !== ALL

  const resetFilters = () => {
    setSearch('')
    setCategoryFilter(ALL)
    setTypeFilter(ALL)
    setAvailability('all')
    setPage(1)
  }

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
              variant="underline"
              options={[
                { value: 'catalogue', label: t('viewCatalogue') },
                { value: 'stats', label: t('tabStats') },
              ]}
              value={view}
              onChange={(value) => {
                if (value === 'catalogue' || value === 'stats') setView(value)
              }}
            />

            {view === 'catalogue' ? (
              <>
                {categoriesFailed ? <ErrorState onRetry={() => void refetchCategories()} /> : null}

                <FilterBar>
                  <Input
                    id="pos-products-search"
                    size={EInputSize.small}
                    leftIcon={IconComponentsEnum.search}
                    rightIcon={search ? IconComponentsEnum.close : undefined}
                    rightIconLabel={tCommon('clearSearch')}
                    onRightIconClick={() => setSearch('')}
                    placeholder={t('searchPlaceholder')}
                    aria-label={t('searchPlaceholder')}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setSearch('')
                    }}
                    containerClassName="w-full sm:min-w-64 sm:flex-1"
                    className={filterFieldClass(search !== '')}
                  />
                  <FilterSelect
                    id="pos-products-category"
                    icon="layers"
                    options={categoryOptions}
                    value={categoryFilter}
                    allValue={ALL}
                    className="w-[calc(50%-0.25rem)] sm:w-48"
                    onChange={(value) => {
                      setCategoryFilter(value)
                      setPage(1)
                    }}
                  />
                  <FilterSelect
                    id="pos-products-type"
                    icon="squaresFour"
                    options={typeOptions}
                    value={typeFilter}
                    allValue={ALL}
                    className="w-[calc(50%-0.25rem)] sm:w-44"
                    onChange={(value) => {
                      if (value === 'all' || value === 'STOCKABLE' || value === 'CONSUMABLE') {
                        setTypeFilter(value)
                        setPage(1)
                      }
                    }}
                  />
                  <FilterSelect
                    id="pos-products-stock"
                    icon="archive"
                    options={availabilityOptions}
                    value={availability}
                    allValue="all"
                    className="sm:w-48"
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
                  />
                  {filtered ? (
                    <button
                      id="pos-products-reset-filters"
                      type="button"
                      onClick={resetFilters}
                      className="h-8 cursor-pointer rounded-lg px-2 text-sm font-semibold text-primary-600 hover:bg-gray-50"
                    >
                      {tCommon('reset')}
                    </button>
                  ) : null}
                </FilterBar>

                {isError ? <ErrorState onRetry={() => void refetch()} /> : null}

                {isLoading ? (
                  <Div className="flex justify-center py-16">
                    <Spinner size={ESize.lg} color="text-primary-500" />
                  </Div>
                ) : null}

                {!isLoading && !isError && products.length === 0 ? (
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

                <PosPagination page={page} perPage={PER_PAGE} total={total} onChange={setPage} />
              </>
            ) : (
              <Div className="space-y-4">
                <FilterBar>
                  <FilterSelect
                    id="pos-stats-category"
                    icon="layers"
                    options={categoryOptions}
                    value={statsCategory}
                    allValue={ALL}
                    className="w-[calc(50%-0.25rem)] sm:w-48"
                    onChange={(value) => {
                      setStatsCategory(value)
                      setSelectedProductId(ALL)
                    }}
                  />
                  <FilterSelect
                    id="pos-stats-type"
                    icon="squaresFour"
                    options={typeOptions}
                    value={statsType}
                    allValue={ALL}
                    className="w-[calc(50%-0.25rem)] sm:w-48"
                    onChange={(value) => {
                      if (value === 'all' || value === 'STOCKABLE' || value === 'CONSUMABLE') {
                        setStatsType(value)
                        setSelectedProductId(ALL)
                      }
                    }}
                  />
                  <FilterSelect
                    id="pos-stats-product"
                    icon="shoppingCart"
                    searchable
                    options={[
                      { value: ALL, label: t('allProducts') },
                      ...statsProducts.map((product) => ({ value: product.id, label: product.name })),
                    ]}
                    value={selectedProductId}
                    allValue={ALL}
                    className="sm:w-60"
                    onChange={setSelectedProductId}
                  />
                  <span aria-hidden className="mx-1 hidden h-5 w-px bg-gray-200 sm:block" />
                  <Segmented
                    label={t('statsPeriodAll')}
                    options={[
                      { value: 'all', label: t('statsPeriodAll') },
                      { value: 'custom', label: t('statsPeriodCustom') },
                    ]}
                    value={statsMode}
                    onChange={setStatsMode}
                  />
                  {statsMode === 'custom' ? (
                    <div className="flex w-full items-center gap-1.5 sm:w-auto">
                      <DatePickerField
                        id="pos-product-stats-start"
                        size={EInputSize.small}
                        placeholder={t('statsStartDate')}
                        containerClassName="flex-1 sm:w-40 sm:flex-none"
                        className={filterFieldClass(statsStart !== '')}
                        value={statsStart}
                        max={statsEnd || undefined}
                        onChange={setStatsStart}
                      />
                      <span aria-hidden className="text-gray-400">
                        –
                      </span>
                      <DatePickerField
                        id="pos-product-stats-end"
                        size={EInputSize.small}
                        placeholder={t('statsEndDate')}
                        containerClassName="flex-1 sm:w-40 sm:flex-none"
                        className={filterFieldClass(statsEnd !== '')}
                        value={statsEnd}
                        min={statsStart || undefined}
                        onChange={setStatsEnd}
                      />
                    </div>
                  ) : null}
                  <Label variant={EVariantLabel.caption} color="text-gray-500" className="sm:ms-auto">
                    {t('statsScope')}
                  </Label>
                </FilterBar>
                {inventoryFailed ? (
                  <ErrorState onRetry={() => void refetchInventory()} />
                ) : inventoryLoading ? (
                  <Div className="flex justify-center py-16">
                    <Spinner size={ESize.lg} color="text-primary-500" />
                  </Div>
                ) : isAggregate ? (
                  <PosProductStats
                    categoryId={statsCategoryId}
                    type={statsType === ALL ? undefined : statsType}
                    range={statsRange}
                  />
                ) : selectedProduct ? (
                  <PosProductStats product={selectedProduct} range={statsRange} />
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
