'use client';

import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from '@/i18n/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import LayoutWrapper from '@/components/Layouts/LayoutWrapper';
import SettingsFrame from '@/components/Organisms/Settings/SettingsFrame';
import ConfirmationModal from '@/components/Modals/ConfirmationModal/ConfirmationModal';
import NewsletterBodyEditor from '@/components/Newsletter/NewsletterBodyEditor';
import AnnouncementAudiencePicker from '@/components/Organisms/Announcements/AnnouncementAudiencePicker';
import MessageCard from '@/components/Organisms/Messages/MessageCard';
import Button from '@/components/Primitives/Button/Button';
import DateTimeField from '@/components/Primitives/DatePicker/DateTimeField';
import Div from '@/components/Primitives/Div/Div';
import Input from '@/components/Primitives/Input/Input';
import Label from '@/components/Primitives/Label/Label';
import Skeleton from '@/components/Primitives/Skeleton/Skeleton';
import Tabs from '@/components/Primitives/Tabs/Tabs';
import { useModal } from '@/contexts/ModalContext';
import { useToast } from '@/contexts/ToastContext';
import { EButtonType, EToastType, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { useAuthorization } from '@/hooks/useAuthorization';
import { formatDateTimeNumeric, toIsoDateKey } from '@/lib/date-utils';
import {
    createInAppMessage,
    fetchInAppMessages,
    fetchMessageAudience,
    IN_APP_DEFAULT_DAYS,
    IN_APP_MAX_DAYS,
    IN_APP_TITLE_MAX,
    withdrawInAppMessage,
    type InAppMessage,
    type MessageAudience,
    type MessageClient,
    type MessageTab,
} from '@/lib/in-app-message-api';
import { Routes } from '@/lib/routes';

const PER_PAGE = 20;
const LIST_QUERY_KEY = 'in-app-messages';
const AUDIENCE_QUERY_KEY = 'in-app-message-audience';
const MIN_START_AHEAD_MS = 5 * 60_000;
const MIN_DURATION_MS = 60 * 60_000;
const DAY_MS = 24 * 3_600_000;

type Start = 'NOW' | 'LATER';
type ModalState = { type: 'publish' } | { type: 'withdraw'; item: InAppMessage } | null;

/** Date → the date picker's "YYYY-MM-DDTHH:mm" (admin's clock, Tunis time in Tunisia). */
function toWallClock(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${toIsoDateKey(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function wallClockLabel(value: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})$/.exec(value);
    return match ? `${match[3]}/${match[2]}/${match[1]} ${match[4]}` : value;
}

function tomorrowAt8(): string {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    date.setHours(8, 0, 0, 0);
    return toWallClock(date);
}

/** Default end: start + 14 days, on the hour. */
function defaultEnd(start: string | null): string {
    const base = start ? new Date(start) : new Date();
    base.setDate(base.getDate() + IN_APP_DEFAULT_DAYS);
    base.setMinutes(0, 0, 0);
    return toWallClock(base);
}

/** Rough check with the admin's clock; the server has the final say. */
function windowIsValid(start: string | null, end: string): boolean {
    const now = Date.now();
    const startMs = start ? new Date(start).getTime() : now;
    const endMs = new Date(end).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs)) return false;
    if (start && startMs - now < MIN_START_AHEAD_MS) return false;
    return endMs - startMs >= MIN_DURATION_MS && endMs - startMs <= IN_APP_MAX_DAYS * DAY_MS;
}

/** The editor may leave "<p><br></p>" behind: treat text-less, image-less content as empty. */
function hasContent(html: string): boolean {
    return /<img\b/i.test(html) || html.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim().length > 0;
}

