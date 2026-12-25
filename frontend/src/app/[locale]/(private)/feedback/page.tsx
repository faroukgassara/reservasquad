'use client';

import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from '@/i18n/navigation';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import LayoutWrapper from '@/components/Layouts/LayoutWrapper';
import GoogleReviewStats from '@/components/Organisms/Feedback/GoogleReviewStats';
import FeedbackStatusPill from '@/components/Organisms/Feedback/FeedbackStatusPill';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import Dropdown from '@/components/Primitives/Dropdown/Dropdown';
import Input from '@/components/Primitives/Input/Input';
import RefreshOverlay from '@/components/Primitives/RefreshOverlay/RefreshOverlay';
import Label from '@/components/Primitives/Label/Label';
import Skeleton from '@/components/Primitives/Skeleton/Skeleton';
import Tabs from '@/components/Primitives/Tabs/Tabs';
import { useToast } from '@/contexts/ToastContext';
import { EButtonType, EToastType, EVariantLabel } from '@/Enum/Enum';
import { useAuthorization } from '@/hooks/useAuthorization';
import { useExistingPage } from '@/hooks/useExistingPage';
import {
    FEEDBACK_CATEGORIES,
    FEEDBACK_MESSAGE_MAX,
    fetchAdminFeedback,
    updateAdminFeedback,
    type AdminFeedback,
    type FeedbackCategory,
    type FeedbackStatus,
} from '@/lib/feedback-api';
import { Routes } from '@/lib/routes';
import { formatDateTimeNumeric } from '@/lib/format';

const PER_PAGE = 20;
type StatusTab = FeedbackStatus | 'ALL';

