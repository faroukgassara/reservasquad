'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from '@/i18n/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import LayoutWrapper from '@/components/Layouts/LayoutWrapper';
import OrganismTable from '@/components/Organisms/OrganismTable/OrganismTable';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import Label from '@/components/Primitives/Label/Label';
import Dropdown from '@/components/Primitives/Dropdown/Dropdown';
import Badge from '@/components/Primitives/Badge/Badge';
import ConfirmationModal from '@/components/Modals/ConfirmationModal/ConfirmationModal';
import DailyIncomeFormModal, {
    type DailyIncomeFormValues,
} from '@/components/Modals/DailyIncomeFormModal/DailyIncomeFormModal';
import IncomeLineFormModal, {
    type IncomeLineFormValues,
} from '@/components/Modals/IncomeLineFormModal/IncomeLineFormModal';
import PreviousMonthRestFormModal from '@/components/Modals/PreviousMonthRestFormModal/PreviousMonthRestFormModal';
import Tabs from '@/components/Primitives/Tabs/Tabs';
import IconButton from '@/components/Primitives/IconButton/IconButton';
import StatCard, { type IStatCard } from '@/components/Primitives/StatCard/StatCard';
import { useModal } from '@/contexts/ModalContext';
import { useToast } from '@/contexts/ToastContext';
import { useAuthorization } from '@/hooks/useAuthorization';
import { Routes } from '@/lib/routes';
import {
    createDailyIncome,
    createIncomeLine,
    deleteDailyIncome,
    deleteIncomeLine,
    fetchChargeCategories,
    fetchDailyIncomeSettings,
    fetchDailyIncomeSummary,
    fetchDailyIncomes,
    fetchIncomeLines,
    formatMoney,
    setPreviousMonthRest,
    updateDailyIncome,
    updateIncomeLine,
    type DailyIncomeRecord,
    type IncomeLineRecord,
    type IncomeLineType,
    type DailyIncomeScope,
    isIncomeLineType,
} from '@/lib/daily-income-api';
import DailyIncomeSummary from '@/components/Organisms/DailyIncomeSummary/DailyIncomeSummary';
import ChargesBreakdown from '@/components/Organisms/DailyIncomeSummary/ChargesBreakdown';
import {
    EBadgeSize,
    EBadgeType,
    EButtonSize,
    EButtonType,
    ESize,
    EToastType,
    EVariantLabel,
    IconComponentsEnum,
} from '@/Enum/Enum';
import { formatMonthLabel } from '@/components/Organisms/Reports/ReportPanels';
import ReportPeriodToolbar from '@/components/Organisms/Reports/ReportPeriodToolbar';
import { ITableAction, ITableColumn } from '@/interfaces/Organisms/IOrganismTable/IOrganismTable';
import { formatDateNumeric } from '@/lib/date-utils';

type ModalState =
    | { type: 'day-form'; entry: DailyIncomeRecord | null }
    | { type: 'day-delete'; entry: DailyIncomeRecord }
    | { type: 'line-form'; line: IncomeLineRecord | null }
    | { type: 'line-delete'; line: IncomeLineRecord }
    | { type: 'previous-month-rest' }
    | null;

type LineFilter = 'all' | IncomeLineType;

const PAGE_SIZE = 20;

function formatDate(value: string): string {
    return formatDateNumeric(value);
}

