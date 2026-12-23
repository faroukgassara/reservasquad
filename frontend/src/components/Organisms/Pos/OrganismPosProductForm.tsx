'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { useForm, useStore } from '@tanstack/react-form'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslations } from 'next-intl'
import ConfirmationModal from '@/components/Modals/ConfirmationModal/ConfirmationModal'
import PosUnsavedChip from '@/components/Organisms/Pos/PosUnsavedChip'
import Badge from '@/components/Primitives/Badge/Badge'
import Button from '@/components/Primitives/Button/Button'
import Div from '@/components/Primitives/Div/Div'
import ErrorState from '@/components/Primitives/ErrorState/ErrorState'
import Dropdown from '@/components/Primitives/Dropdown/Dropdown'
import Icon from '@/components/Primitives/Icon/Icon'
import IconButton from '@/components/Primitives/IconButton/IconButton';
import ImageUpload from '@/components/Primitives/ImageUpload/ImageUpload'
import Input from '@/components/Primitives/Input/Input'
import Label from '@/components/Primitives/Label/Label'
import StatCard from '@/components/Primitives/StatCard/StatCard'
import Tabs from '@/components/Primitives/Tabs/Tabs'
import Toggle from '@/components/Primitives/Toggle/Toggle'
import { useToast } from '@/contexts/ToastContext'
import { formatMoney } from '@/lib/daily-income-api'
import {
  createPosStockEntry,
  deletePosStockEntry,
  fetchPosProductStockMovements,
  fetchPosStockEntries,
  formatPosDateTime,
  POS_TAX_RATES,
  setPosProductStock,
  toAmount,
  type PosCategory,
  type PosProduct,
  type PosProductType,
  type SubscriptionUnit,
} from '@/lib/pos-api'
import {
  EBadgeSize,
  EBadgeType,
  EButtonSize,
  EButtonType,
  EInputType,
  ESize,
  EToastType,
  EVariantLabel,
  IconComponentsEnum,
} from '@/Enum/Enum'

const NO_CATEGORY = '__none__'

export interface PosProductFormValues {
  name: string
  imageUrl: string
  type: PosProductType
  price: string
  cost: string
  categoryId: string
  reference: string
  barcodes: string[]
  availableInPos: boolean
  eligibleForPoints: boolean
  visibleToClients: boolean
  minStock: string
  taxRate: string
  isSubscription: boolean
  subscriptionDuration: string
}

function initialBarcodes(product: PosProduct | null): string[] {
  if (!product) return []
  if (product.barcodes?.length) return [...product.barcodes]
  return product.barcode ? [product.barcode] : []
}

const UNIT_DAYS: Record<SubscriptionUnit, number> = { DAY: 1, WEEK: 7, MONTH: 30, YEAR: 365 }

function subscriptionDays(product: PosProduct | null): number {
  if (!product?.subscriptionDuration || !product.subscriptionUnit) return 30
  return product.subscriptionDuration * UNIT_DAYS[product.subscriptionUnit]
}

interface IOrganismPosProductForm {
  product: PosProduct | null
  categories: PosCategory[]
  onSubmit: (values: PosProductFormValues) => Promise<void>
  onCancel: () => void
  onDirtyChange?: (dirty: boolean) => void
  isLoading?: boolean
}

type ProductTab = 'general' | 'sale' | 'purchase'

/** Key order matters: unsaved changes are found by comparing the serialised values. */
function toFormValues(product: PosProduct | null): PosProductFormValues {
  return {
    name: product?.name ?? '',
    imageUrl: product?.imageUrl ?? '',
    type: product?.type ?? 'CONSUMABLE',
    price: product ? String(toAmount(product.price)) : '',
    cost: product ? String(toAmount(product.cost)) : '0',
    categoryId: product?.categoryId ?? NO_CATEGORY,
    reference: product?.reference ?? '',
    barcodes: initialBarcodes(product),
    availableInPos: product?.availableInPos ?? true,
    eligibleForPoints: product?.eligibleForPoints ?? true,
    visibleToClients: product?.visibleToClients ?? true,
    minStock: product?.minStock !== null && product?.minStock !== undefined ? String(toAmount(product.minStock)) : '10',
    taxRate: String(toAmount(product?.taxRate)),
    isSubscription: !!product?.subscriptionDuration,
    subscriptionDuration: String(subscriptionDays(product)),
  }
}

function parseAmount(value: string): number {
  return Number(value.replace(',', '.'))
}