function FeedbackCard({ item }: Readonly<{ item: AdminFeedback }>) {
    const t = useTranslations('feedback');
    const tCommon = useTranslations('common');
    const { openToast } = useToast();
    const queryClient = useQueryClient();
    const [replyOpen, setReplyOpen] = useState(false);
    const [reply, setReply] = useState(item.staffReply ?? '');

    const mutation = useMutation({
        mutationFn: (body: { status?: FeedbackStatus; staffReply?: string }) => updateAdminFeedback(item.id, body),
        onSuccess: (_, body) => {
            if (body.staffReply !== undefined) setReplyOpen(false);
            // Awaited: the buttons stay locked until the card shows its new status.
            return queryClient.invalidateQueries({ queryKey: ['admin-feedback'] });
        },
        onError: () => openToast(tCommon('error'), t('admin.updateFailed'), { type: EToastType.ERROR }),
    });

    const created = formatDateTimeNumeric(item.createdAt);
    // Confidential reports show the name too, marked so the admin knows to keep it private.
    const who = `${item.sender?.name ?? '—'}${item.anonymous ? ` (${t('admin.anonymous')})` : ''}`;

    return (
        <Div className="rounded-2xl border border-gray-200 bg-white p-4 tablet:p-5">
            <Div className="flex flex-wrap items-start justify-between gap-2">
                <Div className="min-w-0">
                    <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="block font-semibold">
                        {item.location
                            ? `${t(`category.${item.category}`)} · ${t(`location.${item.location}`)}`
                            : t(`category.${item.category}`)}
                    </Label>
                    <Label variant={EVariantLabel.caption} color="text-gray-500" className="block">
                        {`${created} · ${who}`}
                        {item.sender?.email ? ` · ${item.sender.email}` : ''}
                    </Label>
                </Div>
                <FeedbackStatusPill status={item.status} />
            </Div>

            {item.message ? (
                <Label
                    variant={EVariantLabel.bodySmall}
                    color="text-gray-800"
                    className="mt-3 block whitespace-pre-line break-words"
                >
                    {item.message}
                </Label>
            ) : null}

            {item.staffReply && !replyOpen ? (
                <Div className="mt-3 rounded-xl bg-primary-25 px-3 py-2">
                    <Label variant={EVariantLabel.caption} color="text-primary-700" className="block font-semibold">
                        {item.handledBy ? t('admin.replyBy', { name: item.handledBy }) : t('admin.reply')}
                    </Label>
                    <Label variant={EVariantLabel.bodySmall} color="text-gray-800" className="block whitespace-pre-line break-words">
                        {item.staffReply}
                    </Label>
                </Div>
            ) : null}

            {replyOpen ? (
                <Div className="mt-3 space-y-2">
                    <Input
                        id={`feedback-reply-${item.id}`}
                        label={t('admin.replyLabel')}
                        placeholder={t('admin.replyPlaceholder')}
                        isTextArea
                        rows={3}
                        value={reply}
                        onChange={(e) => setReply(e.target.value.slice(0, FEEDBACK_MESSAGE_MAX))}
                    />
                    <Div className="flex flex-wrap gap-2">
                        <Button
                            id={`feedback-reply-save-${item.id}`}
                            type={EButtonType.primary}
                            text={t('admin.replySave')}
                            isLoading={mutation.isPending}
                            loadingText={tCommon('saving')}
                            onClick={() => mutation.mutate({ staffReply: reply })}
                        />
                        <Button
                            id={`feedback-reply-cancel-${item.id}`}
                            type={EButtonType.tertiary}
                            text={tCommon('cancel')}
                            disabled={mutation.isPending}
                            onClick={() => {
                                setReply(item.staffReply ?? '');
                                setReplyOpen(false);
                            }}
                        />
                    </Div>
                </Div>
            ) : (
                <Div className="mt-4 flex flex-wrap gap-2">
                    {item.status === 'NEW' ? (
                        <Button
                            id={`feedback-take-${item.id}`}
                            type={EButtonType.secondary}
                            text={t('admin.take')}
                            disabled={mutation.isPending}
                            isLoading={mutation.isPending && mutation.variables.status === 'IN_PROGRESS'}
                            onClick={() => mutation.mutate({ status: 'IN_PROGRESS' })}
                        />
                    ) : null}
                    {item.status !== 'RESOLVED' ? (
                        <Button
                            id={`feedback-resolve-${item.id}`}
                            type={EButtonType.primary}
                            text={t('admin.resolve')}
                            disabled={mutation.isPending}
                            isLoading={mutation.isPending && mutation.variables.status === 'RESOLVED'}
                            onClick={() => mutation.mutate({ status: 'RESOLVED' })}
                        />
                    ) : (
                        <Button
                            id={`feedback-reopen-${item.id}`}
                            type={EButtonType.secondary}
                            text={t('admin.reopen')}
                            disabled={mutation.isPending}
                            isLoading={mutation.isPending && mutation.variables.status === 'IN_PROGRESS'}
                            onClick={() => mutation.mutate({ status: 'IN_PROGRESS' })}
                        />
                    )}
                    <Button
                        id={`feedback-reply-${item.id}-open`}
                        type={EButtonType.tertiary}
                        text={item.staffReply ? t('admin.replyEdit') : t('admin.replyAdd')}
                        disabled={mutation.isPending}
                        onClick={() => setReplyOpen(true)}
                    />
                </Div>
            )}
        </Div>
    );
}