function MessageRow({
    item,
    onWithdraw,
}: Readonly<{ item: InAppMessage; onWithdraw?: (item: InAppMessage) => void }>) {
    const t = useTranslations('inAppMessages');
    const [open, setOpen] = useState(false);
    return (
        <Div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
            <Div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <Label variant={EVariantLabel.caption} color="text-gray-500">
                    {t('period', { start: formatDateTimeNumeric(item.startsAt), end: formatDateTimeNumeric(item.endsAt) })}
                    {' · '}
                    {t('by', { name: item.createdBy })}
                </Label>
                <Label variant={EVariantLabel.caption} color="text-gray-500">
                    {item.audience === 'ALL' ? t('audienceAllShort') : t('audienceSelectedShort', { count: item.targetCount })}
                </Label>
            </Div>
            <button
                type="button"
                onClick={() => setOpen((value) => !value)}
                className="mt-2 block w-full cursor-pointer text-start text-sm font-semibold text-gray-900 break-words hover:text-primary-700"
                aria-expanded={open}
            >
                {item.title}
            </button>
            {open ? (
                <Div className="mt-3 flex justify-center rounded-2xl bg-gray-100 p-3">
                    <MessageCard title={item.title} html={item.body} />
                </Div>
            ) : null}
            {item.withdrawnAt ? (
                <Label variant={EVariantLabel.caption} color="text-gray-500" className="mt-2 block">
                    {t('withdrawnOn', { date: formatDateTimeNumeric(item.withdrawnAt) })}
                </Label>
            ) : null}
            {onWithdraw ? (
                <Div className="mt-3">
                    <Button
                        id={`message-withdraw-${item.id}`}
                        type={EButtonType.tertiary}
                        text={t('withdraw')}
                        onClick={() => onWithdraw(item)}
                    />
                </Div>
            ) : null}
        </Div>
    );
}