function isValidAmount(value: string): boolean {
  const amount = parseAmount(value)
  return value.trim() !== '' && Number.isFinite(amount) && amount >= 0
}

function FormSection({
  title,
  children,
  className = '',
}: Readonly<{ title: string; children: ReactNode; className?: string }>) {
  return (
    <Div className={`space-y-4 rounded-xl border border-gray-100 p-4 sm:p-5 ${className}`}>
      <Label variant={EVariantLabel.subtitle} color="text-gray-900">
        {title}
      </Label>
      {children}
    </Div>
  )
}

function ToggleRow({
  id,
  title,
  hint,
  checked,
  onChange,
}: Readonly<{
  id: string
  title: string
  hint: string
  checked: boolean
  onChange: (checked: boolean) => void
}>) {
  return (
    <Div className="flex items-center justify-between gap-4">
      <Div className="flex flex-col">
        <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="font-medium">
          {title}
        </Label>
        <Label variant={EVariantLabel.caption} color="text-gray-500">
          {hint}
        </Label>
      </Div>
      <Toggle id={id} label={title} checked={checked} onChange={onChange} />
    </Div>
  )
}

function BarcodesField({
  codes,
  onChange,
  label,
  hint,
  addLabel,
  placeholder,
}: Readonly<{
  codes: string[]
  onChange: (codes: string[]) => void
  label: string
  hint: string
  addLabel: string
  placeholder: string
}>) {
  const tCommon = useTranslations('common')
  const [draft, setDraft] = useState('')

  const addCode = () => {
    const trimmed = draft.trim()
    if (!trimmed) return
    const exists = codes.some((c) => c.toLowerCase() === trimmed.toLowerCase())
    if (!exists) onChange([...codes, trimmed])
    setDraft('')
  }

  return (
    <Div className="space-y-2">
      <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="font-medium">
        {label}
      </Label>
      {codes.length > 0 ? (
        <Div className="flex flex-wrap gap-2">
          {codes.map((code) => (
            <Div
              key={code}
              className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-neutral-50 px-2 py-1"
            >
              <Label variant={EVariantLabel.caption} color="text-gray-900">
                {code}
              </Label>
              <IconButton
                  icon={IconComponentsEnum.close}
                  label={`${tCommon('delete')} ${code}`}
                  size={ESize.sm}
                  color="text-gray-500"
                  className="-my-2 -me-2"
                  onClick={() => onChange(codes.filter((c) => c !== code))}
              />
            </Div>
          ))}
        </Div>
      ) : null}
      <Div className="flex items-end gap-2">
        <Div className="min-w-0 flex-1">
          <Input
            id="pos-product-barcode-draft"
            label=""
            value={draft}
            placeholder={placeholder}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                addCode()
              }
            }}
          />
        </Div>
        <Button
          id="pos-product-barcode-add-button"
          text={addLabel}
          type={EButtonType.secondary}
          size={EButtonSize.medium}
          onClick={addCode}
          disabled={!draft.trim()}
        />
      </Div>
      <Label variant={EVariantLabel.caption} color="text-gray-500">
        {hint}
      </Label>
    </Div>
  )
}

