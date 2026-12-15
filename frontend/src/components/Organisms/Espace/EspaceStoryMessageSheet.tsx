'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Button from '@/components/Primitives/Button/Button';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import Skeleton from '@/components/Primitives/Skeleton/Skeleton';
import { useToast } from '@/contexts/ToastContext';
import { EButtonType, EToastType } from '@/Enum/Enum';
import { Link } from '@/i18n/navigation';
import { checkStoryReply, MESSAGE_MAX, MESSAGES_QUERY_KEY, messageErrorKey, replyToStory } from '@/lib/message-api';
import { Routes } from '@/lib/routes';
import EspaceSheet from './EspaceSheet';

interface IEspaceStoryMessageSheet {
    storyId: string;
    name: string;
    onClose: () => void;
}

/** Writes to the author of the story on screen. */
export default function EspaceStoryMessageSheet({ storyId, name, onClose }: Readonly<IEspaceStoryMessageSheet>) {
    const t = useTranslations('espace.messages');
    const tCommon = useTranslations('common');
    const { openToast } = useToast();
    const queryClient = useQueryClient();
    const [text, setText] = useState('');
    const { data, isError, refetch } = useQuery({
        queryKey: [...MESSAGES_QUERY_KEY, 'check', storyId],
        queryFn: () => checkStoryReply(storyId),
        gcTime: 0,
        retry: false,
    });
    const send = useMutation({
        mutationFn: () => replyToStory(storyId, text),
        onSuccess: () => {
            openToast(tCommon('success'), data?.isNew ? t('requestSent', { name }) : t('sent'), { type: EToastType.SUCCESS });
            void queryClient.invalidateQueries({ queryKey: MESSAGES_QUERY_KEY });
            onClose();
        },
        onError: (error) => openToast(tCommon('error'), t(messageErrorKey(error)), { type: EToastType.ERROR }),
    });

    return (
        <EspaceSheet title={t('writeTo', { name })} onClose={onClose}>
            {isError ? (
                <ErrorState onRetry={() => void refetch()} />
            ) : !data ? (
                <Skeleton className="mt-3 h-24 w-full rounded-xl" />
            ) : data.state !== 'ready' ? (
                <div className="py-3">
                    <p className="text-sm text-gray-700">{t(`errors.${data.state}`)}</p>
                    {data.state === 'off' || data.conversationId ? (
                        <Link
                            href={data.state === 'off' ? Routes.Espace.messages : Routes.Espace.conversation(data.conversationId ?? '')}
                            id="story-message-open"
                            onClick={onClose}
                            className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-primary-600 underline focus-visible:outline-2 focus-visible:outline-primary-500"
                        >
                            {data.state === 'off' ? t('openSettings') : t('openConversation')}
                        </Link>
                    ) : null}
                </div>
            ) : (
                <form
                    className="mt-3"
                    onSubmit={(event) => {
                        event.preventDefault();
                        if (text.trim() && !send.isPending) send.mutate();
                    }}
                >
                    <textarea
                        id="story-message-text"
                        rows={3}
                        dir="auto"
                        maxLength={MESSAGE_MAX}
                        value={text}
                        aria-label={t('writeTo', { name })}
                        placeholder={t('placeholder')}
                        onChange={(event) => setText(event.target.value)}
                        className="w-full resize-none rounded-xl border border-gray-300 bg-white px-3 py-2 text-base text-gray-900 placeholder:text-gray-500 focus-visible:border-primary-500 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary-500"
                    />
                    {data.isNew ? <p className="mt-1 text-xs text-gray-600">{t('firstMessageHint', { name })}</p> : null}
                    <Button
                        id="story-message-send"
                        type={EButtonType.primary}
                        text={t('send')}
                        isLoading={send.isPending}
                        loadingText={tCommon('sending')}
                        disabled={send.isPending || !text.trim()}
                        onClick={() => send.mutate()}
                        className="mt-3 min-h-11 w-full justify-center"
                    />
                </form>
            )}
        </EspaceSheet>
    );
}
