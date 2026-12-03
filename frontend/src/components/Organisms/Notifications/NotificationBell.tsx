'use client';

import { useEffect, useRef, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import Div from '@/components/Primitives/Div/Div';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import { ESize, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { useNotificationText } from '@/hooks/useNotificationText';
import {
    fetchNotifications,
    markAllNotificationsRead,
    markNotificationRead,
    type AppNotification,
} from '@/lib/notification-api';
import { formatDateTimeNumeric } from '@/lib/date-utils';

const STAFF_ROLES = new Set(['ADMIN', 'USER']);

function formatWhen(iso: string): string {
    return formatDateTimeNumeric(iso);
}

export default function NotificationBell() {
    const t = useTranslations('notifications');
    const { data: session } = useSession();
    const isStaff = STAFF_ROLES.has(session?.user?.role ?? '');
    const queryClient = useQueryClient();
    const toText = useNotificationText();
    const [open, setOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    const { data, isLoading } = useQuery({
        queryKey: ['notifications'],
        queryFn: () => fetchNotifications(1, 15),
        enabled: isStaff,
        // Socket toasts can miss on reconnect / multi-instance; poll while the tab is open.
        refetchInterval: (query) => (query.state.dataUpdatedAt && document.visibilityState === 'hidden' ? false : 20_000),
        refetchOnWindowFocus: true,
    });

    const refresh = () => void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    const readOne = useMutation({ mutationFn: markNotificationRead, onSuccess: refresh });
    const readAll = useMutation({ mutationFn: markAllNotificationsRead, onSuccess: refresh });

    useEffect(() => {
        if (!open) return;
        const onPointerDown = (event: MouseEvent) => {
            if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setOpen(false);
        };
        document.addEventListener('mousedown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('mousedown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [open]);

    if (!isStaff) return null;

    const unread = data?.meta.unread ?? 0;
    const items = data?.data ?? [];

    const renderItem = (notification: AppNotification) => {
        const { title, body } = toText(notification);
        const isUnread = !notification.readAt;
        return (
            <li key={notification.id}>
                <button
                    type="button"
                    onClick={() => isUnread && readOne.mutate(notification.id)}
                    className={twMerge(
                        'flex w-full cursor-default items-start gap-3 px-4 py-3 text-start transition-colors hover:bg-gray-50',
                        isUnread && 'cursor-pointer bg-primary-25',
                    )}
                >
                    <span
                        className={twMerge('mt-1.5 size-2 shrink-0 rounded-full', isUnread ? 'bg-primary-500' : 'bg-transparent')}
                    />
                    <Div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="line-clamp-2 font-semibold">
                            {title}
                        </Label>
                        {body ? (
                            <Label variant={EVariantLabel.caption} color="text-gray-600" className="line-clamp-2">
                                {body}
                            </Label>
                        ) : null}
                        <Label variant={EVariantLabel.caption} color="text-gray-400">
                            {formatWhen(notification.createdAt)}
                        </Label>
                    </Div>
                </button>
            </li>
        );
    };

    return (
        <div ref={containerRef} className="relative shrink-0">
            <button
                type="button"
                id="notification-bell"
                aria-label={unread > 0 ? t('bellUnread', { count: unread }) : t('bell')}
                aria-haspopup="dialog"
                aria-expanded={open}
                onClick={() => setOpen((value) => !value)}
                className="relative flex size-11 cursor-pointer items-center justify-center rounded-xl border border-gray-200 bg-white transition-colors hover:bg-gray-50 sm:size-10"
            >
                <Icon name={IconComponentsEnum.bell} size={ESize.sm} color="text-gray-700" />
                {unread > 0 ? (
                    <span className="absolute -end-1 -top-1 z-10 flex min-w-5 items-center justify-center rounded-full bg-accent-500 px-1 ring-2 ring-white">
                        <Label variant={EVariantLabel.caption} color="text-white" className="font-semibold tabular-nums">
                            {unread > 99 ? '99+' : unread}
                        </Label>
                    </span>
                ) : null}
            </button>

            {open ? (
                <div
                    role="dialog"
                    aria-label={t('title')}
                    className={twMerge(
                        // Mobile: pin to the viewport so the panel never clips past the left/right edges
                        // (absolute end-0 under a mid-header bell overflows left on narrow screens).
                        'fixed inset-x-3 z-50 max-h-[min(24rem,calc(100dvh-5.5rem))] overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg',
                        'top-[calc(env(safe-area-inset-top)+4.25rem)]',
                        // Desktop / tablet: classic dropdown under the bell.
                        'sm:absolute sm:inset-x-auto sm:end-0 sm:top-full sm:mt-2 sm:w-96 sm:max-h-none',
                    )}
                >
                    <Div className="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-3">
                        <Label variant={EVariantLabel.h6} color="text-gray-900" className="min-w-0 truncate">
                            {t('title')}
                        </Label>
                        {unread > 0 ? (
                            <button
                                type="button"
                                onClick={() => readAll.mutate()}
                                className="min-h-11 shrink-0 cursor-pointer rounded-md px-2 transition-colors hover:bg-gray-50 sm:min-h-0 sm:py-1"
                            >
                                <Label variant={EVariantLabel.caption} color="text-primary-600" className="font-semibold">
                                    {t('markAllRead')}
                                </Label>
                            </button>
                        ) : null}
                    </Div>
                    <Div className="max-h-96 overflow-y-auto">
                        {isLoading ? (
                            <Div className="flex justify-center py-8">
                                <Spinner color="text-primary-500" size={ESize.md} />
                            </Div>
                        ) : items.length === 0 ? (
                            <Div className="px-4 py-8 text-center">
                                <Label variant={EVariantLabel.bodySmall} color="text-gray-500">
                                    {t('empty')}
                                </Label>
                            </Div>
                        ) : (
                            <ul className="divide-y divide-gray-100">{items.map(renderItem)}</ul>
                        )}
                    </Div>
                </div>
            ) : null}
        </div>
    );
}