export default function FeedbackAdminPage() {
    const t = useTranslations('feedback');
    const router = useRouter();
    const { isAllowed } = useAuthorization();
    const isAdmin = isAllowed({ anyRoles: ['ADMIN'] });

    const [statusTab, setStatusTab] = useState<StatusTab>('NEW');
    const [category, setCategory] = useState<FeedbackCategory | ''>('');
    const [page, setPage] = useState(1);

    useEffect(() => {
        if (!isAdmin) router.replace(Routes.Launcher);
    }, [isAdmin, router]);

    const { data, isLoading, isPlaceholderData, isError, refetch } = useQuery({
        queryKey: ['admin-feedback', statusTab, category, page],
        placeholderData: keepPreviousData,
        queryFn: () =>
            fetchAdminFeedback({
                status: statusTab === 'ALL' ? undefined : statusTab,
                category: category || undefined,
                page,
                perPage: PER_PAGE,
            }),
        enabled: isAdmin,
        refetchInterval: 60_000,
    });
    useExistingPage(page, data?.meta.total ?? 0, PER_PAGE, setPage);

    const counts = data?.meta.counts;
    const tabOptions = useMemo(
        () => [
            { value: 'NEW', label: counts ? `${t('status.NEW')} (${counts.NEW})` : t('status.NEW') },
            {
                value: 'IN_PROGRESS',
                label: counts ? `${t('status.IN_PROGRESS')} (${counts.IN_PROGRESS})` : t('status.IN_PROGRESS'),
            },
            { value: 'RESOLVED', label: counts ? `${t('status.RESOLVED')} (${counts.RESOLVED})` : t('status.RESOLVED') },
            { value: 'ALL', label: t('admin.all') },
        ],
        [counts, t],
    );

    const categoryOptions = useMemo(
        () => [
            { value: '', label: t('admin.allCategories') },
            ...FEEDBACK_CATEGORIES.map((value) => ({ value, label: t(`category.${value}`) })),
        ],
        [t],
    );

    if (!isAdmin) return null;

    const items = data?.data ?? [];
    const total = data?.meta.total ?? 0;
    const pageCount = Math.max(1, Math.ceil(total / PER_PAGE));

    return (
        <LayoutWrapper
            title={t('admin.title')}
            subTitle={t('admin.subtitle')}
            mainSection={
                <Div className="min-h-full space-y-4">
                    <GoogleReviewStats />
                    <Div className="flex flex-col gap-3 border-b border-gray-100 pb-3 sm:flex-row sm:items-end sm:justify-between">
                        <Tabs
                            variant="pills"
                            options={tabOptions}
                            value={statusTab}
                            onChange={(value) => {
                                setStatusTab(value as StatusTab);
                                setPage(1);
                            }}
                            className="w-full sm:w-auto"
                        />
                        <Div className="w-full sm:w-56">
                            <Dropdown
                                label={t('admin.categoryFilter')}
                                options={categoryOptions}
                                value={category}
                                onChange={(value) => {
                                    setCategory(String(value) as FeedbackCategory | '');
                                    setPage(1);
                                }}
                            />
                        </Div>
                    </Div>

                    {isLoading ? (
                        <Div className="space-y-3">
                            <Skeleton className="h-28 w-full rounded-2xl" />
                            <Skeleton className="h-28 w-full rounded-2xl" />
                        </Div>
                    ) : isError && !data ? (
                        <ErrorState onRetry={() => void refetch()} />
                    ) : items.length === 0 ? (
                        <Div className="rounded-2xl border border-dashed border-gray-200 bg-white p-8 text-center">
                            <Label variant={EVariantLabel.bodySmall} color="text-gray-500">
                                {t('admin.empty')}
                            </Label>
                        </Div>
                    ) : (
                        <Div className="relative space-y-3">
                            {isPlaceholderData ? <RefreshOverlay /> : null}
                            {items.map((item) => (
                                <FeedbackCard key={`${item.id}-${item.updatedAt}`} item={item} />
                            ))}
                        </Div>
                    )}

                    {pageCount > 1 ? (
                        <Div className="flex items-center justify-between gap-3">
                            <Button
                                id="feedback-page-prev"
                                type={EButtonType.secondary}
                                text={t('admin.previous')}
                                disabled={page <= 1}
                                onClick={() => setPage((value) => Math.max(1, value - 1))}
                            />
                            <Label variant={EVariantLabel.caption} color="text-gray-500">
                                {t('admin.pageOf', { page, total: pageCount })}
                            </Label>
                            <Button
                                id="feedback-page-next"
                                type={EButtonType.secondary}
                                text={t('admin.next')}
                                disabled={page >= pageCount}
                                onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
                            />
                        </Div>
                    ) : null}
                </Div>
            }
        />
    );
}
