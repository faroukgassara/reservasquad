'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Icon from '@/components/Primitives/Icon/Icon';
import { ESize, IconComponentsEnum } from '@/Enum/Enum';
import { Link } from '@/i18n/navigation';
import { fetchUnreadMessages, MESSAGES_QUERY_KEY } from '@/lib/message-api';
import { pollEvery } from '@/lib/notification-socket';
import { Routes } from '@/lib/routes';

/** Conversations with something new; 0 while unknown. */
export function useUnreadMessages(): number {
    const { data } = useQuery({
        queryKey: [...MESSAGES_QUERY_KEY, 'unread'],
        queryFn: fetchUnreadMessages,
        refetchInterval: pollEvery(120_000, 30_000),
        retry: false,
    });
    return data?.count ?? 0;
}

export function UnreadBadge({ count, className = '' }: Readonly<{ count: number; className?: string }>) {
    if (count === 0) return null;
    return (
        <span
            aria-hidden
            className={`flex h-5 min-w-5 items-center justify-center rounded-full bg-accent-500 px-1 text-xs font-semibold tabular-nums text-[#fff] ${className}`}
        >
            {count > 9 ? '9+' : count}
        </span>
    );
}

/** Beside the greeting on a phone, where the bottom bar has no room for it. The side menu has its own link. */
export default function EspaceMessagesLink() {
    const t = useTranslations('espace.messages');
    const unread = useUnreadMessages();
    return (
        <Link
            href={Routes.Espace.messages}
            id="espace-messages-link"
            aria-label={unread > 0 ? t('linkUnread', { count: unread }) : t('title')}
            className="relative flex size-11 shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-white transition-colors hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 laptop:hidden"
        >
            <Icon name={IconComponentsEnum.message} size={ESize.md} color="text-gray-700" />
            <UnreadBadge count={unread} className="absolute -end-1 -top-1 ring-2 ring-white" />
        </Link>
    );
}