export default function DailyIncomePage() {
    const t = useTranslations('admin.dailyIncome');
    const tReports = useTranslations('reports');
    const tCommon = useTranslations('common');
    const locale = useLocale();
    const router = useRouter();
    const { isAllowed } = useAuthorization();
    const isAdmin = isAllowed({ anyRoles: ['ADMIN'] });
    const now = new Date();
    const [year, setYear] = useState(now.getFullYear());
    const [month, setMonth] = useState(now.getMonth() + 1);
    // Opens on the current month, so the lists stay short; Global (all time) is one click away.
    const [scope, setScope] = useState<DailyIncomeScope>('month');
    const isGlobal = scope === 'all';
    const [showDetails, setShowDetails] = useState(false);
    const [daySearch, setDaySearch] = useState('');
    const [lineSearch, setLineSearch] = useState('');
    const [dayPage, setDayPage] = useState(1);
    const [linePage, setLinePage] = useState(1);
    // A new period or filter starts again from the first page.
    const listKey = `${scope}-${year}-${month}`;
    const [pagedListKey, setPagedListKey] = useState(listKey);
    if (pagedListKey !== listKey) {
        setPagedListKey(listKey);
        setDayPage(1);
        setLinePage(1);
    }
    const [activeTab, setActiveTab] = useState<'days' | 'lines' | 'stats'>('days');
    const [lineFilter, setLineFilter] = useState<LineFilter>('all');
    const [categoryFilter, setCategoryFilter] = useState('');
    const [modalState, setModalState] = useState<ModalState>(null);
    const [isExporting, setIsExporting] = useState(false);
    const queryClient = useQueryClient();
    const { openToast } = useToast();
    const { openModal, closeModal, modalPortal } = useModal({
        closeCallBack: () => setModalState(null),
    });

    useEffect(() => {
        if (!isAdmin) router.replace(Routes.Calendar);
    }, [isAdmin, router]);

    const invalidateAll = useCallback(() => {
        queryClient.invalidateQueries({ queryKey: ['daily-income'] });
        queryClient.invalidateQueries({ queryKey: ['daily-income-summary'] });
        queryClient.invalidateQueries({ queryKey: ['income-lines'] });
    }, [queryClient]);

    const { data: listData, isLoading: daysLoading } = useQuery({
        queryKey: ['daily-income', scope, year, month],
        queryFn: () => fetchDailyIncomes({ year, month, scope }),
        enabled: isAdmin,
    });

    const { data: summary, isLoading: summaryLoading } = useQuery({
        queryKey: ['daily-income-summary', scope, year, month],
        queryFn: () => fetchDailyIncomeSummary({ year, month, scope }),
        enabled: isAdmin,
    });

    const { data: linesData, isLoading: linesLoading } = useQuery({
        queryKey: ['income-lines', scope, year, month],
        queryFn: () => fetchIncomeLines({ year, month, scope }),
        enabled: isAdmin,
    });

    const { data: chargeCategories = [] } = useQuery({
        queryKey: ['charge-categories'],
        queryFn: fetchChargeCategories,
        enabled: isAdmin,
    });

    const { data: settings } = useQuery({
        queryKey: ['daily-income-settings'],
        queryFn: fetchDailyIncomeSettings,
        enabled: isAdmin,
    });

    const dayCreateMutation = useMutation({
        mutationFn: createDailyIncome,
        onSuccess: () => {
            invalidateAll();
            openToast(tCommon('success'), t('dayCreated'), { type: EToastType.SUCCESS });
            setModalState(null);
        },
        onError: (error: Error) =>
            openToast(tCommon('error'), error.message, { type: EToastType.ERROR }),
    });

    const dayUpdateMutation = useMutation({
        mutationFn: ({ id, body }: { id: string; body: Parameters<typeof updateDailyIncome>[1] }) =>
            updateDailyIncome(id, body),
        onSuccess: () => {
            invalidateAll();
            openToast(tCommon('success'), t('dayUpdated'), { type: EToastType.SUCCESS });
            setModalState(null);
        },
        onError: (error: Error) =>
            openToast(tCommon('error'), error.message, { type: EToastType.ERROR }),
    });

    const dayDeleteMutation = useMutation({
        mutationFn: deleteDailyIncome,
        onSuccess: () => {
            invalidateAll();
            openToast(tCommon('success'), t('dayDeleted'), { type: EToastType.SUCCESS });
            setModalState(null);
            closeModal();
        },
        onError: (error: Error) =>
            openToast(tCommon('error'), error.message, { type: EToastType.ERROR }),
    });

    const lineCreateMutation = useMutation({
        mutationFn: createIncomeLine,
        onSuccess: () => {
            invalidateAll();
            openToast(tCommon('success'), t('lineCreated'), { type: EToastType.SUCCESS });
            setModalState(null);
        },
        onError: (error: Error) =>
            openToast(tCommon('error'), error.message, { type: EToastType.ERROR }),
    });

    const lineUpdateMutation = useMutation({
        mutationFn: ({ id, body }: { id: string; body: Parameters<typeof updateIncomeLine>[1] }) =>
            updateIncomeLine(id, body),
        onSuccess: () => {
            invalidateAll();
            openToast(tCommon('success'), t('lineUpdated'), { type: EToastType.SUCCESS });
            setModalState(null);
        },
        onError: (error: Error) =>
            openToast(tCommon('error'), error.message, { type: EToastType.ERROR }),
    });

    const lineDeleteMutation = useMutation({
        mutationFn: deleteIncomeLine,
        onSuccess: () => {
            invalidateAll();
            openToast(tCommon('success'), t('lineDeleted'), { type: EToastType.SUCCESS });
            setModalState(null);
            closeModal();
        },
        onError: (error: Error) =>
            openToast(tCommon('error'), error.message, { type: EToastType.ERROR }),
    });

    const previousMonthRestMutation = useMutation({
        mutationFn: setPreviousMonthRest,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['daily-income-summary'] });
            openToast(tCommon('success'), t('previousMonthRestSaved'), { type: EToastType.SUCCESS });
            setModalState(null);
        },
        onError: (error: Error) =>
            openToast(tCommon('error'), error.message, { type: EToastType.ERROR }),
    });

    const days = useMemo(() => {
        const raw = listData?.data ?? [];
        return [...raw].sort(
            (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
        );
    }, [listData]);

    const allLines = useMemo(() => {
        const raw = linesData?.data ?? [];
        return [...raw].sort(
            (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
        );
    }, [linesData]);

    const lines = useMemo(() => {
        let filtered = allLines;
        if (lineFilter !== 'all') {
            filtered = filtered.filter((line) => line.type === lineFilter);
        }
        if (categoryFilter) {
            filtered = filtered.filter((line) => line.categoryId === categoryFilter);
        }
        return filtered;
    }, [allLines, categoryFilter, lineFilter]);

    const linesTotalsByDate = useMemo(() => {
        const map: Record<string, { charges: number; investments: number }> = {};
        for (const line of allLines) {
            const key = line.date.slice(0, 10);
            const bucket = map[key] ?? { charges: 0, investments: 0 };
            const amount = Number(line.amount);
            if (line.type === 'CHARGE') bucket.charges += amount;
            else if (line.type === 'INVESTMENT') bucket.investments += amount;
            map[key] = bucket;
        }
        return map;
    }, [allLines]);

    // Spaces and decimal commas are ignored, so 1200 finds an amount shown as 1 200,000.
    const plain = (text: string) => text.toLowerCase().replace(/\s+/g, '').replace(/,/g, '.');
    const matches = (query: string, parts: (string | number | null | undefined)[]) =>
        plain(parts.join(' ')).includes(plain(query));
    const foundDays = daySearch.trim()
        ? days.filter((day) =>
              matches(daySearch, [
                  formatDate(day.date),
                  formatMoney(day.totalIncome),
                  day.posSession ? t('posSession', { number: day.posSession.number }) : null,
              ]),
          )
        : days;
    const foundLines = lineSearch.trim()
        ? lines.filter((line) =>
              matches(lineSearch, [
                  formatDate(line.date),
                  formatMoney(line.amount),
                  line.description,
                  line.category?.name,
              ]),
          )
        : lines;
    const pageOf = <T,>(rows: T[], page: number) => {
        const safe = Math.min(page, Math.max(1, Math.ceil(rows.length / PAGE_SIZE)));
        return { page: safe, rows: rows.slice((safe - 1) * PAGE_SIZE, safe * PAGE_SIZE) };
    };
    const shownDays = pageOf(foundDays, dayPage);
    const shownLines = pageOf(foundLines, linePage);

    const currentYear = now.getFullYear();
    const yearOptions = useMemo(
        () => [
            currentYear - 2,
            currentYear - 1,
            currentYear,
            currentYear + 1,
        ].map((y) => ({ value: String(y), label: String(y) })),
        [currentYear],
    );

    const monthOptions = useMemo(
        () =>
            Array.from({ length: 12 }, (_, i) => {
                const m = i + 1;
                const label = new Date(2000, i, 1).toLocaleDateString(
                    locale === 'ar' ? 'ar-TN' : locale === 'en' ? 'en-US' : 'fr-FR',
                    { month: 'long' },
                );
                return {
                    value: String(m),
                    label: label.charAt(0).toUpperCase() + label.slice(1),
                };
            }),
        [locale],
    );

    const currentPeriodLabel = isGlobal
        ? tReports('global')
        : formatMonthLabel(year, month, locale);

    const lineFilterOptions = useMemo(
        () => [
            { value: 'all', label: t('allTypes') },
            { value: 'CHARGE', label: t('charge') },
            { value: 'INVESTMENT', label: t('investment') },
            { value: 'ECOFACTURE', label: t('ecofacture') },
            { value: 'FAROUK', label: t('farouk') },
            { value: 'MAJDI', label: t('majdi') },
        ],
        [t],
    );

    const categoryFilterOptions = useMemo(
        () => [
            { value: '', label: t('allCategories') },
            ...chargeCategories.map((category) => ({
                value: category.id,
                label: category.name,
            })),
        ],
        [chargeCategories, t],
    );

    const showCategoryFilter = lineFilter === 'all' || lineFilter === 'CHARGE';

    const handleDaySubmit = useCallback(
        async (values: DailyIncomeFormValues) => {
            const payload = {
                date: values.date,
                totalIncome: Number(values.totalIncome),
            };
            if (modalState?.type === 'day-form' && modalState.entry) {
                await dayUpdateMutation.mutateAsync({ id: modalState.entry.id, body: payload });
                return;
            }
            await dayCreateMutation.mutateAsync(payload);
        },
        [dayCreateMutation, dayUpdateMutation, modalState],
    );

    const handleLineSubmit = useCallback(
        async (values: IncomeLineFormValues) => {
            const description = values.description.trim() || null;
            const payload = {
                date: values.date,
                type: values.type,
                description,
                categoryId: values.type === 'CHARGE' ? values.categoryId || null : null,
                amount: Number(values.amount),
            };
            if (modalState?.type === 'line-form' && modalState.line) {
                await lineUpdateMutation.mutateAsync({ id: modalState.line.id, body: payload });
                return;
            }
            await lineCreateMutation.mutateAsync(payload);
        },
        [lineCreateMutation, lineUpdateMutation, modalState],
    );

    const dayColumns = useMemo(
        (): ITableColumn<DailyIncomeRecord>[] => [
            {
                headerElement: {
                    value: 'date',
                    label: t('date'),
                    mobile: 'primary',
                    render: (_: unknown, row: DailyIncomeRecord) => (
                        <OrganismTable.Cell
                            mainText={formatDate(row.date)}
                            supportingText={
                                row.posSession ? t('posSession', { number: row.posSession.number }) : undefined
                            }
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'totalIncome',
                    label: t('totalIncome'),
                    mobile: 'primary',
                    numeric: true,
                    render: (_: unknown, row: DailyIncomeRecord) => (
                        <OrganismTable.Cell mainText={formatMoney(row.totalIncome)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'chargesInvestment',
                    label: t('chargesInvestment'),
                    mobile: 'secondary',
                    numeric: true,
                    render: (_: unknown, row: DailyIncomeRecord) => (
                        <OrganismTable.Cell
                            mainText={formatMoney(row.chargesInvestment ?? 0)}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'savings',
                    label: t('savings'),
                    mobile: 'secondary',
                    numeric: true,
                    render: (_: unknown, row: DailyIncomeRecord) => (
                        <OrganismTable.Cell mainText={formatMoney(row.savings)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'benefits',
                    label: t('benefits'),
                    mobile: 'secondary',
                    numeric: true,
                    render: (_: unknown, row: DailyIncomeRecord) => (
                        <OrganismTable.Cell mainText={formatMoney(row.benefits ?? 0)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'savingsForCharges',
                    label: t('savingsForCharges'),
                    mobile: 'secondary',
                    numeric: true,
                    render: (_: unknown, row: DailyIncomeRecord) => (
                        <OrganismTable.Cell
                            mainText={formatMoney(row.savingsForCharges ?? 0)}
                        />
                    ),
                },
            },
        ],
        [t],
    );

    const lineColumns = useMemo((): ITableColumn<IncomeLineRecord>[] => {
        const lineTypeLabels: Record<IncomeLineType, string> = {
            CHARGE: t('charge'),
            INVESTMENT: t('investment'),
            ECOFACTURE: t('ecofacture'),
            FAROUK: t('farouk'),
            MAJDI: t('majdi'),
        };
        const lineTypeBadges: Record<IncomeLineType, EBadgeType> = {
            CHARGE: EBadgeType.warning,
            INVESTMENT: EBadgeType.success,
            ECOFACTURE: EBadgeType.primary,
            FAROUK: EBadgeType.revprimary,
            MAJDI: EBadgeType.revsuccess,
        };
        return [
            {
                headerElement: {
                    value: 'date',
                    label: t('date'),
                    mobile: 'primary',
                    render: (_: unknown, row: IncomeLineRecord) => (
                        <OrganismTable.Cell mainText={formatDate(row.date)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'type',
                    label: t('type'),
                    mobile: 'primary',
                    render: (_: unknown, row: IncomeLineRecord) => (
                        <Badge
                            id={`line-type-${row.id}`}
                            text={lineTypeLabels[row.type]}
                            type={lineTypeBadges[row.type]}
                            size={EBadgeSize.small}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'category',
                    label: t('category'),
                    mobile: 'secondary',
                    render: (_: unknown, row: IncomeLineRecord) =>
                        row.type === 'CHARGE' && row.category?.name ? (
                            <Badge
                                id={`line-category-${row.id}`}
                                text={row.category.name}
                                type={EBadgeType.revprimary}
                                size={EBadgeSize.small}
                            />
                        ) : (
                            <OrganismTable.Cell mainText="—" />
                        ),
                },
            },
            {
                headerElement: {
                    value: 'description',
                    label: t('description'),
                    mobile: 'secondary',
                    render: (_: unknown, row: IncomeLineRecord) => (
                        <OrganismTable.Cell mainText={row.description?.trim() || '—'} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'amount',
                    label: t('amount'),
                    mobile: 'secondary',
                    numeric: true,
                    render: (_: unknown, row: IncomeLineRecord) => (
                        <OrganismTable.Cell mainText={formatMoney(row.amount)} />
                    ),
                },
            },
        ];
    }, [t]);

    const dayActions = useMemo(
        (): ITableAction<DailyIncomeRecord>[] => [
            {
                label: tCommon('edit'),
                iconName: IconComponentsEnum.edit,
                onClick: (row) => {
                    setModalState({ type: 'day-form', entry: row });
                    openModal();
                },
            },
            {
                label: tCommon('delete'),
                iconName: IconComponentsEnum.trash,
                onClick: (row) => {
                    setModalState({ type: 'day-delete', entry: row });
                    openModal();
                },
            },
        ],
        [openModal, setModalState, tCommon],
    );

    const lineActions = useMemo(
        (): ITableAction<IncomeLineRecord>[] => [
            {
                label: tCommon('edit'),
                iconName: IconComponentsEnum.edit,
                onClick: (row) => {
                    setModalState({ type: 'line-form', line: row });
                    openModal();
                },
            },
            {
                label: tCommon('delete'),
                iconName: IconComponentsEnum.trash,
                onClick: (row) => {
                    setModalState({ type: 'line-delete', line: row });
                    openModal();
                },
            },
        ],
        [openModal, setModalState, tCommon],
    );

    const handleExportPdf = useCallback(async () => {
        setIsExporting(true);
        try {
            const { exportDailyIncomePdf } = await import('@/lib/export-daily-income-pdf');
            exportDailyIncomePdf({
                fileStamp: isGlobal ? 'all' : `${year}-${String(month).padStart(2, '0')}`,
                days,
                lines: allLines,
                summary,
                labels: {
                    title: t('exportTitle'),
                    period: currentPeriodLabel,
                    totalIncome: t('totalIncome'),
                    totalCharges: t('totalCharges'),
                    totalInvestments: t('totalInvestments'),
                    totalSavings: t('totalSavings'),
                    totalBenefits: t('totalBenefits'),
                    totalSavingsForCharges: t('totalSavingsForCharges'),
                    netBalance: t('netBalance'),
                    daysTitle: t('daysTitle'),
                    linesTitle: t('linesTitle'),
                    date: t('date'),
                    chargesInvestment: t('chargesInvestment'),
                    savings: t('savings'),
                    benefits: t('benefits'),
                    savingsForCharges: t('savingsForCharges'),
                    type: t('type'),
                    label: t('lineDetail'),
                    category: t('category'),
                    description: t('description'),
                    amount: t('amount'),
                    charge: t('charge'),
                    investment: t('investment'),
                    ecofacture: t('ecofacture'),
                    farouk: t('farouk'),
                    majdi: t('majdi'),
                    empty: tCommon('empty'),
                },
            });
            openToast(tCommon('success'), t('exportSuccess'), { type: EToastType.SUCCESS });
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : t('exportError');
            openToast(tCommon('error'), message, { type: EToastType.ERROR });
        } finally {
            setIsExporting(false);
        }
    }, [allLines, days, isGlobal, month, openToast, summary, t, tCommon, year]);

    const renderModalContent = () => {
        if (modalState?.type === 'day-delete') {
            return (
                <ConfirmationModal
                    title={tCommon('delete')}
                    description={t('deleteDayConfirm')}
                    submitBtnText={tCommon('delete')}
                    cancelBtnText={tCommon('cancel')}
                    onSubmit={() => dayDeleteMutation.mutate(modalState.entry.id)}
                    isLoading={dayDeleteMutation.isPending}
                    danger
                    itemName={`${formatDate(modalState.entry.date)} · ${formatMoney(modalState.entry.totalIncome)}`}
                />
            );
        }
        if (modalState?.type === 'line-delete') {
            return (
                <ConfirmationModal
                    title={tCommon('delete')}
                    description={t('deleteLineConfirm')}
                    submitBtnText={tCommon('delete')}
                    cancelBtnText={tCommon('cancel')}
                    onSubmit={() => lineDeleteMutation.mutate(modalState.line.id)}
                    isLoading={lineDeleteMutation.isPending}
                    danger
                    itemName={[modalState.line.description || modalState.line.category?.name, formatMoney(modalState.line.amount)].filter(Boolean).join(' · ')}
                />
            );
        }
        if (modalState?.type === 'day-form') {
            return (
                <DailyIncomeFormModal
                    mode={modalState.entry ? 'edit' : 'create'}
                    entry={modalState.entry}
                    linesTotalsByDate={linesTotalsByDate}
                    onSubmit={handleDaySubmit}
                    isLoading={dayCreateMutation.isPending || dayUpdateMutation.isPending}
                    settings={settings}
                />
            );
        }
        if (modalState?.type === 'previous-month-rest') {
            return (
                <PreviousMonthRestFormModal
                    periodLabel={t('exportPeriod', {
                        month: t(`months.${month}` as 'months.1'),
                        year,
                    })}
                    amount={summary?.previousMonthRest ?? 0}
                    onSubmit={async (amount) => {
                        await previousMonthRestMutation.mutateAsync({ year, month, amount });
                    }}
                    isLoading={previousMonthRestMutation.isPending}
                />
            );
        }
        if (modalState?.type === 'line-form') {
            return (
                <IncomeLineFormModal
                    mode={modalState.line ? 'edit' : 'create'}
                    line={modalState.line}
                    onSubmit={handleLineSubmit}
                    isLoading={lineCreateMutation.isPending || lineUpdateMutation.isPending}
                />
            );
        }
        return null;
    };

    if (!isAdmin) return null;

    type SummaryCard = Omit<IStatCard, 'isLoading' | 'className'> & { key: string };
    // A summary that failed to load shows a dash, never a made-up zero.
    const money = (value: number | undefined) => (summary ? formatMoney(value ?? 0) : '—');
    // Income tab: what came in and where it was set aside.
    const incomeCards: SummaryCard[] = [
        ...(isGlobal
            ? []
            : [
                  {
                      key: 'previousMonthRest',
                      icon: IconComponentsEnum.calendar,
                      iconBg: 'bg-gray-100',
                      iconColor: 'text-gray-600',
                      label: t('previousMonthRest'),
                      value: money(summary?.previousMonthRest),
                      action: (
                          <IconButton
                              icon={IconComponentsEnum.edit}
                              label={tCommon('edit')}
                              size={ESize.sm}
                              color="text-gray-500"
                              className="-m-2"
                              onClick={() => {
                                  setModalState({ type: 'previous-month-rest' });
                                  openModal();
                              }}
                          />
                      ),
                  } satisfies SummaryCard,
              ]),
        {
            key: 'income',
            icon: IconComponentsEnum.layers,
            iconBg: 'bg-success-50',
            iconColor: 'text-success-700',
            label: t('totalIncome'),
            value: money(summary?.totalIncome),
        },
        {
            key: 'savings',
            icon: IconComponentsEnum.checkCircle,
            iconBg: 'bg-success-50',
            iconColor: 'text-success-700',
            label: t('totalSavings'),
            value: money(summary?.totalSavings),
        },
        {
            key: 'benefits',
            icon: IconComponentsEnum.gift,
            iconBg: 'bg-accent-50',
            iconColor: 'text-accent-600',
            label: t('totalBenefits'),
            value: money(summary?.totalBenefits),
        },
        {
            key: 'savingsForCharges',
            icon: IconComponentsEnum.archive,
            iconBg: 'bg-gray-100',
            iconColor: 'text-gray-600',
            label: t('totalSavingsForCharges'),
            value: money(summary?.totalSavingsForCharges),
        },
        {
            key: 'net',
            icon: IconComponentsEnum.home,
            iconBg: 'bg-primary-50',
            iconColor: 'text-primary-600',
            label: t('netBalance'),
            value: money(summary?.netBalance),
        },
    ];
    // Charges tab: what went out.
    const lineCards: SummaryCard[] = [
        {
            key: 'charges',
            icon: IconComponentsEnum.alert,
            iconBg: 'bg-warning-50',
            iconColor: 'text-warning-700',
            label: t('totalCharges'),
            value: money(summary?.totalCharges),
        },
        {
            key: 'investments',
            icon: IconComponentsEnum.star,
            iconBg: 'bg-primary-50',
            iconColor: 'text-primary-600',
            label: t('totalInvestments'),
            value: money(summary?.totalInvestments),
        },
        {
            key: 'farouk',
            icon: IconComponentsEnum.user,
            iconBg: 'bg-primary-50',
            iconColor: 'text-primary-600',
            label: t('farouk'),
            value: money(summary?.totalFarouk),
        },
        {
            key: 'majdi',
            icon: IconComponentsEnum.user,
            iconBg: 'bg-success-50',
            iconColor: 'text-success-700',
            label: t('majdi'),
            value: money(summary?.totalMajdi),
        },
        {
            // Spent from the écofacture reserve (the income tab shows what is left of it).
            key: 'ecofactureSpent',
            icon: IconComponentsEnum.archive,
            iconBg: 'bg-danger-50',
            iconColor: 'text-danger-600',
            label: t('ecofactureSpent'),
            value: money(summary?.totalEcofactureExpenses),
        },
    ];
    const allCards = [...incomeCards, ...lineCards];
    const keyCards = ['income', 'charges', 'net'].flatMap((key) => allCards.filter((card) => card.key === key));
    const isDetail = (card: SummaryCard) => !keyCards.includes(card);
    const renderSummaryCards = (cards: SummaryCard[]) => (
        // At most three per row, so every amount shows in full.
        <Div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map(({ key, ...card }) => (
                <StatCard
                    key={key}
                    {...card}
                    isLoading={summaryLoading}
                    action={summaryLoading ? undefined : card.action}
                />
            ))}
        </Div>
    );

    return (
        <>
            {modalPortal(renderModalContent())}
            <LayoutWrapper
                title={t('title')}
                subTitle={t('subtitle')}
                mainSection={
                    <Div className="min-h-full space-y-6">
                        {/* Top Toolbar: Segmented Toggle (Monthly / Global) + Year/Month dropdowns with labels + Export PDF */}
                        <ReportPeriodToolbar
                            scope={scope}
                            year={year}
                            month={month}
                            yearOptions={yearOptions}
                            monthOptions={monthOptions}
                            onScopeChange={setScope}
                            onYearChange={(y) => setYear(y)}
                            onMonthChange={(m) => setMonth(m)}
                            scopeIdPrefix="daily-income"
                            rightActions={
                                <Button
                                    id="daily-income-export-pdf"
                                    text={tReports('exportPdf')}
                                    size={EButtonSize.small}
                                    type={EButtonType.secondary}
                                    onClick={handleExportPdf}
                                    isLoading={isExporting}
                                    disabled={summaryLoading || daysLoading || linesLoading}
                                />
                            }
                        />

                        <Div className="space-y-4">
                            <Div className="flex items-center justify-between border-b border-gray-100 pb-3">
                                <Tabs
                                    variant="pills"
                                    options={[
                                        {
                                            value: 'days',
                                            label: t('daysTitle'),
                                        },
                                        {
                                            value: 'lines',
                                            label: t('linesTitle'),
                                        },
                                        {
                                            value: 'stats',
                                            label: t('statsTab'),
                                        },
                                    ]}
                                    value={activeTab}
                                    onChange={(val) => setActiveTab(val as 'days' | 'lines' | 'stats')}
                                    className="w-full sm:w-auto"
                                />
                            </Div>

                            {activeTab === 'stats' ? (
                                <Div className="flex flex-col gap-4">
                                    <DailyIncomeSummary
                                        summary={summary}
                                        isLoading={summaryLoading}
                                        showPreviousMonthRest={!isGlobal}
                                        onEditPreviousMonthRest={() => {
                                            setModalState({ type: 'previous-month-rest' });
                                            openModal();
                                        }}
                                    />
                                    <ChargesBreakdown
                                        lines={allLines}
                                        isLoading={linesLoading}
                                        isGlobal={isGlobal}
                                        year={year}
                                        month={month}
                                    />
                                </Div>
                            ) : null}

                            {activeTab !== 'stats' ? (
                                <Div className="space-y-8">
                                    {/* Details: the other income figures, a hairline, then the other spending figures. */}
                                    <Div className="space-y-4">
                                        {renderSummaryCards(keyCards)}
                                        <button
                                            type="button"
                                            aria-expanded={showDetails}
                                            onClick={() => setShowDetails((open) => !open)}
                                            className="flex min-h-11 cursor-pointer items-center gap-1 text-sm font-semibold text-primary-700 hover:underline"
                                        >
                                            {showDetails ? t('hideDetails') : t('showDetails')}
                                        </button>
                                        {showDetails ? (
                                            <>
                                                {renderSummaryCards(incomeCards.filter(isDetail))}
                                                <Div aria-hidden className="border-t border-gray-200" />
                                                {renderSummaryCards(lineCards.filter(isDetail))}
                                            </>
                                        ) : null}
                                    </Div>
                                    {activeTab === 'days' ? (
                                        <Div className="space-y-3">
                                            <Div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                                <Label
                                                    variant={EVariantLabel.body}
                                                    color="text-primary-700"
                                                    className="font-semibold"
                                                >
                                                    {`${t('daysTitle')} (${days.length})`}
                                                </Label>
                                                <Button
                                                    id="daily-income-add-day"
                                                    type={EButtonType.primary}
                                                    size={EButtonSize.medium}
                                                    iconPosition="left"
                                                    icon={{
                                                        name: IconComponentsEnum.plus,
                                                        size: ESize.sm,
                                                        color: 'text-white',
                                                    }}
                                                    text={t('createDay')}
                                                    onClick={() => {
                                                        setModalState({ type: 'day-form', entry: null });
                                                        openModal();
                                                    }}
                                                />
                                            </Div>
                                            <OrganismTable<DailyIncomeRecord>
                                                columns={dayColumns}
                                                rows={shownDays.rows}
                                                pageSize={PAGE_SIZE}
                                                searchValue={daySearch}
                                                onSearchChange={(value) => {
                                                    setDaySearch(value);
                                                    setDayPage(1);
                                                }}
                                                actions={dayActions}
                                                isLoading={daysLoading}
                                                emptyMessage={tCommon('empty')}
                                                page={shownDays.page}
                                                totalRows={foundDays.length}
                                                onPageChange={setDayPage}
                                            />
                                        </Div>
                                    ) : null}

                                    {activeTab === 'lines' ? (
                                        <Div className="space-y-3">
                                            <Div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                                                <Label
                                                    variant={EVariantLabel.body}
                                                    color="text-primary-700"
                                                    className="font-semibold"
                                                >
                                                    {`${t('linesTitle')} (${lines.length})`}
                                                </Label>
                                                <Div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-end">
                                                    <Div className="w-full sm:w-48">
                                                        <Dropdown
                                                            label={t('type')}
                                                            options={lineFilterOptions}
                                                            value={lineFilter}
                                                            onChange={(value) => {
                                                                if (value === 'all' || isIncomeLineType(value)) {
                                                                    setLineFilter(value);
                                                                    setLinePage(1);
                                                                    if (value !== 'all' && value !== 'CHARGE') {
                                                                        setCategoryFilter('');
                                                                    }
                                                                }
                                                            }}
                                                        />
                                                    </Div>
                                                    {showCategoryFilter ? (
                                                        <Div className="w-full sm:w-52">
                                                            <Dropdown
                                                                label={t('category')}
                                                                options={categoryFilterOptions}
                                                                value={categoryFilter}
                                                                onChange={(value) => {
                                                                    setCategoryFilter(String(value));
                                                                    setLinePage(1);
                                                                }}
                                                                searchable
                                                            />
                                                        </Div>
                                                    ) : null}
                                                    <Button
                                                        id="daily-income-add-line"
                                                        type={EButtonType.primary}
                                                        size={EButtonSize.medium}
                                                        iconPosition="left"
                                                        icon={{
                                                            name: IconComponentsEnum.plus,
                                                            size: ESize.sm,
                                                            color: 'text-white',
                                                        }}
                                                        text={t('createLine')}
                                                        onClick={() => {
                                                            setModalState({ type: 'line-form', line: null });
                                                            openModal();
                                                        }}
                                                    />
                                                </Div>
                                            </Div>
                                            <OrganismTable<IncomeLineRecord>
                                                columns={lineColumns}
                                                rows={shownLines.rows}
                                                pageSize={PAGE_SIZE}
                                                searchValue={lineSearch}
                                                onSearchChange={(value) => {
                                                    setLineSearch(value);
                                                    setLinePage(1);
                                                }}
                                                actions={lineActions}
                                                isLoading={linesLoading}
                                                emptyMessage={tCommon('empty')}
                                                page={shownLines.page}
                                                totalRows={foundLines.length}
                                                onPageChange={setLinePage}
                                            />
                                        </Div>
                                    ) : null}
                                </Div>
                            ) : null}
                        </Div>
                    </Div>
                }
            />
        </>
    );
}
