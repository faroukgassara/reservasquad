'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import { UnreadBadge } from '@/components/Organisms/Espace/EspaceMessagesLink';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import EspacePageHeader from '@/components/Organisms/Espace/EspacePageHeader';
import EspaceStoryAvatar from '@/components/Organisms/Espace/EspaceStoryAvatar';
import { storyAge } from '@/components/Organisms/Stories/storyText';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import Skeleton from '@/components/Primitives/Skeleton/Skeleton';
import Toggle from '@/components/Primitives/Toggle/Toggle';
import { useToast } from '@/contexts/ToastContext';
import { ESize, EToastType } from '@/Enum/Enum';
import { Link } from '@/i18n/navigation';
import {
    fetchMessages,
    messageErrorKey,
    MESSAGES_QUERY_KEY,
    setAcceptsMessages,
    unblockPerson,
    type Conversation,
} from '@/lib/message-api';
import { pollEvery } from '@/lib/notification-socket';
import { Routes } from '@/lib/routes';

export default function EspaceMessagesPage() {
    const t = useTranslations('espace.messages');
    const tCommon = useTranslations('common');
    const locale = useLocale();
    const queryClient = useQueryClient();
    const { openToast } = useToast();
    const { data, dataUpdatedAt, isError, refetch } = useQuery({
        queryKey: [...MESSAGES_QUERY_KEY, 'inbox'],
        queryFn: fetchMessages,
        refetchInterval: pollEvery(60_000, 10_000),
    });
    const change = useMutation({
        mutationFn: ({ run }: { run: () => Promise<unknown>; target: string }) => run(),
        onError: (error) => openToast(tCommon('error'), t(messageErrorKey(error)), { type: EToastType.ERROR }),
        onSettled: () => queryClient.invalidateQueries({ queryKey: MESSAGES_QUERY_KEY }),
    });

    const busyWith = (target: string) => change.isPending && change.variables.target === target;

    const row = (conversation: Conversation) => (
        <li key={conversation.id}>
            <Link
                href={Routes.Espace.conversation(conversation.id)}
                className="flex min-h-18 items-center gap-3 px-4 py-3 transition-colors hover:bg-gray-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-500"
            >
                <EspaceStoryAvatar group={{ kind: 'student', name: conversation.name, imageUrl: conversation.imageUrl }} />
                <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                        {/* Its own direction, so a long Latin name is cut at its end in Arabic too. */}
                        <span dir="auto" className="min-w-0 truncate text-sm font-semibold text-gray-900">
                            {conversation.name}
                        </span>
                        <span className="shrink-0 text-xs text-gray-500">
                            {storyAge(conversation.lastMessageAt, dataUpdatedAt, locale)}
                        </span>
                    </span>
                    <span
                        className={twMerge(
                            'flex gap-1 text-sm text-gray-600',
                            conversation.unread > 0 && 'font-semibold text-gray-900',
                        )}
                    >
                        {conversation.state === 'waiting' ? (
                            t('waitingShort')
                        ) : (
                            <>
                                {conversation.lastMine ? <span className="shrink-0">{t('you')}</span> : null}
                                <span dir="auto" className="min-w-0 truncate">
                                    {conversation.lastText}
                                </span>
                            </>
                        )}
                    </span>
                </span>
                <UnreadBadge count={conversation.unread} className="shrink-0" />
                {conversation.unread > 0 ? (
                    <span className="sr-only">{t('newMessages', { count: conversation.unread })}</span>
                ) : null}
            </Link>
        </li>
    );
    const group = (title: string, list: Conversation[]) =>
        list.length > 0 ? (
            <section>
                <h2 className="mb-2 text-sm font-semibold text-gray-700">{title}</h2>
                <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white">
                    {list.map(row)}
                </ul>
            </section>
        ) : null;

    const requests = data?.conversations.filter(({ state }) => state === 'request') ?? [];
    const others = data?.conversations.filter(({ state }) => state !== 'request') ?? [];

    return (
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
            <EspacePageHeader title={t('title')} />
            {!data ? (
                isError ? (
                    <ErrorState onRetry={() => void refetch()} />
                ) : (
                    <Skeleton className="h-40 w-full rounded-2xl" />
                )
            ) : (
                <>
                    {!data.open || data.stopped ? (
                        <p className="rounded-2xl border border-gray-200 bg-gray-100 p-4 text-sm text-gray-900">
                            {t(data.open ? 'errors.stopped' : 'errors.closed')}
                        </p>
                    ) : null}
                    {data.conversations.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-8 text-center">
                            <p className="text-sm font-semibold text-gray-900">{t('emptyTitle')}</p>
                            <p className="mt-1 text-sm text-gray-600">{t('emptyBody')}</p>
                        </div>
                    ) : null}
                    {group(t('requests', { count: requests.length }), requests)}
                    {group(t('conversations'), others)}

                    <div className="flex items-center justify-between gap-4 rounded-2xl border border-gray-200 bg-white p-4">
                        <div className="min-w-0">
                            <p className="text-sm font-semibold text-gray-900">{t('accepts')}</p>
                            <p className="text-sm text-gray-600">{t('acceptsHint')}</p>
                        </div>
                        <Toggle
                            key={String(data.accepts)}
                            id="messages-accepts"
                            label={t('accepts')}
                            checked={data.accepts}
                            disabled={change.isPending}
                            isLoading={busyWith('accepts')}
                            onChange={(value) => change.mutate({ run: () => setAcceptsMessages(value), target: 'accepts' })}
                        />
                    </div>
                    {data.blocked.length > 0 ? (
                        <section>
                            <h2 className="mb-2 text-sm font-semibold text-gray-700">{t('blockedPeople')}</h2>
                            <ul className="divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white">
                                {data.blocked.map(({ id, name }) => (
                                    <li key={id} className="flex items-center justify-between gap-3 px-4 py-2">
                                        <span className="min-w-0 truncate text-sm text-gray-900">
                                            <bdi>{name}</bdi>
                                        </span>
                                        <button
                                            type="button"
                                            id={`messages-unblock-${id}`}
                                            disabled={change.isPending}
                                            aria-busy={busyWith(id) || undefined}
                                            onClick={() => change.mutate({ run: () => unblockPerson(id), target: id })}
                                            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 disabled:opacity-60 cursor-pointer rounded-lg px-2 text-sm font-semibold text-primary-600 hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-primary-500"
                                        >
                                            {busyWith(id) ? <Spinner size={ESize.xs} color="text-primary-600" /> : null}
                                            {t('unblock')}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    ) : null}
                    <p className="text-xs text-gray-500">{t('privacy')}</p>
                </>
            )}
        </div>
    );
}
