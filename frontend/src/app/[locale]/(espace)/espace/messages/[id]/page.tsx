'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import ConfirmationModal from '@/components/Modals/ConfirmationModal/ConfirmationModal';
import EspaceSheet, { sheetRowClass } from '@/components/Organisms/Espace/EspaceSheet';
import EspaceStoryAvatar from '@/components/Organisms/Espace/EspaceStoryAvatar';
import Button from '@/components/Primitives/Button/Button';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import Icon from '@/components/Primitives/Icon/Icon';
import Skeleton from '@/components/Primitives/Skeleton/Skeleton';
import { useToast } from '@/contexts/ToastContext';
import { EButtonType, ESize, EToastType, IconComponentsEnum } from '@/Enum/Enum';
import { Link, useRouter } from '@/i18n/navigation';
import {
    acceptRequest,
    blockPerson,
    declineRequest,
    fetchThread,
    MESSAGE_MAX,
    MESSAGE_REASONS,
    messageErrorKey,
    MESSAGES_QUERY_KEY,
    readMessages,
    reportMessage,
    sendMessage,
    type ChatMessage,
} from '@/lib/message-api';
import { pollEvery } from '@/lib/notification-socket';
import { Routes } from '@/lib/routes';

/** New messages come with the live connection; without it they show within 4 seconds. */
const refetchInterval = pollEvery(30_000, 4_000);

type Panel = { kind: 'menu' | 'block' } | { kind: 'report'; messageId: string };

const roundButton =
    'flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-xl hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-primary-500';

export default function EspaceConversationPage() {
    const { id } = useParams<{ id: string }>();
    // Another conversation starts with an empty box and no older pages.
    return <Conversation key={id} id={id} />;
}