export default function MessagesPage() {
    const t = useTranslations('inAppMessages');
    const tCommon = useTranslations('common');
    const router = useRouter();
    const queryClient = useQueryClient();
    const { openToast } = useToast();
    const { isAllowed } = useAuthorization();
    const isAdmin = isAllowed({ anyRoles: ['ADMIN'] });
    const [modal, setModal] = useState<ModalState>(null);
    const { openModal, closeModal, modalPortal } = useModal({ closeCallBack: () => setModal(null) });

    const [title, setTitle] = useState('');
    const [body, setBody] = useState('');
    const [audience, setAudience] = useState<MessageAudience>('ALL');
    const [selected, setSelected] = useState<MessageClient[]>([]);
    const [start, setStart] = useState<Start>('NOW');
    const [startsFor, setStartsFor] = useState(tomorrowAt8);
    const [endsFor, setEndsFor] = useState(() => defaultEnd(null));
    const [endTouched, setEndTouched] = useState(false);
    const [tab, setTab] = useState<MessageTab>('LIVE');
    const [page, setPage] = useState(1);

    useEffect(() => {
        if (!isAdmin) router.replace(Routes.Launcher);
    }, [isAdmin, router]);

    const { data: audienceData } = useQuery({
        queryKey: [AUDIENCE_QUERY_KEY, ''],
        queryFn: () => fetchMessageAudience(''),
        enabled: isAdmin,
    });

    const { data: list, isLoading, isError: listFailed, refetch: refetchList } = useQuery({
        queryKey: [LIST_QUERY_KEY, tab, page],
        queryFn: () => fetchInAppMessages(tab, page),
        enabled: isAdmin,
        refetchInterval: 60_000,
    });

    const startValue = start === 'LATER' ? startsFor : null;
    const validWindow = windowIsValid(startValue, endsFor);
    const ready =
        title.trim().length > 0 && hasContent(body) && validWindow && (audience === 'ALL' || selected.length > 0);

    const chooseStart = (next: Start) => {
        setStart(next);
        if (!endTouched) setEndsFor(defaultEnd(next === 'LATER' ? startsFor : null));
    };
    const changeStartsFor = (value: string) => {
        setStartsFor(value);
        if (!endTouched && value) setEndsFor(defaultEnd(value));
    };

    const resetForm = () => {
        setTitle('');
        setBody('');
        setSelected([]);
        setAudience('ALL');
        setStart('NOW');
        setStartsFor(tomorrowAt8());
        setEndsFor(defaultEnd(null));
        setEndTouched(false);
    };

    const onError = (error: Error) => {
        closeModal();
        openToast(tCommon('error'), error.message, { type: EToastType.ERROR });
    };

    const publishMutation = useMutation({
        mutationFn: () =>
            createInAppMessage({
                title,
                body,
                audience,
                clientIds: audience === 'SELECTED' ? selected.map((client) => client.id) : undefined,
                startsFor: startValue ?? undefined,
                endsFor,
            }),
        onSuccess: (result) => {
            closeModal();
            openToast(
                t('publishedTitle'),
                t('publishedBody', {
                    start: formatDateTimeNumeric(result.startsAt),
                    end: formatDateTimeNumeric(result.endsAt),
                }),
                { type: EToastType.SUCCESS },
            );
            resetForm();
            setTab(result.state === 'SCHEDULED' ? 'SCHEDULED' : 'LIVE');
            setPage(1);
            void queryClient.invalidateQueries({ queryKey: [LIST_QUERY_KEY] });
        },
        onError,
    });

    const withdrawMutation = useMutation({
        mutationFn: (id: string) => withdrawInAppMessage(id),
        onSuccess: () => {
            closeModal();
            openToast(t('withdrawnTitle'), t('withdrawnBody'), { type: EToastType.SUCCESS });
            void queryClient.invalidateQueries({ queryKey: [LIST_QUERY_KEY] });
        },
        onError: (error: Error) => {
            onError(error);
            void queryClient.invalidateQueries({ queryKey: [LIST_QUERY_KEY] });
        },
    });

    const counts = list?.meta.counts;
    const tabOptions = useMemo(
        () =>
            (['LIVE', 'SCHEDULED', 'ENDED'] as const).map((value) => ({
                value,
                label: counts ? `${t(`tabs.${value}`)} (${counts[value]})` : t(`tabs.${value}`),
            })),
        [counts, t],
    );

    if (!isAdmin) return null;

    const busy = publishMutation.isPending || withdrawMutation.isPending;
    const items = list?.data ?? [];
    const pageCount = Math.max(1, Math.ceil((list?.meta.total ?? 0) / PER_PAGE));

    const openConfirm = (state: NonNullable<ModalState>) => {
        setModal(state);
        openModal();
    };

    const renderModal = () => {
        if (modal?.type === 'withdraw') {
            return (
                <ConfirmationModal
                    title={t('withdrawConfirmTitle')}
                    description={t('withdrawConfirmBody', { title: modal.item.title })}
                    submitBtnText={t('withdraw')}
                    cancelBtnText={tCommon('cancel')}
                    onSubmit={() => withdrawMutation.mutate(modal.item.id)}
                    isLoading={withdrawMutation.isPending}
                    danger
                    icon={IconComponentsEnum.alert}
                />
            );
        }
        const startLabel = startValue ? wallClockLabel(startValue) : formatDateTimeNumeric(new Date());
        return (
            <ConfirmationModal
                title={t('confirmTitle')}
                description={t('confirmBody', {
                    start: startLabel,
                    end: wallClockLabel(endsFor),
                    audience:
                        audience === 'ALL'
                            ? t('confirmAudienceAll')
                            : t('confirmAudienceSelected', { count: selected.length }),
                })}
                submitBtnText={publishMutation.isPending ? t('publishing') : startValue ? t('schedule') : t('publish')}
                cancelBtnText={tCommon('cancel')}
                onSubmit={() => publishMutation.mutate()}
                isLoading={publishMutation.isPending}
                icon={IconComponentsEnum.info}
                iconBgColor="bg-primary-100"
                iconColor="text-primary-600"
            />
        );
    };

    return (
        <LayoutWrapper
            title={t('title')}
            subTitle={t('subtitle')}
            mainSection={
                <SettingsFrame dirty={{ announcements: title.trim().length > 0 || hasContent(body) || selected.length > 0 }}>
                <Div className="min-h-full space-y-6">
                    <Div className="grid gap-5 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm laptop:grid-cols-[minmax(0,1fr)_24rem]">
                        <Div className="min-w-0 space-y-4">
                            <Label variant={EVariantLabel.body} color="text-gray-900" className="block font-semibold">
                                {t('composeTitle')}
                            </Label>
                            <Input
                                id="message-title"
                                label={t('titleLabel')}
                                placeholder={t('titlePlaceholder')}
                                value={title}
                                hintText={`${title.length}/${IN_APP_TITLE_MAX}`}
                                onChange={(event) => setTitle(event.target.value.slice(0, IN_APP_TITLE_MAX))}
                            />
                            <Div className="space-y-1.5">
                                <Label variant={EVariantLabel.bodySmall} color="text-gray-700" className="block font-medium">
                                    {t('bodyLabel')}
                                </Label>
                                <NewsletterBodyEditor value={body} onChange={setBody} />
                            </Div>

                            <Div className="space-y-2">
                                <Label variant={EVariantLabel.bodySmall} color="text-gray-700" className="block font-medium">
                                    {t('audienceLabel')}
                                </Label>
                                <Tabs
                                    variant="pills"
                                    options={[
                                        { value: 'ALL', label: t('audienceAll', { count: audienceData?.totals.clients ?? 0 }) },
                                        { value: 'SELECTED', label: t('audienceSelected') },
                                    ]}
                                    value={audience}
                                    onChange={(value) => setAudience(value as MessageAudience)}
                                />
                                {audience === 'SELECTED' ? (
                                    <AnnouncementAudiencePicker<MessageClient>
                                        selected={selected}
                                        onChange={setSelected}
                                        fetchClients={fetchMessageAudience}
                                        queryKeyPrefix={AUDIENCE_QUERY_KEY}
                                        emptyText={t('searchEmpty')}
                                    />
                                ) : null}
                            </Div>

                            <Div className="space-y-2">
                                <Label variant={EVariantLabel.bodySmall} color="text-gray-700" className="block font-medium">
                                    {t('startLabel')}
                                </Label>
                                <Tabs
                                    variant="pills"
                                    options={[
                                        { value: 'NOW', label: t('startNow') },
                                        { value: 'LATER', label: t('startLater') },
                                    ]}
                                    value={start}
                                    onChange={(value) => chooseStart(value as Start)}
                                />
                                {start === 'LATER' ? (
                                    <DateTimeField
                                        id="message-starts-for"
                                        label={t('startAtLabel')}
                                        value={startsFor}
                                        onChange={changeStartsFor}
                                    />
                                ) : null}
                                <DateTimeField
                                    id="message-ends-for"
                                    label={t('endLabel')}
                                    value={endsFor}
                                    onChange={(value) => {
                                        setEndsFor(value);
                                        setEndTouched(true);
                                    }}
                                    error={validWindow ? undefined : t('windowInvalid')}
                                />
                            </Div>

                            <Div>
                                <Button
                                    id="message-publish"
                                    type={EButtonType.primary}
                                    text={start === 'LATER' ? t('schedule') : t('publish')}
                                    disabled={!ready || busy}
                                    onClick={() => openConfirm({ type: 'publish' })}
                                />
                            </Div>
                        </Div>

                        <Div className="space-y-2">
                            <Label variant={EVariantLabel.caption} color="text-gray-500" className="block font-semibold uppercase">
                                {t('preview')}
                            </Label>
                            <Div className="flex justify-center rounded-3xl bg-gray-100 p-4">
                                <MessageCard
                                    title={title.trim() || t('previewTitle')}
                                    html={hasContent(body) ? body : `<p>${t('previewBody')}</p>`}
                                    placeholder={!title.trim() && !hasContent(body)}
                                />
                            </Div>
                        </Div>
                    </Div>

                    <Div className="space-y-3">
                        <Tabs
                            variant="pills"
                            options={tabOptions}
                            value={tab}
                            onChange={(value) => {
                                setTab(value as MessageTab);
                                setPage(1);
                            }}
                        />
                        {isLoading ? (
                            <Div className="space-y-3">
                                <Skeleton className="h-24 w-full rounded-2xl" />
                                <Skeleton className="h-24 w-full rounded-2xl" />
                            </Div>
                        ) : listFailed && !list ? (
                            <ErrorState onRetry={() => void refetchList()} />
                        ) : items.length === 0 ? (
                            <Div className="rounded-2xl border border-dashed border-gray-200 bg-white p-8 text-center">
                                <Label variant={EVariantLabel.bodySmall} color="text-gray-500">
                                    {t('empty')}
                                </Label>
                            </Div>
                        ) : (
                            <Div className="space-y-3">
                                {items.map((item) => (
                                    <MessageRow
                                        key={item.id}
                                        item={item}
                                        onWithdraw={
                                            tab !== 'ENDED' && !busy
                                                ? (target) => openConfirm({ type: 'withdraw', item: target })
                                                : undefined
                                        }
                                    />
                                ))}
                            </Div>
                        )}
                        {pageCount > 1 ? (
                            <Div className="flex items-center justify-between gap-3">
                                <Button
                                    id="message-page-prev"
                                    type={EButtonType.secondary}
                                    text={t('previous')}
                                    disabled={page <= 1}
                                    onClick={() => setPage((value) => Math.max(1, value - 1))}
                                />
                                <Label variant={EVariantLabel.caption} color="text-gray-500">
                                    {t('pageOf', { page, total: pageCount })}
                                </Label>
                                <Button
                                    id="message-page-next"
                                    type={EButtonType.secondary}
                                    text={t('next')}
                                    disabled={page >= pageCount}
                                    onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
                                />
                            </Div>
                        ) : null}
                    </Div>

                    {modal ? modalPortal(renderModal()) : null}
                </Div>
                </SettingsFrame>
            }
        />
    );
}
