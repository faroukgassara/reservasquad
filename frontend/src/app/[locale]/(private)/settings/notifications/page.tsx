'use client';

import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from '@/i18n/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import LayoutWrapper from '@/components/Layouts/LayoutWrapper';
import SettingsFrame from '@/components/Organisms/Settings/SettingsFrame';
import ConfirmationModal from '@/components/Modals/ConfirmationModal/ConfirmationModal';
import AnnouncementAudiencePicker, {
    ANNOUNCEMENT_AUDIENCE_QUERY_KEY,
} from '@/components/Organisms/Announcements/AnnouncementAudiencePicker';
import AnnouncementPreview from '@/components/Organisms/Announcements/AnnouncementPreview';
import Button from '@/components/Primitives/Button/Button';
import DateTimeField from '@/components/Primitives/DatePicker/DateTimeField';
import Div from '@/components/Primitives/Div/Div';
import Dropdown from '@/components/Primitives/Dropdown/Dropdown';
import Input from '@/components/Primitives/Input/Input';
import Label from '@/components/Primitives/Label/Label';
import Skeleton from '@/components/Primitives/Skeleton/Skeleton';
import Tabs from '@/components/Primitives/Tabs/Tabs';
import { useModal } from '@/contexts/ModalContext';
import { useToast } from '@/contexts/ToastContext';
import { EButtonType, ESize, EToastType, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { useAuthorization } from '@/hooks/useAuthorization';
import {
    ANNOUNCEMENT_BODY_MAX,
    ANNOUNCEMENT_PAGES,
    ANNOUNCEMENT_TITLE_MAX,
    cancelAnnouncement,
    fetchAnnouncementAudience,
    fetchAnnouncementReach,
    fetchAnnouncements,
    fetchScheduledAnnouncements,
    PUSH_NOT_CONFIGURED,
    sendAnnouncement,
    sendAnnouncementTest,
    type Announcement,
    type AnnouncementAudience,
    type AnnouncementClient,
    type AnnouncementPage,
} from '@/lib/announcement-api';
import { formatDateTimeNumeric, toIsoDateKey } from '@/lib/date-utils';
import { enablePush, getPushStatus, PushSetupError, type PushStatus } from '@/lib/push-notifications';
import { Routes } from '@/lib/routes';

const PER_PAGE = 20;
const HISTORY_QUERY_KEY = 'announcements';
const SCHEDULED_QUERY_KEY = 'announcements-scheduled';
/** Same window as the backend (announcement.rules.ts). */
const MIN_AHEAD_MS = 5 * 60_000;
const MAX_AHEAD_MS = 60 * 24 * 3_600_000;

type When = 'NOW' | 'LATER';
type ModalState = { type: 'send' } | { type: 'cancel'; item: Announcement } | null;

/** Tomorrow 08:00, as the date picker's "YYYY-MM-DDTHH:mm". */
function defaultScheduledFor(): string {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return `${toIsoDateKey(tomorrow)}T08:00`;
}

/** "2026-12-03T08:00" → "03/12/2026 08:00", without any time-zone conversion. */
function wallClockLabel(value: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})$/.exec(value);
    return match ? `${match[3]}/${match[2]}/${match[1]} ${match[4]}` : value;
}

/** Rough check with the admin's clock (in Tunisia, the same as Tunis time); the server has the final say. */
function isWithinWindow(value: string): boolean {
    const at = new Date(value).getTime();
    if (Number.isNaN(at)) return false;
    const ahead = at - Date.now();
    return ahead >= MIN_AHEAD_MS && ahead <= MAX_AHEAD_MS;
}