function PosProductPurchases({
  product,
  onCostUpdated,
}: Readonly<{ product: PosProduct; onCostUpdated: (cost: number) => void }>) {
  const t = useTranslations('pos.products')
  const tCommon = useTranslations('common')
  const queryClient = useQueryClient()
  const { openToast } = useToast()

  const [pendingStock, setPendingStock] = useState<number | null>(null)
  const [cancelEntry, setCancelEntry] = useState<{ id: string; quantity: number } | null>(null)
  const [pendingPurchase, setPendingPurchase] = useState<Parameters<typeof createPosStockEntry>[1] | null>(null)

  const { data: stats, isLoading: statsLoading, isError: statsFailed, refetch: refetchStats } = useQuery({
    queryKey: ['pos-product-stock-movements', product.id],
    queryFn: () => fetchPosProductStockMovements(product.id),
  })
  const { data: entries = [], isLoading, isError: entriesFailed, refetch: refetchEntries } = useQuery({
    queryKey: ['pos-stock-entries', product.id],
    queryFn: () => fetchPosStockEntries(product.id),
  })

  const addMutation = useMutation({
    mutationFn: (body: Parameters<typeof createPosStockEntry>[1]) =>
      createPosStockEntry(product.id, body),
    onSettled: () => setPendingPurchase(null),
    onSuccess: (entry) => {
      const unitCost = toAmount(entry.unitCost)
      if (unitCost > 0) onCostUpdated(unitCost)
      void queryClient.invalidateQueries({
        queryKey: ['pos-product-stock-movements', product.id],
      })
      void queryClient.invalidateQueries({ queryKey: ['pos-product-stats', product.id] })
      void queryClient.invalidateQueries({
        queryKey: ['pos-stock-entries', product.id],
      })
      void queryClient.invalidateQueries({ queryKey: ['pos-products'] })
      void queryClient.invalidateQueries({ queryKey: ['pos-products-available'] })
      void queryClient.invalidateQueries({ queryKey: ['pos-product', product.id] })
      openToast(tCommon('success'), t('purchaseAdded'), {
        type: EToastType.SUCCESS,
      })
      form.reset()
    },
    onError: (error: Error) =>
      openToast(tCommon('error'), error.message, { type: EToastType.ERROR }),
  })

  const cancelMutation = useMutation({
    mutationFn: (entryId: string) => deletePosStockEntry(product.id, entryId),
    onSettled: () => setCancelEntry(null),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pos-product-stock-movements', product.id] })
      void queryClient.invalidateQueries({ queryKey: ['pos-product-stats', product.id] })
      void queryClient.invalidateQueries({ queryKey: ['pos-stock-entries', product.id] })
      void queryClient.invalidateQueries({ queryKey: ['pos-products'] })
      void queryClient.invalidateQueries({ queryKey: ['pos-products-available'] })
      void queryClient.invalidateQueries({ queryKey: ['pos-product', product.id] })
      openToast(tCommon('success'), t('purchaseCancelled'), { type: EToastType.SUCCESS })
    },
    onError: (error: Error) => openToast(tCommon('error'), error.message, { type: EToastType.ERROR }),
  })

  const form = useForm({
    defaultValues: {
      quantity: '',
      unitCost: String(toAmount(product.cost)),
      supplier: '',
    },
    // Only asks for confirmation: a purchase cannot be edited afterwards.
    onSubmit: async ({ value }) => {
      setPendingPurchase({
        quantity: parseAmount(value.quantity),
        unitCost: parseAmount(value.unitCost) || 0,
        supplier: value.supplier.trim() || undefined,
      })
    },
  })

  const currentStock = stats?.remaining ?? toAmount(product.stockQty)
  const [stockValue, setStockValue] = useState(() => String(currentStock))
  const [prevStockSource, setPrevStockSource] = useState({ stats, stockQty: product.stockQty })
  if (prevStockSource.stats !== stats || prevStockSource.stockQty !== product.stockQty) {
    setPrevStockSource({ stats, stockQty: product.stockQty })
    if (stats) setStockValue(String(stats.remaining ?? toAmount(product.stockQty)))
  }

  const adjustStockMutation = useMutation({
    mutationFn: (stock: number) => setPosProductStock(product.id, stock),
    onSettled: () => setPendingStock(null),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['pos-product-stock-movements', product.id],
      })
      void queryClient.invalidateQueries({ queryKey: ['pos-product-stats', product.id] })
      void queryClient.invalidateQueries({ queryKey: ['pos-products'] })
      void queryClient.invalidateQueries({ queryKey: ['pos-products-available'] })
      void queryClient.invalidateQueries({ queryKey: ['pos-products-inventory'] })
      void queryClient.invalidateQueries({ queryKey: ['pos-product', product.id] })
      openToast(tCommon('success'), t('stockUpdated'), {
        type: EToastType.SUCCESS,
      })
    },
    onError: (error: Error) =>
      openToast(tCommon('error'), error.message, { type: EToastType.ERROR }),
  })

  return (
    <Div className="space-y-4">
      {pendingStock !== null ? (
        <ConfirmationModal
          overlay
          icon={IconComponentsEnum.alert}
          title={t('adjustStock')}
          itemName={`${product.name} : ${currentStock} → ${pendingStock}`}
          description={t('adjustStockHint')}
          submitBtnText={t('adjustStockAction')}
          cancelBtnText={tCommon('cancel')}
          isLoading={adjustStockMutation.isPending}
          onCancel={() => setPendingStock(null)}
          onSubmit={() => adjustStockMutation.mutate(pendingStock)}
        />
      ) : null}
      {cancelEntry ? (
        <ConfirmationModal
          overlay
          icon={IconComponentsEnum.alert}
          title={t('cancelPurchase')}
          itemName={`${product.name} : ${t('units', { count: cancelEntry.quantity })}`}
          description={t('cancelPurchaseHint')}
          submitBtnText={t('cancelPurchaseAction')}
          cancelBtnText={tCommon('cancel')}
          isLoading={cancelMutation.isPending}
          onCancel={() => setCancelEntry(null)}
          onSubmit={() => cancelMutation.mutate(cancelEntry.id)}
        />
      ) : null}
      {pendingPurchase ? (
        <ConfirmationModal
          overlay
          icon={IconComponentsEnum.alert}
          title={t('addPurchase')}
          itemName={
            product.type === 'STOCKABLE'
              ? `${product.name} : ${currentStock} → ${currentStock + pendingPurchase.quantity}`
              : product.name
          }
          description={t('purchaseConfirm', {
            quantity: pendingPurchase.quantity,
            cost: formatMoney(pendingPurchase.unitCost),
          })}
          submitBtnText={t('addPurchase')}
          cancelBtnText={tCommon('cancel')}
          isLoading={addMutation.isPending}
          onCancel={() => setPendingPurchase(null)}
          onSubmit={() => addMutation.mutate(pendingPurchase)}
        />
      ) : null}
      {statsFailed ? <ErrorState onRetry={() => void refetchStats()} /> : null}
      <Div className={statsFailed ? 'hidden' : 'grid grid-cols-1 gap-3 sm:grid-cols-2'}>
        <StatCard
          icon={IconComponentsEnum.archive}
          iconBg="bg-success-50"
          iconColor="text-success-700"
          label={t('stock')}
          value={t('units', { count: currentStock })}
          isLoading={statsLoading}
          action={
            product.type === 'STOCKABLE' &&
            currentStock <=
              (product.minStock !== null && product.minStock !== undefined
                ? toAmount(product.minStock)
                : 10) ? (
              <Badge
                id="pos-product-stat-low-stock-badge"
                text={currentStock <= 0 ? t('outOfStockBadge') : t('lowStock')}
                type={currentStock <= 0 ? EBadgeType.error : EBadgeType.warning}
                size={EBadgeSize.tiny}
              />
            ) : undefined
          }
        />
        <StatCard
          icon={IconComponentsEnum.shoppingCart}
          iconBg="bg-primary-50"
          iconColor="text-primary-600"
          label={t('sold')}
          value={stats ? t('units', { count: stats.sold }) : '—'}
          isLoading={statsLoading}
          action={
            stats?.soldOrdersCount && stats.soldOrdersCount > 0 ? (
              <Badge
                id="pos-product-sold-orders-badge"
                text={t('statsOrders', { count: stats.soldOrdersCount })}
                type={EBadgeType.primary}
                size={EBadgeSize.tiny}
              />
            ) : undefined
          }
        />
      </Div>

      <Div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-5">
        <Div className="space-y-4 lg:col-span-2">
        {product.type === 'STOCKABLE' ? (
          <FormSection title={t('adjustStock')}>
            <Input
              id="pos-stock-value"
              label={t('stock')}
              type={EInputType.number}
              value={stockValue}
              onChange={(e) => setStockValue(e.target.value)}
              hintText={
                isValidAmount(stockValue) && parseAmount(stockValue) !== currentStock
                  ? `${currentStock} → ${parseAmount(stockValue)}`
                  : t('adjustStockHint')
              }
              error={stockValue.trim() !== '' && !isValidAmount(stockValue)}
            />
            <Button
              id="pos-stock-submit"
              type={EButtonType.secondary}
              size={EButtonSize.medium}
              text={t('adjustStockAction')}
              disabled={!isValidAmount(stockValue)}
              onClick={() => setPendingStock(parseAmount(stockValue))}
              className="w-full"
            />
          </FormSection>
        ) : null}
        <FormSection title={t('addPurchase')}>
          <Div className="grid grid-cols-2 gap-3">
            <form.Field
              name="quantity"
              validators={{
                onSubmit: ({ value }) =>
                  isValidAmount(value) && parseAmount(value) > 0
                    ? undefined
                    : t('invalidQuantity'),
              }}
            >
              {({ state, handleChange }) => (
                <Input
                  id="pos-purchase-quantity"
                  label={t('quantity')}
                  value={state.value}
                  type={EInputType.number}
                  onChange={(e) => handleChange(e.target.value)}
                  required
                  hintText={
                    state.meta.errors?.[0]
                      ? String(state.meta.errors[0])
                      : undefined
                  }
                  error={!!state.meta.errors?.length}
                />
              )}
            </form.Field>
            <form.Field name="unitCost">
              {({ state, handleChange }) => (
                <Input
                  id="pos-purchase-unit-cost"
                  label={t('unitCost')}
                  value={state.value}
                  type={EInputType.number}
                  onChange={(e) => handleChange(e.target.value)}
                />
              )}
            </form.Field>
          </Div>
          <form.Field name="supplier">
            {({ state, handleChange }) => (
              <Input
                id="pos-purchase-supplier"
                label={t('supplier')}
                value={state.value}
                onChange={(e) => handleChange(e.target.value)}
              />
            )}
          </form.Field>
          <Button
            id="pos-purchase-submit"
            type={EButtonType.secondary}
            size={EButtonSize.medium}
            text={t('addPurchase')}
            onClick={() => form.handleSubmit()}
            className="w-full"
          />
        </FormSection>
        </Div>

        <FormSection title={t('purchaseHistory')} className="lg:col-span-3">
          {entriesFailed ? (
            <ErrorState onRetry={() => void refetchEntries()} />
          ) : !isLoading && entries.length === 0 ? (
            <Div className="flex flex-col items-center gap-2 rounded-lg bg-gray-50 py-8">
              <Icon name={IconComponentsEnum.archive} size={ESize.md} color="text-gray-400" />
              <Label variant={EVariantLabel.bodySmall} color="text-gray-500">
                {t('noPurchases')}
              </Label>
            </Div>
          ) : (
            <Div className="max-h-96 divide-y divide-gray-100 overflow-y-auto rounded-lg border border-gray-100">
              {entries.map((entry) => (
                <Div
                  key={entry.id}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <Div className="flex min-w-0 flex-col">
                    <Label
                      variant={EVariantLabel.bodySmall}
                      color="text-gray-900"
                      className="truncate font-medium"
                    >
                      {entry.supplier || t('noSupplier')}
                    </Label>
                    <Label variant={EVariantLabel.caption} color="text-gray-500">
                      {formatPosDateTime(entry.createdAt)}
                    </Label>
                  </Div>
                  <Div className="flex shrink-0 items-center gap-2">
                    <Div className="flex flex-col items-end">
                      <Label
                        variant={EVariantLabel.bodySmall}
                        color="text-gray-900"
                        className="font-semibold tabular-nums"
                      >
                        {t('units', { count: toAmount(entry.quantity) })}
                      </Label>
                      <Label variant={EVariantLabel.caption} color="text-gray-500" className="tabular-nums">
                        {t('unitCostValue', { value: formatMoney(toAmount(entry.unitCost)) })}
                      </Label>
                    </Div>
                    <button
                      type="button"
                      aria-label={t('cancelPurchase')}
                      title={t('cancelPurchase')}
                      onClick={() => setCancelEntry({ id: entry.id, quantity: toAmount(entry.quantity) })}
                      className="flex size-11 cursor-pointer items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-danger-600 sm:size-8"
                    >
                      <Icon name={IconComponentsEnum.close} size={ESize.xs} color="text-gray-500" />
                    </button>
                  </Div>
                </Div>
              ))}
            </Div>
          )}
        </FormSection>
      </Div>
    </Div>
  )
}

