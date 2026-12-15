'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import ConfirmationModal from '@/components/Modals/ConfirmationModal/ConfirmationModal';
import Button from '@/components/Primitives/Button/Button';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import Skeleton from '@/components/Primitives/Skeleton/Skeleton';
import Toggle from '@/components/Primitives/Toggle/Toggle';
import { useToast } from '@/contexts/ToastContext';
import { EButtonSize, EButtonType, EToastType } from '@/Enum/Enum';
import {
    ADMIN_MESSAGES_QUERY_KEY,
    closeMessageReport,
    fetchMessageReports,
    fetchMessageSummary,
    openMessageReport,
    setMessageAuthorBlocked,
    setMessagesOpen,
    type MessageReport,
    type ReportedMessage,
} from '@/lib/message-api';
import { storyAge } from './storyText';

type Confirm = { kind: 'close' } | { kind: 'block'; report: MessageReport };

/** Private messages that students reported. The words are only loaded when staff open a report. */
export default function MessageReports() {
    const t = useTranslations('admin.stories.messages');
    const tStories = useTranslations('espace.stories');
    const tCommon = useTranslations('common');
    const locale = useLocale();
    const queryClient = useQueryClient();
    const { openToast } = useToast();
    const [confirm, setConfirm] = useState<Confirm | null>(null);
    const [read, setRead] = useState<Record<string, ReportedMessage[]>>({});

    const summary = useQuery({ queryKey: [...ADMIN_MESSAGES_QUERY_KEY, 'summary'], queryFn: fetchMessageSummary });
    const reports = useQuery({
        queryKey: [...ADMIN_MESSAGES_QUERY_KEY, 'reports'],
        queryFn: fetchMessageReports,
        refetchInterval: 60_000,
    });
    const fail = () => openToast(tCommon('error'), tStories('errors.failed'), { type: EToastType.ERROR });
    const refresh = () => queryClient.invalidateQueries({ queryKey: ADMIN_MESSAGES_QUERY_KEY });

    const openReport = useMutation({
        mutationFn: openMessageReport,
        onSuccess: ({ messages }, id) => setRead((current) => ({ ...current, [id]: messages })),
        onError: () => {
            fail();
            void refresh();
        },
    });
    const act = useMutation({
        mutationFn: ({ run }: { run: () => Promise<unknown>; done: string; target: string }) => run(),
        onSuccess: (_, { done }) => openToast(tCommon('success'), done, { type: EToastType.SUCCESS }),
        onError: fail,
        onSettled: () => {
            setConfirm(null);
            // Awaited: the buttons stay locked until the list is up to date.
            return refresh();
        },
    });

    const open = summary.data?.open ?? true;
    const switchMessages = (value: boolean) => act.mutate({ run: () => setMessagesOpen(value), done: t('saved'), target: 'open' });
    const busyWith = (target: string) => act.isPending && act.variables.target === target;
    const block = ({ id, senderClientId, senderBlocked }: MessageReport) =>
        act.mutate({
            run: () => setMessageAuthorBlocked(senderClientId, !senderBlocked),
            done: senderBlocked ? t('unblocked') : t('blocked'),
            target: `block-${id}`,
        });

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between gap-4 rounded-2xl border border-gray-200 bg-white p-4">
                <div className="min-w-0">
                    <p className="text-sm font-semibold text-gray-900">{t('open')}</p>
                    <p className="text-sm text-gray-500">{t('openHint')}</p>
                </div>
                <Toggle
                    // Back to the saved value when the question is cancelled.
                    key={`${open}-${confirm?.kind === 'close'}`}
                    id="admin-messages-open"
                    label={t('open')}
                    checked={open}
                    disabled={!summary.data || act.isPending}
                    isLoading={busyWith('open')}
                    onChange={(value) => (value ? switchMessages(true) : setConfirm({ kind: 'close' }))}
                />
            </div>
            <p className="text-sm text-gray-600">{t('privacy')}</p>

            {reports.isLoading ? (
                <Skeleton className="h-40 w-full rounded-2xl" />
            ) : !reports.data ? (
                <ErrorState onRetry={() => void reports.refetch()} />
            ) : reports.data.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
                    {t('empty')}
                </p>
            ) : (
                <ul className="grid items-start gap-4 laptop:grid-cols-2">
                    {reports.data.map((report) => (
                        <li key={report.id} className="rounded-2xl border border-gray-200 bg-white p-4">
                            <p className="break-words text-sm font-semibold text-gray-900">
                                {t('writtenBy', { name: report.sender })}
                            </p>
                            <p className="break-words text-sm text-gray-600">
                                {t('reportedBy', { name: report.reporter })} ·{' '}
                                {storyAge(report.createdAt, reports.dataUpdatedAt, locale)}
                            </p>
                            <p className="mt-2 rounded-xl bg-danger-25 px-3 py-2 text-sm text-danger-700">
                                {tStories(`reason.${report.reason}`)}
                            </p>
                            {read[report.id] ? (
                                <ol className="mt-3 flex max-h-96 flex-col gap-2 overflow-y-auto rounded-xl bg-gray-50 p-3">
                                    {read[report.id].map((message) => (
                                        <li
                                            key={message.id}
                                            className={twMerge(
                                                'max-w-[85%] rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900',
                                                message.fromSender ? 'self-start' : 'self-end',
                                                message.reported && 'border-2 border-danger-600',
                                            )}
                                        >
                                            <p className="text-xs text-gray-600">
                                                <bdi>{message.fromSender ? report.sender : report.reporter}</bdi>
                                                {message.reported ? ` · ${t('reportedMessage')}` : ''}
                                            </p>
                                            <p dir="auto" className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                                                {message.text}
                                            </p>
                                        </li>
                                    ))}
                                </ol>
                            ) : null}
                            <div className="mt-3 flex flex-wrap gap-2">
                                {read[report.id] ? null : (
                                    <Button
                                        id={`admin-message-read-${report.id}`}
                                        type={EButtonType.primary}
                                        size={EButtonSize.small}
                                        text={t('read')}
                                        disabled={openReport.isPending}
                                        isLoading={openReport.isPending && openReport.variables === report.id}
                                        loadingText={tCommon('loading')}
                                        onClick={() => openReport.mutate(report.id)}
                                    />
                                )}
                                <Button
                                    id={`admin-message-close-${report.id}`}
                                    type={EButtonType.secondary}
                                    size={EButtonSize.small}
                                    text={t('close')}
                                    disabled={act.isPending}
                                    isLoading={busyWith(`close-${report.id}`)}
                                    onClick={() =>
                                        act.mutate({
                                            run: () => closeMessageReport(report.id),
                                            done: t('closed'),
                                            target: `close-${report.id}`,
                                        })
                                    }
                                />
                                <Button
                                    id={`admin-message-block-${report.id}`}
                                    type={EButtonType.tertiary}
                                    size={EButtonSize.small}
                                    text={report.senderBlocked ? t('unblock') : t('block')}
                                    disabled={act.isPending}
                                    isLoading={busyWith(`block-${report.id}`)}
                                    onClick={() => (report.senderBlocked ? block(report) : setConfirm({ kind: 'block', report }))}
                                />
                            </div>
                        </li>
                    ))}
                </ul>
            )}

            {confirm?.kind === 'close' ? (
                <ConfirmationModal
                    overlay
                    title={t('closeTitle')}
                    description={t('closeBody')}
                    submitBtnText={t('closeSubmit')}
                    isLoading={act.isPending}
                    onCancel={() => setConfirm(null)}
                    onSubmit={() => switchMessages(false)}
                />
            ) : null}
            {confirm?.kind === 'block' ? (
                <ConfirmationModal
                    overlay
                    title={t('blockTitle')}
                    itemName={confirm.report.sender}
                    description={t('blockBody')}
                    submitBtnText={t('block')}
                    isLoading={act.isPending}
                    onCancel={() => setConfirm(null)}
                    onSubmit={() => block(confirm.report)}
                />
            ) : null}
        </div>
    );
}