function AnnouncementCard({
    item,
    onCancel,
}: Readonly<{ item: Announcement; onCancel?: (item: Announcement) => void }>) {
    const t = useTranslations('announcements');
    const scheduled = item.status === 'SCHEDULED';
    const when = scheduled
        ? t('upcomingAt', { date: formatDateTimeNumeric(item.scheduledAt) })
        : formatDateTimeNumeric(item.sentAt ?? item.createdAt);
    return (
        <Div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
            <Div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <Label variant={EVariantLabel.caption} color={scheduled ? 'text-primary-700' : 'text-gray-500'}>
                    <span className={scheduled ? 'font-semibold' : undefined}>{when}</span>
                    {' · '}
                    {t('historyBy', { name: item.createdBy })}
                </Label>
                <Label variant={EVariantLabel.caption} color="text-gray-500">
                    {item.audience === 'ALL' ? t('historyAll') : t('historySelected', { count: item.targetCount })}
                </Label>
            </Div>
            <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="mt-2 block font-semibold break-words">
                {item.title}
            </Label>
            <Label variant={EVariantLabel.bodySmall} color="text-gray-700" className="block whitespace-pre-line break-words">
                {item.body}
            </Label>
            {scheduled ? (
                onCancel ? (
                    <Div className="mt-3">
                        <Button
                            id={`announcement-cancel-${item.id}`}
                            type={EButtonType.tertiary}
                            text={t('cancel')}
                            onClick={() => onCancel(item)}
                        />
                    </Div>
                ) : null
            ) : item.status === 'SENDING' ? (
                <Label variant={EVariantLabel.caption} color="text-gray-500" className="mt-2 block font-medium">
                    {t('inProgress')}
                </Label>
            ) : (
                <Label variant={EVariantLabel.caption} color="text-primary-700" className="mt-2 block font-medium">
                    {t('historyResult', {
                        clients: item.clientsReached,
                        devices: item.devicesSent,
                        failed: item.devicesFailed,
                    })}
                </Label>
            )}
        </Div>
    );
}