function Conversation({ id }: Readonly<{ id: string }>) {
    const t = useTranslations('espace.messages');
    const tStories = useTranslations('espace.stories');
    const tCommon = useTranslations('common');
    const locale = useLocale();
    const router = useRouter();
    const queryClient = useQueryClient();
    const { openToast } = useToast();
    const [text, setText] = useState('');
    const [older, setOlder] = useState<{ messages: ChatMessage[]; hasMore: boolean } | null>(null);
    const [selected, setSelected] = useState<string | null>(null);
    const [panel, setPanel] = useState<Panel | null>(null);

    const { data, error, refetch } = useQuery({
        queryKey: [...MESSAGES_QUERY_KEY, 'thread', id],
        queryFn: () => fetchThread(id),
        refetchInterval,
        retry: 1,
    });
    // The last page moves as messages arrive; what was already loaded before it stays on screen.
    const messages = [
        ...new Map([...(older?.messages ?? []), ...(data?.messages ?? [])].map((item) => [item.id, item])).values(),
    ];
    const hasMore = older ? older.hasMore : Boolean(data?.hasMore);
    const lastReceived = data?.messages.filter((message) => !message.mine).at(-1)?.id;

    useEffect(() => {
        if (!lastReceived) return undefined;
        const markRead = () => {
            if (document.visibilityState !== 'visible') return;
            document.removeEventListener('visibilitychange', markRead);
            readMessages(id, lastReceived)
                .then(() => {
                    void queryClient.invalidateQueries({ queryKey: [...MESSAGES_QUERY_KEY, 'unread'] });
                    void queryClient.invalidateQueries({ queryKey: ['espace-notifications'] });
                })
                // Tried again with the next message; nothing the reader can do about it.
                .catch(() => undefined);
        };
        document.addEventListener('visibilitychange', markRead);
        markRead();
        return () => document.removeEventListener('visibilitychange', markRead);
    }, [id, lastReceived, queryClient]);

    const fail = (reason: unknown) =>
        openToast(tCommon('error'), t(messageErrorKey(reason)), { type: EToastType.ERROR });
    const refresh = () => queryClient.invalidateQueries({ queryKey: MESSAGES_QUERY_KEY });

    const send = useMutation({
        mutationFn: (value: string) => sendMessage(id, value),
        onSuccess: async () => {
            setText('');
            await refresh();
        },
        onError: fail,
    });
    const loadOlder = useMutation({
        mutationFn: () => fetchThread(id, messages[0]?.id),
        onSuccess: (page) => setOlder({ messages: [...page.messages, ...messages], hasMore: page.hasMore }),
        onError: fail,
    });
    const act = useMutation({
        mutationFn: ({ run }: { run: () => Promise<unknown>; done?: string; leave: boolean; target: string }) => run(),
        onSuccess: (_, { done, leave }) => {
            if (done) openToast(tCommon('success'), done, { type: EToastType.SUCCESS });
            setPanel(null);
            if (leave) router.replace(Routes.Espace.messages);
            // Awaited: the buttons stay locked until the conversation is up to date.
            return refresh();
        },
        onError: (reason) => {
            setPanel(null);
            fail(reason);
        },
    });

    const busyWith = (target: string) => act.isPending && act.variables.target === target;

    const submit = () => {
        const value = text.trim();
        if (value && !send.isPending) send.mutate(value);
    };
    const tag = locale === 'ar' ? 'ar-u-nu-latn' : locale;
    const day = (value: string) => new Intl.DateTimeFormat(tag, { dateStyle: 'medium' }).format(new Date(value));
    const time = (value: string) => new Intl.DateTimeFormat(tag, { timeStyle: 'short' }).format(new Date(value));
    const gone = messageErrorKey(error) === 'errors.gone';

    const bubble = (message: ChatMessage) => {
        const quiet = message.mine ? 'text-[#fff]/80' : 'text-gray-500';
        const className = twMerge(
            'max-w-[80%] rounded-2xl px-3 py-2 text-start text-base',
            message.mine
                ? 'self-end rounded-ee-md bg-primary-500 text-[#fff]'
                : 'cursor-pointer self-start rounded-es-md border border-gray-200 bg-white text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500',
        );
        const body = (
            <>
                {message.aboutStory ? (
                    <span className={twMerge('mb-1 block text-xs', quiet)}>
                        {message.mine ? t('aboutTheirStory') : t('aboutMyStory')}
                    </span>
                ) : null}
                <span dir="auto" className="block whitespace-pre-wrap [overflow-wrap:anywhere]">
                    {message.text}
                </span>
                <span className={twMerge('mt-0.5 block text-end text-xs', quiet)}>{time(message.sentAt)}</span>
            </>
        );
        if (message.mine) return <div className={className}>{body}</div>;
        const isSelected = selected === message.id;
        return (
            <>
                <button
                    type="button"
                    id={`chat-message-${message.id}`}
                    aria-expanded={isSelected}
                    onClick={() => setSelected(isSelected ? null : message.id)}
                    className={className}
                >
                    {body}
                </button>
                {isSelected ? (
                    <button
                        type="button"
                        id="chat-report"
                        onClick={() => setPanel({ kind: 'report', messageId: message.id })}
                        className="min-h-11 cursor-pointer self-start rounded-lg px-2 text-sm font-medium text-danger-600 underline focus-visible:outline-2 focus-visible:outline-primary-500"
                    >
                        {t('report')}
                    </button>
                ) : null}
            </>
        );
    };

    return (
        <div className="fixed inset-0 z-30 flex flex-col overflow-hidden bg-gray-25 laptop:relative laptop:inset-auto laptop:z-0 laptop:mx-auto laptop:h-[calc(100dvh-4.5rem)] laptop:w-full laptop:max-w-2xl laptop:rounded-2xl laptop:border laptop:border-gray-200">
            <header className="flex shrink-0 items-center gap-2 border-b border-gray-200 bg-white px-2 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
                <Link href={Routes.Espace.messages} aria-label={tCommon('back')} className={roundButton}>
                    <Icon name={IconComponentsEnum.arrowLeft} size={ESize.md} color="text-gray-700" className="rtl:rotate-180" />
                </Link>
                {data ? (
                    <>
                        <EspaceStoryAvatar group={{ kind: 'student', name: data.name, imageUrl: data.imageUrl }} size="sm" />
                        <h1 className="min-w-0 flex-1 truncate text-base font-semibold text-gray-900">
                            <bdi>{data.name}</bdi>
                        </h1>
                        <button
                            type="button"
                            id="chat-menu"
                            aria-label={t('menu')}
                            onClick={() => setPanel({ kind: 'menu' })}
                            className={roundButton}
                        >
                            <Icon name={IconComponentsEnum.moreHorizontal} size={ESize.md} color="text-gray-700" />
                        </button>
                    </>
                ) : null}
            </header>

            {!data ? (
                <div className="p-4">
                    {error ? (
                        <ErrorState
                            message={gone ? t('errors.gone') : undefined}
                            onRetry={gone ? undefined : () => void refetch()}
                        />
                    ) : (
                        <Skeleton className="h-24 w-2/3 rounded-2xl" />
                    )}
                </div>
            ) : (
                <>
                    {/* Reversed, so it opens at the newest message and stays there as others arrive. */}
                    <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain px-3 py-4">
                        <div>
                            {hasMore ? (
                                <div className="mb-3 flex justify-center">
                                    <Button
                                        id="chat-older"
                                        type={EButtonType.tertiary}
                                        text={t('older')}
                                        isLoading={loadOlder.isPending}
                                        loadingText={tCommon('loading')}
                                        disabled={loadOlder.isPending}
                                        onClick={() => loadOlder.mutate()}
                                        className="min-h-11"
                                    />
                                </div>
                            ) : null}
                            <ol className="flex flex-col gap-1.5" aria-live="polite">
                                {messages.map((message, index) => (
                                    <li key={message.id} className="flex flex-col">
                                        {index === 0 || day(messages[index - 1].sentAt) !== day(message.sentAt) ? (
                                            <p className="my-2 text-center text-xs text-gray-500">{day(message.sentAt)}</p>
                                        ) : null}
                                        {bubble(message)}
                                    </li>
                                ))}
                            </ol>
                        </div>
                    </div>

                    <footer className="shrink-0 border-t border-gray-200 bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                        {data.state === 'request' ? (
                            <>
                                <p className="mb-3 text-center text-sm text-gray-700">
                                    {t('requestQuestion', { name: data.name })}
                                </p>
                                <div className="grid grid-cols-2 gap-3">
                                    <Button
                                        id="chat-decline"
                                        type={EButtonType.secondary}
                                        text={t('decline')}
                                        disabled={act.isPending}
                                        isLoading={busyWith('decline')}
                                        loadingText={tCommon('processing')}
                                        onClick={() => act.mutate({ run: () => declineRequest(id), leave: true, target: 'decline' })}
                                        className="min-h-11 justify-center"
                                    />
                                    <Button
                                        id="chat-accept"
                                        type={EButtonType.primary}
                                        text={t('accept')}
                                        disabled={act.isPending}
                                        isLoading={busyWith('accept')}
                                        loadingText={tCommon('processing')}
                                        onClick={() => act.mutate({ run: () => acceptRequest(id), leave: false, target: 'accept' })}
                                        className="min-h-11 justify-center"
                                    />
                                </div>
                            </>
                        ) : data.cannotWrite || data.state === 'waiting' ? (
                            <p className="py-2 text-center text-sm text-gray-600">
                                {data.cannotWrite
                                    ? t(`errors.${data.cannotWrite}`)
                                    : t('waitingLong', { name: data.name })}
                            </p>
                        ) : (
                            <form
                                className="flex items-end gap-2"
                                onSubmit={(event) => {
                                    event.preventDefault();
                                    submit();
                                }}
                            >
                                <textarea
                                    id="chat-text"
                                    rows={1}
                                    dir="auto"
                                    maxLength={MESSAGE_MAX}
                                    value={text}
                                    aria-label={t('writeTo', { name: data.name })}
                                    placeholder={t('placeholder')}
                                    onChange={(event) => setText(event.target.value)}
                                    onKeyDown={(event) => {
                                        // On a computer Enter sends; on a phone it is the only way to start a new line.
                                        if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
                                        if (!window.matchMedia('(pointer: fine)').matches) return;
                                        event.preventDefault();
                                        submit();
                                    }}
                                    className="field-sizing-content max-h-32 min-h-11 min-w-0 flex-1 resize-none rounded-2xl border border-gray-300 bg-white px-3 py-2.5 text-base text-gray-900 placeholder:text-gray-500 focus-visible:border-primary-500 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary-500"
                                />
                                <button
                                    type="submit"
                                    id="chat-send"
                                    aria-label={t('send')}
                                    disabled={!text.trim() || send.isPending}
                                    aria-busy={send.isPending || undefined}
                                    className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary-500 hover:bg-primary-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 disabled:cursor-default disabled:opacity-40"
                                >
                                    {send.isPending ? (
                                        <Spinner size={ESize.md} color="text-white" />
                                    ) : (
                                        <Icon name={IconComponentsEnum.arrowUp} size={ESize.md} color="text-white" />
                                    )}
                                </button>
                            </form>
                        )}
                    </footer>
                </>
            )}

            {panel?.kind === 'menu' && data ? (
                <EspaceSheet title={data.name} onClose={() => setPanel(null)}>
                    <button
                        type="button"
                        id="chat-block"
                        onClick={() => setPanel({ kind: 'block' })}
                        className={twMerge(sheetRowClass, 'mt-2')}
                    >
                        {t('block', { name: data.name })}
                    </button>
                    <p className="px-3 py-2 text-sm text-gray-600">{t('reportHow')}</p>
                </EspaceSheet>
            ) : null}
            {panel?.kind === 'report' ? (
                <EspaceSheet title={t('report')} onClose={() => setPanel(null)}>
                    <p className="mt-1 text-sm text-gray-600">{t('reportBody')}</p>
                    <div className="mt-2">
                        {MESSAGE_REASONS.map((reason) => (
                            <button
                                key={reason}
                                type="button"
                                id={`chat-report-${reason}`}
                                disabled={act.isPending}
                                onClick={() =>
                                    act.mutate({
                                        run: () => reportMessage(id, panel.messageId, reason),
                                        done: t('reported'),
                                        leave: true,
                                        target: reason,
                                    })
                                }
                                className={sheetRowClass}
                            >
                                {tStories(`reason.${reason}`)}
                                {busyWith(reason) ? <Spinner size={ESize.sm} color="text-primary-500" className="ms-auto" /> : null}
                            </button>
                        ))}
                    </div>
                </EspaceSheet>
            ) : null}
            {panel?.kind === 'block' && data ? (
                <ConfirmationModal
                    overlay
                    danger
                    title={t('blockTitle', { name: data.name })}
                    description={t('blockBody')}
                    submitBtnText={t('blockSubmit')}
                    isLoading={act.isPending}
                    onCancel={() => setPanel(null)}
                    onSubmit={() =>
                        act.mutate({
                            run: () => blockPerson(id),
                            done: t('blocked', { name: data.name }),
                            leave: true,
                            target: 'block',
                        })
                    }
                />
            ) : null}
        </div>
    );
}