export default function OrganismPosProductForm({
  product,
  categories,
  onSubmit,
  onCancel,
  onDirtyChange,
  isLoading = false,
}: Readonly<IOrganismPosProductForm>) {
  const t = useTranslations('pos.products')
  const tCommon = useTranslations('common')
  const [tab, setTab] = useState<ProductTab>('general')

  // What was last saved: anything else is unsaved work.
  const [baseline, setBaseline] = useState(() => toFormValues(product))

  const form = useForm({
    defaultValues: toFormValues(product),
    onSubmit: async ({ value }) => {
      await onSubmit({
        ...value,
        categoryId: value.categoryId === NO_CATEGORY ? '' : value.categoryId,
        taxRate: value.isSubscription ? '0' : value.taxRate,
      })
      setBaseline(value)
    },
  })

  const dirty = useStore(form.store, (state) => JSON.stringify(state.values) !== JSON.stringify(baseline))
  useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])

  const tabOptions = [
    { value: 'general', label: t('tabGeneral') },
    { value: 'sale', label: t('tabSale') },
    ...(product
      ? [
          { value: 'purchase', label: t('tabPurchase') },
        ]
      : []),
  ]

  const categoryOptions = [
    { value: NO_CATEGORY, label: t('noCategory') },
    ...categories.map((c) => ({ value: c.id, label: c.name })),
  ]

  return (
    <form
      className="rounded-2xl border border-gray-100 bg-white shadow-sm"
      onSubmit={(e) => {
        e.preventDefault()
        e.stopPropagation()
        form.handleSubmit()
      }}
    >
      <Div className="flex flex-col-reverse gap-5 border-b border-gray-100 p-5 sm:flex-row sm:items-start">
        <Div className="min-w-0 flex-1 space-y-3">
          <form.Field
            name="name"
            validators={{
              onSubmit: ({ value }) =>
                value.trim() ? undefined : t('nameRequired'),
            }}
          >
            {({ state, handleChange }) => (
              <Input
                id="pos-product-name"
                label={t('name')}
                value={state.value}
                onChange={(e) => handleChange(e.target.value)}
                required
                hintText={
                  state.meta.errors?.[0]
                    ? String(state.meta.errors[0])
                    : undefined
                }
                error={!!state.meta.errors?.length}
              />
            )}
          </form.Field>
          <form.Subscribe
            selector={(state) =>
              [
                state.values.type,
                state.values.availableInPos,
                state.values.isSubscription,
                state.values.subscriptionDuration,
              ] as const
            }
          >
            {([type, availableInPos, isSubscription, duration]) => (
              <Div className="flex flex-wrap gap-2">
                <Badge
                  id="pos-product-type-badge"
                  text={type === 'STOCKABLE' ? t('typeStockable') : t('typeConsumable')}
                  type={EBadgeType.revprimary}
                  size={EBadgeSize.tiny}
                />
                {product && product.type === 'STOCKABLE' && product.minStock !== null && product.minStock !== undefined && toAmount(product.stockQty) <= toAmount(product.minStock) ? (
                  <Badge
                    id="pos-product-header-low-stock-badge"
                    text={toAmount(product.stockQty) <= 0 ? t('outOfStockBadge') : t('lowStock')}
                    type={toAmount(product.stockQty) <= 0 ? EBadgeType.reverror : EBadgeType.revwarning}
                    size={EBadgeSize.tiny}
                  />
                ) : null}
                {isSubscription ? (
                  <Badge
                    id="pos-product-subscription-badge"
                    text={t('subscriptionBadge', { count: Number(duration) || 0 })}
                    type={EBadgeType.revwarning}
                    size={EBadgeSize.tiny}
                  />
                ) : (
                  <Badge
                    id="pos-product-pos-badge"
                    text={availableInPos ? t('onlyAvailable') : t('onlyHidden')}
                    type={availableInPos ? EBadgeType.revsuccess : EBadgeType.reverror}
                    size={EBadgeSize.tiny}
                  />
                )}
              </Div>
            )}
          </form.Subscribe>
        </Div>
        <Div className="w-full sm:w-40">
          <form.Field name="imageUrl">
            {({ state, handleChange }) => (
              <ImageUpload
                id="pos-product-image"
                label={t('image')}
                previewClassName="h-24"
                value={state.value}
                uploadEndpoint="/api/pos/upload?type=product"
                onChange={handleChange}
                onClear={() => handleChange('')}
              />
            )}
          </form.Field>
        </Div>
      </Div>

      <Div className="space-y-4 p-5">
        <Tabs
          variant="pills"
          options={tabOptions}
          value={tab}
          onChange={(value) => setTab(value as ProductTab)}
          className="w-full sm:w-auto"
        />

        <Div
          className={tab === 'general' ? 'grid grid-cols-1 gap-4 lg:grid-cols-2' : 'hidden'}
        >
          <FormSection title={t('sectionPricing')}>
            <Div className="grid grid-cols-2 gap-3">
              <form.Field
                name="price"
                validators={{
                  onSubmit: ({ value }) =>
                    isValidAmount(value) ? undefined : t('invalidPrice'),
                }}
              >
                {({ state, handleChange }) => (
                  <Input
                    id="pos-product-price"
                    label={t('price')}
                    value={state.value}
                    type={EInputType.number}
                    onChange={(e) => handleChange(e.target.value)}
                    required
                    hintText={
                      state.meta.errors?.[0]
                        ? String(state.meta.errors[0])
                        : undefined
                    }
                    error={!!state.meta.errors?.length}
                  />
                )}
              </form.Field>
              <form.Field
                name="cost"
                validators={{
                  onSubmit: ({ value }) =>
                    isValidAmount(value) ? undefined : t('invalidPrice'),
                }}
              >
                {({ state, handleChange }) => (
                  <Input
                    id="pos-product-cost"
                    label={t('cost')}
                    value={state.value}
                    type={EInputType.number}
                    onChange={(e) => handleChange(e.target.value)}
                    hintText={
                      state.meta.errors?.[0]
                        ? String(state.meta.errors[0])
                        : t('costHint')
                    }
                    error={!!state.meta.errors?.length}
                  />
                )}
              </form.Field>
            </Div>
            <form.Subscribe selector={(state) => [state.values.price, state.values.cost] as const}>
              {([price, cost]) => {
                const margin = isValidAmount(price) && isValidAmount(cost)
                  ? parseAmount(price) - parseAmount(cost)
                  : null
                const marginRate = margin !== null && parseAmount(price) > 0
                  ? Math.round((margin / parseAmount(price)) * 100)
                  : null
                return (
                  <Div className="flex items-center justify-between gap-3 rounded-lg bg-gray-50 px-4 py-3">
                    <Label variant={EVariantLabel.bodySmall} color="text-gray-600">
                      {t('margin')}
                    </Label>
                    <Label
                      variant={EVariantLabel.bodySmall}
                      color={margin !== null && margin < 0 ? 'text-danger-600' : 'text-success-700'}
                      className="font-semibold tabular-nums"
                    >
                      {margin === null
                        ? '—'
                        : `${formatMoney(margin)}${marginRate === null ? '' : ` · ${marginRate}%`}`}
                    </Label>
                  </Div>
                )
              }}
            </form.Subscribe>
            <form.Field name="eligibleForPoints">
              {({ state, handleChange }) => (
                <ToggleRow
                  id="pos-product-points"
                  title={t('eligibleForPoints')}
                  hint={t('eligibleForPointsHint')}
                  checked={state.value}
                  onChange={handleChange}
                />
              )}
            </form.Field>
          </FormSection>
          <FormSection title={t('sectionDetails')}>
            <Div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2">
              <form.Field name="type">
                {({ state, handleChange }) => (
                  <Dropdown
                    label={t('type')}
                    options={[
                      { value: 'CONSUMABLE', label: t('typeConsumable') },
                      { value: 'STOCKABLE', label: t('typeStockable') },
                    ]}
                    value={state.value}
                    onChange={(value) => {
                      if (value === 'CONSUMABLE' || value === 'STOCKABLE')
                        handleChange(value)
                    }}
                    hintText={t('typeHint')}
                  />
                )}
              </form.Field>
              <form.Field name="categoryId">
                {({ state, handleChange }) => (
                  <Dropdown
                    label={t('category')}
                    options={categoryOptions}
                    value={state.value}
                    onChange={(value) => {
                      if (typeof value === 'string') handleChange(value)
                    }}
                  />
                )}
              </form.Field>
              <form.Subscribe selector={(state) => state.values.type}>
                {(productType) =>
                  productType === 'STOCKABLE' ? (
                    <form.Field
                      name="minStock"
                      validators={{
                        onChange: ({ value }) =>
                          value.trim() === '' || isValidAmount(value)
                            ? undefined
                            : t('invalidPrice'),
                      }}
                    >
                      {({ state, handleChange }) => (
                        <Input
                          id="pos-product-min-stock"
                          label={t('minStock')}
                          placeholder={t('minStockPlaceholder')}
                          value={state.value}
                          type={EInputType.number}
                          onChange={(e) => handleChange(e.target.value)}
                          hintText={t('minStockHint')}
                        />
                      )}
                    </form.Field>
                  ) : null
                }
              </form.Subscribe>
              <form.Field name="reference">
                {({ state, handleChange }) => (
                  <Input
                    id="pos-product-reference"
                    label={t('reference')}
                    value={state.value}
                    onChange={(e) => handleChange(e.target.value)}
                  />
                )}
              </form.Field>
              <form.Field name="barcodes">
                {({ state, handleChange }) => (
                  <BarcodesField
                    codes={state.value}
                    onChange={handleChange}
                    label={t('barcodes')}
                    hint={t('barcodesHint')}
                    addLabel={t('barcodeAdd')}
                    placeholder={t('barcodePlaceholder')}
                  />
                )}
              </form.Field>
            </Div>
          </FormSection>
        </Div>

        <Div className={tab === 'sale' ? 'grid grid-cols-1 items-start gap-4 lg:grid-cols-2' : 'hidden'}>
          <form.Subscribe selector={(state) => state.values.isSubscription}>
            {(isSubscription) =>
              isSubscription ? null : (
                <FormSection title={t('sectionPos')}>
                  <form.Field name="availableInPos">
                    {({ state, handleChange }) => (
                      <ToggleRow
                        id="pos-product-available"
                        title={t('availableInPos')}
                        hint={t('availableInPosHint')}
                        checked={state.value}
                        onChange={handleChange}
                      />
                    )}
                  </form.Field>
                  {/* A product hidden from the till is hidden from clients too, so there is nothing to choose. */}
                  <form.Subscribe selector={(state) => state.values.availableInPos}>
                    {(availableInPos) =>
                      availableInPos ? (
                        <form.Field name="visibleToClients">
                          {({ state, handleChange }) => (
                            <ToggleRow
                              id="pos-product-visible-to-clients"
                              title={t('visibleToClients')}
                              hint={t('visibleToClientsHint')}
                              checked={state.value}
                              onChange={handleChange}
                            />
                          )}
                        </form.Field>
                      ) : null
                    }
                  </form.Subscribe>
                  <form.Field name="taxRate">
                    {({ state, handleChange }) => (
                      <Dropdown
                        label={t('taxRate')}
                        options={POS_TAX_RATES.map((rate) => ({
                          value: String(rate),
                          label: t('taxRateValue', { rate }),
                        }))}
                        value={state.value}
                        onChange={(value) => handleChange(String(value))}
                        hintText={t('taxRateHint')}
                      />
                    )}
                  </form.Field>
                </FormSection>
              )
            }
          </form.Subscribe>
          <form.Subscribe selector={(state) => state.values.isSubscription}>
            {(isSubscription) => (
              <FormSection
                title={t('sectionSubscription')}
                className={isSubscription ? 'lg:col-span-2' : ''}
              >
                <Div className={isSubscription ? 'grid grid-cols-1 items-start gap-4 md:grid-cols-2' : ''}>
                  <form.Field name="isSubscription">
                    {({ state, handleChange }) => (
                      <ToggleRow
                        id="pos-product-subscription"
                        title={t('isSubscription')}
                        hint={t('isSubscriptionHint')}
                        checked={state.value}
                        onChange={handleChange}
                      />
                    )}
                  </form.Field>
                  {isSubscription ? (
                    <form.Field
                      name="subscriptionDuration"
                      validators={{
                        onSubmit: ({ value, fieldApi }) => {
                          if (!fieldApi.form.getFieldValue('isSubscription')) return undefined
                          const duration = Number(value)
                          return Number.isInteger(duration) && duration >= 1 && duration <= 3650
                            ? undefined
                            : t('invalidDuration')
                        },
                      }}
                    >
                      {({ state, handleChange }) => (
                        <Input
                          id="pos-product-subscription-duration"
                          label={t('subscriptionDuration')}
                          value={state.value}
                          type={EInputType.intNumber}
                          onChange={(e) => handleChange(e.target.value)}
                          required
                          hintText={
                            state.meta.errors?.[0]
                              ? String(state.meta.errors[0])
                              : undefined
                          }
                          error={!!state.meta.errors?.length}
                        />
                      )}
                    </form.Field>
                  ) : null}
                </Div>
              </FormSection>
            )}
          </form.Subscribe>
        </Div>

        {product && tab === 'purchase' ? (
          <PosProductPurchases
            product={product}
            onCostUpdated={(cost) => {
              form.setFieldValue('cost', String(cost))
              setBaseline((saved) => ({ ...saved, cost: String(cost) }))
            }}
          />
        ) : null}
      </Div>

      <Div className="flex flex-wrap items-center justify-end gap-3 border-t border-gray-100 p-5">
        {dirty ? <PosUnsavedChip /> : null}
        <Button
          id="pos-product-cancel"
          type={EButtonType.secondary}
          size={EButtonSize.medium}
          text={tCommon('cancel')}
          onClick={onCancel}
        />
        <Button
          id="pos-product-submit"
          type={EButtonType.primary}
          size={EButtonSize.medium}
          text={tCommon('save')}
          isLoading={isLoading}
          loadingText={tCommon('saving')}
          onClick={() => {
            void form.handleSubmit().then(() => {
              if (form.state.isValid) return
              const generalInvalid = (['name', 'price', 'cost'] as const).some(
                (field) => form.getFieldMeta(field)?.errors?.length,
              )
              setTab(generalInvalid ? 'general' : 'sale')
            })
          }}
        />
      </Div>
    </form>
  )
}