export default function AnnouncementsPage() {
    const t = useTranslations('announcements');
    const tPush = useTranslations('espace.push');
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
    const [page, setPage] = useState<AnnouncementPage>('HOME');
    const [audience, setAudience] = useState<AnnouncementAudience>('ALL');
    const [selected, setSelected] = useState<AnnouncementClient[]>([]);
    const [when, setWhen] = useState<When>('NOW');
    const [scheduledFor, setScheduledFor] = useState(defaultScheduledFor);
    const [historyPage, setHistoryPage] = useState(1);
    const [myPush, setMyPush] = useState<PushStatus | null>(null);

    useEffect(() => {
        if (!isAdmin) router.replace(Routes.Launcher);
    }, [isAdmin, router]);

    useEffect(() => {
        let cancelled = false;
        void getPushStatus().then((status) => {
            if (!cancelled) setMyPush(status);
        });
        return () => {
            cancelled = true;
        };
    }, []);

    const selectedIds = useMemo(() => selected.map((client) => client.id).sort(), [selected]);

    // Same key and search ('') as the picker's first load: one request for both.
    const { data: audienceData } = useQuery({
        queryKey: [ANNOUNCEMENT_AUDIENCE_QUERY_KEY, ''],
        queryFn: () => fetchAnnouncementAudience(''),
        enabled: isAdmin,
    });

    const { data: reach, isLoading: reachLoading } = useQuery({
        queryKey: ['announcement-reach', audience, selectedIds],
        queryFn: () => fetchAnnouncementReach({ audience, clientIds: audience === 'SELECTED' ? selectedIds : undefined }),
        enabled: isAdmin,
    });

    const { data: scheduled } = useQuery({
        queryKey: [SCHEDULED_QUERY_KEY],
        queryFn: fetchScheduledAnnouncements,
        enabled: isAdmin,
        // A planned one leaves this list (and joins the history) when the server sends it.
        refetchInterval: 60_000,
    });

    const { data: history, isLoading: historyLoading, isError: historyFailed, refetch: refetchHistory } = useQuery({
        queryKey: [HISTORY_QUERY_KEY, historyPage],
        queryFn: () => fetchAnnouncements(historyPage),
        enabled: isAdmin,
        refetchInterval: 60_000,
    });

    const errorText = (error: Error) => (error.message === PUSH_NOT_CONFIGURED ? t('notConfigured') : error.message);
    const onError = (error: Error) => openToast(tCommon('error'), errorText(error), { type: EToastType.ERROR });

    const text = { title, body, page };
    const hasText = title.trim().length > 0 && body.trim().length > 0;
    const scheduleValid = when === 'NOW' || isWithinWindow(scheduledFor);

    const refreshLists = () => {
        void queryClient.invalidateQueries({ queryKey: [HISTORY_QUERY_KEY] });
        void queryClient.invalidateQueries({ queryKey: [SCHEDULED_QUERY_KEY] });
    };

    const enableHereMutation = useMutation({
        mutationFn: enablePush,
        onSuccess: () => {
            setMyPush('on');
            openToast(tPush('enabledTitle'), tPush('enabledBody'), { type: EToastType.SUCCESS });
        },
        onError: (error: Error) => {
            const reason = error instanceof PushSetupError ? error.reason : 'failed';
            if (reason === 'denied') setMyPush('denied');
            openToast(tCommon('error'), tPush(`error.${reason}`), { type: EToastType.ERROR });
        },
    });

    const testMutation = useMutation({
        mutationFn: () => sendAnnouncementTest(text),
        onSuccess: (result) => {
            if (result.sent > 0) {
                openToast(t('testTitle'), t('testSent', { count: result.sent }), { type: EToastType.SUCCESS });
            } else {
                openToast(t('testTitle'), t('testNoDevice'), { type: EToastType.WARNING });
            }
        },
        onError,
    });

    const sendMutation = useMutation({
        mutationFn: () =>
            sendAnnouncement({
                ...text,
                audience,
                clientIds: audience === 'SELECTED' ? selectedIds : undefined,
                scheduledFor: when === 'LATER' ? scheduledFor : undefined,
            }),
        onSuccess: (result) => {
            closeModal();
            if (result.status === 'SCHEDULED') {
                openToast(t('scheduledTitle'), t('scheduledBody', { date: formatDateTimeNumeric(result.scheduledAt) }), {
                    type: EToastType.SUCCESS,
                });
            } else {
                openToast(
                    t('sentTitle'),
                    t('sentBody', { clients: result.clientsReached, devices: result.devicesSent }),
                    { type: EToastType.SUCCESS },
                );
            }
            setTitle('');
            setBody('');
            setSelected([]);
            setWhen('NOW');
            setScheduledFor(defaultScheduledFor());
            setHistoryPage(1);
            refreshLists();
        },
        onError: (error: Error) => {
            closeModal();
            onError(error);
        },
    });

    const cancelMutation = useMutation({
        mutationFn: (id: string) => cancelAnnouncement(id),
        onSuccess: () => {
            closeModal();
            openToast(t('cancelledTitle'), t('cancelledBody'), { type: EToastType.SUCCESS });
            refreshLists();
        },
        onError: (error: Error) => {
            closeModal();
            onError(error);
            refreshLists();
        },
    });

    const pageOptions = useMemo(
        () => Object.values(ANNOUNCEMENT_PAGES).map((value) => ({ value, label: t(`pages.${value}`) })),
        [t],
    );

    if (!isAdmin) return null;

    const reachClients = reach?.clients ?? 0;
    const pageCount = Math.max(1, Math.ceil((history?.meta.total ?? 0) / PER_PAGE));
    const items = history?.data ?? [];
    const upcoming = scheduled ?? [];
    const busy =
        testMutation.isPending || sendMutation.isPending || enableHereMutation.isPending || cancelMutation.isPending;

    const openConfirm = (state: NonNullable<ModalState>) => {
        setModal(state);
        openModal();
    };

    const renderModal = () => {
        if (modal?.type === 'cancel') {
            return (
                <ConfirmationModal
                    title={t('cancelConfirmTitle')}
                    description={t('cancelConfirmBody', { title: modal.item.title })}
                    submitBtnText={t('cancel')}
                    cancelBtnText={tCommon('return')}
                    onSubmit={() => cancelMutation.mutate(modal.item.id)}
                    isLoading={cancelMutation.isPending}
                    danger
                    icon={IconComponentsEnum.alert}
                />
            );
        }
        const later = when === 'LATER';
        return (
            <ConfirmationModal
                title={later ? t('confirmScheduleTitle') : t('confirmTitle')}
                description={
                    later
                        ? t('confirmScheduleBody', { date: wallClockLabel(scheduledFor), count: reachClients })
                        : t('confirmBody', { count: reachClients })
                }
                submitBtnText={later ? t('schedule') : t('send')}
                cancelBtnText={tCommon('cancel')}
                onSubmit={() => sendMutation.mutate()}
                isLoading={sendMutation.isPending}
                loadingText={t('sending')}
                icon={IconComponentsEnum.bell}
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
                <SettingsFrame dirty={{ notifications: title.trim().length > 0 || body.trim().length > 0 || selected.length > 0 }}>
                <Div className="min-h-full space-y-6">
                    <Div className="grid gap-5 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm laptop:grid-cols-[minmax(0,1fr)_20rem]">
                        <Div className="space-y-4">
                            <Label variant={EVariantLabel.body} color="text-gray-900" className="block font-semibold">
                                {t('composeTitle')}
                            </Label>
                            <Input
                                id="announcement-title"
                                label={t('titleLabel')}
                                placeholder={t('titlePlaceholder')}
                                value={title}
                                hintText={`${title.length}/${ANNOUNCEMENT_TITLE_MAX}`}
                                onChange={(event) => setTitle(event.target.value.slice(0, ANNOUNCEMENT_TITLE_MAX))}
                            />
                            <Input
                                id="announcement-body"
                                label={t('bodyLabel')}
                                placeholder={t('bodyPlaceholder')}
                                isTextArea
                                rows={3}
                                value={body}
                                hintText={`${body.length}/${ANNOUNCEMENT_BODY_MAX}`}
                                onChange={(event) => setBody(event.target.value.slice(0, ANNOUNCEMENT_BODY_MAX))}
                            />
                            <Dropdown
                                id="announcement-page"
                                label={t('pageLabel')}
                                options={pageOptions}
                                value={page}
                                onChange={(value) => setPage(String(value) as AnnouncementPage)}
                            />

                            <Div className="space-y-2">
                                <Label variant={EVariantLabel.bodySmall} color="text-gray-700" className="block font-medium">
                                    {t('audienceLabel')}
                                </Label>
                                <Tabs
                                    variant="pills"
                                    options={[
                                        {
                                            value: 'ALL',
                                            label: t('audienceAll', { count: audienceData?.totals.clients ?? 0 }),
                                        },
                                        { value: 'SELECTED', label: t('audienceSelected') },
                                    ]}
                                    value={audience}
                                    onChange={(value) => setAudience(value as AnnouncementAudience)}
                                />
                                {audience === 'SELECTED' ? (
                                    <AnnouncementAudiencePicker selected={selected} onChange={setSelected} />
                                ) : null}
                            </Div>

                            <Div className="space-y-2">
                                <Label variant={EVariantLabel.bodySmall} color="text-gray-700" className="block font-medium">
                                    {t('whenLabel')}
                                </Label>
                                <Tabs
                                    variant="pills"
                                    options={[
                                        { value: 'NOW', label: t('whenNow') },
                                        { value: 'LATER', label: t('whenLater') },
                                    ]}
                                    value={when}
                                    onChange={(value) => setWhen(value as When)}
                                />
                                {when === 'LATER' ? (
                                    <DateTimeField
                                        id="announcement-scheduled-for"
                                        label={t('scheduleLabel')}
                                        value={scheduledFor}
                                        onChange={setScheduledFor}
                                        error={scheduleValid ? undefined : t('scheduleInvalid')}
                                    />
                                ) : null}
                            </Div>

                            <Div className="rounded-xl bg-gray-50 px-3 py-2">
                                <Label
                                    variant={EVariantLabel.bodySmall}
                                    color={reachClients > 0 ? 'text-gray-900' : 'text-gray-500'}
                                    className="block font-semibold"
                                >
                                    {reachLoading ? (
                                        <Skeleton className="h-4 w-40" />
                                    ) : reachClients > 0 ? (
                                        t('reach', { clients: reachClients, devices: reach?.devices ?? 0 })
                                    ) : (
                                        t('reachNone')
                                    )}
                                </Label>
                                <Label variant={EVariantLabel.caption} color="text-gray-500" className="block">
                                    {when === 'LATER' ? t('reachHintLater') : t('reachHint')}
                                </Label>
                            </Div>

                            <Div className="flex flex-wrap gap-2">
                                {myPush === 'on' ? (
                                    <Button
                                        id="announcement-send-test"
                                        type={EButtonType.secondary}
                                        icon={{ name: IconComponentsEnum.bell, size: ESize.sm, color: 'text-primary-500' }}
                                        iconPosition="left"
                                        text={t('sendTest')}
                                        isLoading={testMutation.isPending}
                                        loadingText={t('sending')}
                                        disabled={!hasText || busy}
                                        onClick={() => testMutation.mutate()}
                                    />
                                ) : (
                                    <Button
                                        id="announcement-enable-here"
                                        type={EButtonType.secondary}
                                        icon={{ name: IconComponentsEnum.bell, size: ESize.sm, color: 'text-primary-500' }}
                                        iconPosition="left"
                                        text={t('enableHere')}
                                        isLoading={enableHereMutation.isPending}
                                        loadingText={tPush('working')}
                                        disabled={busy || myPush === 'denied'}
                                        onClick={() => enableHereMutation.mutate()}
                                    />
                                )}
                                <Button
                                    id="announcement-send"
                                    type={EButtonType.primary}
                                    text={when === 'LATER' ? t('schedule') : t('send')}
                                    disabled={
                                        !hasText ||
                                        !scheduleValid ||
                                        busy ||
                                        // A planned one may target clients who turn notifications on later.
                                        (when === 'NOW' && reachClients === 0) ||
                                        (audience === 'SELECTED' && selected.length === 0)
                                    }
                                    onClick={() => openConfirm({ type: 'send' })}
                                />
                            </Div>
                        </Div>

                        <Div className="laptop:pt-9">
                            <AnnouncementPreview title={title} body={body} />
                        </Div>
                    </Div>

                    {upcoming.length > 0 ? (
                        <Div className="space-y-3">
                            <Label variant={EVariantLabel.body} color="text-gray-900" className="block font-semibold">
                                {t('upcomingTitle')}
                            </Label>
                            {upcoming.map((item) => (
                                <AnnouncementCard
                                    key={item.id}
                                    item={item}
                                    onCancel={busy ? undefined : (target) => openConfirm({ type: 'cancel', item: target })}
                                />
                            ))}
                        </Div>
                    ) : null}

                    <Div className="space-y-3">
                        <Label variant={EVariantLabel.body} color="text-gray-900" className="block font-semibold">
                            {t('historyTitle')}
                        </Label>
                        {historyLoading ? (
                            <Div className="space-y-3">
                                <Skeleton className="h-24 w-full rounded-2xl" />
                                <Skeleton className="h-24 w-full rounded-2xl" />
                            </Div>
                        ) : historyFailed && !history ? (
                            <ErrorState onRetry={() => void refetchHistory()} />
                        ) : items.length === 0 ? (
                            <Div className="rounded-2xl border border-dashed border-gray-200 bg-white p-8 text-center">
                                <Label variant={EVariantLabel.bodySmall} color="text-gray-500">
                                    {t('historyEmpty')}
                                </Label>
                            </Div>
                        ) : (
                            <Div className="space-y-3">
                                {items.map((item) => (
                                    <AnnouncementCard key={item.id} item={item} />
                                ))}
                            </Div>
                        )}
                        {pageCount > 1 ? (
                            <Div className="flex items-center justify-between gap-3">
                                <Button
                                    id="announcement-page-prev"
                                    type={EButtonType.secondary}
                                    text={t('previous')}
                                    disabled={historyPage <= 1}
                                    onClick={() => setHistoryPage((value) => Math.max(1, value - 1))}
                                />
                                <Label variant={EVariantLabel.caption} color="text-gray-500">
                                    {t('pageOf', { page: historyPage, total: pageCount })}
                                </Label>
                                <Button
                                    id="announcement-page-next"
                                    type={EButtonType.secondary}
                                    text={t('next')}
                                    disabled={historyPage >= pageCount}
                                    onClick={() => setHistoryPage((value) => Math.min(pageCount, value + 1))}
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
