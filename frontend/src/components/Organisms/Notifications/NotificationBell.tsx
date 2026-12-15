'use client';

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useSession } from 'next-auth/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import { useToast } from '@/contexts/ToastContext';
import Div from '@/components/Primitives/Div/Div';
import Tooltip from '@/components/Primitives/Tooltip/Tooltip';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import { ESize, EToastType, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { useNotificationInbox } from '@/hooks/useNotificationInbox';
import { useNotificationText } from '@/hooks/useNotificationText';
import {
    fetchNotifications,
    markAllNotificationsRead,
    markNotificationRead,
    type AppNotification,
} from '@/lib/notification-api';
import { formatDateTimeNumeric } from '@/lib/date-utils';
import { useRouter } from '@/i18n/navigation';
import { Routes } from '@/lib/routes';

const STAFF_ROLES = new Set(['ADMIN', 'USER']);
const PANEL_WIDTH = 384; // sm:w-96
const PANEL_GAP = 8;
const QUERY_KEY = ['notifications'] as const;
const PAGE_SIZE = 20;

function formatWhen(iso: string): string {
    return formatDateTimeNumeric(iso);
}

/** The screen a staff notification is about, when it names one. */
function notificationHref({ type, data }: AppNotification): string | null {
    if (type === 'STUDENT_FEEDBACK_SUBMITTED') return Routes.Feedback.index;
    if (type === 'STUDENT_STORY_REPORTED') {
        return `${Routes.StudentSpace.stories}?show=${data?.message === true ? 'messages' : 'reported'}`;
    }
    if (type === 'STUDENT_ROOM_BOOKED') return Routes.Reservations.index;
    if (type === 'PROFESSOR_RESERVATION_CREATED') {
        return data?.professorId ? Routes.Professors.show(data.professorId) : Routes.Reservations.index;
    }
    if (data?.subscriptionId) return Routes.Pos.subscription(data.subscriptionId);
    if (data?.saleOrderId) return Routes.Pos.sale(data.saleOrderId);
    return data?.clientId ? Routes.Pos.client(data.clientId) : null;
}

export default function NotificationBell() {
    const t = useTranslations('notifications');
    const router = useRouter();
    const { data: session } = useSession();
    const isStaff = STAFF_ROLES.has(session?.user?.role ?? '');
    const queryClient = useQueryClient();
    const toText = useNotificationText();
    const tCommon = useTranslations('common');
    const { openToast } = useToast();
    const [open, setOpen] = useState(false);
    const [panelStyle, setPanelStyle] = useState<CSSProperties>({});
    const buttonRef = useRef<HTMLButtonElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);

    const { items, unread, isLoading, isError, refetch, isFetchingMore, onScroll } = useNotificationInbox<AppNotification>({
        queryKey: QUERY_KEY,
        fetchPage: (page) => fetchNotifications(page, PAGE_SIZE),
        open,
        enabled: isStaff,
        pollMs: 20_000,
    });

    const refresh = () => queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    const readOne = useMutation({ mutationFn: markNotificationRead, onSuccess: refresh });
    const readAll = useMutation({
        mutationFn: markAllNotificationsRead,
        onSuccess: refresh,
        onError: (error: Error) => openToast(tCommon('error'), error.message, { type: EToastType.ERROR }),
    });

    const placePanel = () => {
        const button = buttonRef.current;
        if (!button) return;
        const rect = button.getBoundingClientRect();
        const viewportWidth = window.innerWidth;
        const margin = 12;
        const width = Math.min(PANEL_WIDTH, viewportWidth - margin * 2);
        // Prefer aligning the panel's end edge with the bell; clamp into the viewport.
        let left = rect.right - width;
        left = Math.min(Math.max(left, margin), viewportWidth - width - margin);
        const top = rect.bottom + PANEL_GAP;
        setPanelStyle({
            position: 'fixed',
            top,
            left,
            width,
            zIndex: 60,
        });
    };

    useLayoutEffect(() => {
        if (!open) return;
        placePanel();
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const onPointerDown = (event: MouseEvent) => {
            const target = event.target as Node;
            if (buttonRef.current?.contains(target) || panelRef.current?.contains(target)) return;
            setOpen(false);
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setOpen(false);
        };
        const onReposition = () => placePanel();
        document.addEventListener('mousedown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        window.addEventListener('resize', onReposition);
        window.addEventListener('scroll', onReposition, true);
        return () => {
            document.removeEventListener('mousedown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('resize', onReposition);
            window.removeEventListener('scroll', onReposition, true);
        };
    }, [open]);

    if (!isStaff) return null;

    const renderItem = (notification: AppNotification) => {
        const { title, body } = toText(notification);
        const isUnread = !notification.readAt;
        const href = notificationHref(notification);
        return (
            <li key={notification.id}>
                <button
                    type="button"
                    onClick={() => {
                        if (isUnread) readOne.mutate(notification.id);
                        if (!href) return;
                        setOpen(false);
                        router.push(href);
                    }}
                    className={twMerge(
                        'flex w-full cursor-default items-start gap-3 px-4 py-3 text-start transition-colors hover:bg-gray-50',
                        isUnread && 'bg-primary-25',
                        (isUnread || href) && 'cursor-pointer',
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

    const panel =
        open && typeof document !== 'undefined'
            ? createPortal(
                  <div
                      ref={panelRef}
                      role="dialog"
                      aria-label={t('title')}
                      style={panelStyle}
                      className="flex max-h-[min(24rem,calc(100dvh-5.5rem))] flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg"
                  >
                      <Div className="flex shrink-0 items-center justify-between gap-3 border-b border-gray-100 px-4 py-3">
                          <Label variant={EVariantLabel.h6} color="text-gray-900" className="min-w-0 truncate">
                              {t('title')}
                          </Label>
                          {unread > 0 ? (
                              <button
                                  type="button"
                                  disabled={readAll.isPending}
                                  aria-busy={readAll.isPending || undefined}
                                  onClick={() => readAll.mutate()}
                                  className="flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2 transition-colors hover:bg-gray-50 disabled:cursor-default disabled:opacity-60 sm:min-h-0 sm:py-1"
                              >
                                  {readAll.isPending ? <Spinner size={ESize.xs} color="text-primary-600" /> : null}
                                  <Label variant={EVariantLabel.caption} color="text-primary-600" className="font-semibold">
                                      {t('markAllRead')}
                                  </Label>
                              </button>
                          ) : null}
                      </Div>
                      <div onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto">
                          {isLoading ? (
                              <Div className="flex justify-center py-8">
                                  <Spinner color="text-primary-500" size={ESize.md} />
                              </Div>
                          ) : isError && items.length === 0 ? (
                              <Div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
                                  <Label variant={EVariantLabel.bodySmall} color="text-gray-500">
                                      {t('loadFailed')}
                                  </Label>
                                  <button
                                      type="button"
                                      onClick={() => void refetch()}
                                      className="min-h-11 cursor-pointer rounded-md px-3 hover:bg-gray-50"
                                  >
                                      <Label variant={EVariantLabel.caption} color="text-primary-600" className="font-semibold">
                                          {t('retry')}
                                      </Label>
                                  </button>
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
                          {isFetchingMore ? (
                              <Div className="flex justify-center py-3">
                                  <Spinner color="text-primary-500" size={ESize.sm} />
                              </Div>
                          ) : null}
                      </div>
                  </div>,
                  document.body,
              )
            : null;

    return (
        <div className="relative shrink-0">
            <Tooltip content={t('bell')} placement="bottom">
                <button
                    ref={buttonRef}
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
            </Tooltip>
            {panel}
        </div>
    );
}
