'use client';

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import Div from '@/components/Primitives/Div/Div';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import { ESize, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { useNotificationInbox } from '@/hooks/useNotificationInbox';
import { formatDateTimeNumeric } from '@/lib/date-utils';
import { useRouter } from '@/i18n/navigation';
import {
    fetchStudentNotifications,
    markAllStudentNotificationsRead,
    markStudentNotificationRead,
    type StudentNotification,
} from '@/lib/student-notification-api';

const PANEL_WIDTH = 360;
const PANEL_GAP = 8;
const QUERY_KEY = ['espace-notifications'] as const;
const PAGE_SIZE = 20;

type Tone = 'default' | 'onDark';

interface EspaceNotificationBellProps {
    /** Side rail sits on navy — use light icon/badge contrast. */
    tone?: Tone;
}

function deepLink(notification: StudentNotification): string | null {
    const url = notification.data?.url;
    if (!url || typeof url !== 'string') return null;
    if (!url.startsWith('/espace')) return null;
    return url;
}

export default function EspaceNotificationBell({ tone = 'default' }: Readonly<EspaceNotificationBellProps>) {
    const t = useTranslations('espace.inbox');
    const router = useRouter();
    const queryClient = useQueryClient();
    const [open, setOpen] = useState(false);
    const [panelStyle, setPanelStyle] = useState<CSSProperties>({});
    const buttonRef = useRef<HTMLButtonElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);

    const { items, unread, isLoading, isError, refetch, isFetching, isFetchingMore, onScroll } =
        useNotificationInbox<StudentNotification>({
            queryKey: QUERY_KEY,
            fetchPage: (page) => fetchStudentNotifications(page, PAGE_SIZE),
            open,
            pollMs: 30_000,
            staleTime: 15_000,
        });

    const refresh = () => void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    const readOne = useMutation({ mutationFn: markStudentNotificationRead, onSuccess: refresh });
    const readAll = useMutation({ mutationFn: markAllStudentNotificationsRead, onSuccess: refresh });

    const placePanel = () => {
        const button = buttonRef.current;
        if (!button) return;
        const rect = button.getBoundingClientRect();
        const viewportWidth = window.innerWidth;
        const viewportHeight = window.innerHeight;
        const margin = 12;
        const width = Math.min(PANEL_WIDTH, viewportWidth - margin * 2);
        // Prefer aligning the panel under/over the bell; clamp into the viewport.
        let left = rect.right - width;
        left = Math.min(Math.max(left, margin), viewportWidth - width - margin);

        const spaceBelow = viewportHeight - rect.bottom - margin;
        const spaceAbove = rect.top - margin;
        // Side-nav bell sits near the bottom — open upward when that fits better.
        const openUp = spaceBelow < 20 * 16 && spaceAbove > spaceBelow;
        const available = Math.max(0, openUp ? spaceAbove - PANEL_GAP : spaceBelow - PANEL_GAP);
        const maxHeight = Math.min(24 * 16, available);

        if (openUp) {
            setPanelStyle({
                position: 'fixed',
                bottom: viewportHeight - rect.top + PANEL_GAP,
                left,
                width,
                maxHeight,
                zIndex: 60,
            });
        } else {
            setPanelStyle({
                position: 'fixed',
                top: rect.bottom + PANEL_GAP,
                left,
                width,
                maxHeight,
                zIndex: 60,
            });
        }
    };

    useLayoutEffect(() => {
        if (!open) return;
        placePanel();
        void refetch();
    }, [open, refetch]);

    useLayoutEffect(() => {
        if (!open) return;
        placePanel();
    }, [open, items.length, isLoading, isFetching, isError]);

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

    const onItemClick = (notification: StudentNotification) => {
        if (!notification.readAt) readOne.mutate(notification.id);
        const href = deepLink(notification);
        setOpen(false);
        if (href) router.push(href);
    };

    const onDark = tone === 'onDark';
    const buttonClass = onDark
        ? 'relative flex size-10 cursor-pointer items-center justify-center rounded-xl border border-white/20 bg-white/10 transition-colors hover:bg-white/16'
        : 'relative flex size-11 cursor-pointer items-center justify-center rounded-xl border border-gray-200 bg-white transition-colors hover:bg-gray-50 sm:size-10';

    const panel =
        open && typeof document !== 'undefined'
            ? createPortal(
                  <div
                      ref={panelRef}
                      role="dialog"
                      aria-label={t('title')}
                      style={panelStyle}
                      className="flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg"
                  >
                      <Div className="flex shrink-0 items-center justify-between gap-3 border-b border-gray-100 px-4 py-3">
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
                      <div onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto">
                          {isLoading || (isFetching && items.length === 0) ? (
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
                                      className="cursor-pointer rounded-md px-2 py-1 hover:bg-gray-50"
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
                              <ul className="divide-y divide-gray-100">
                                  {items.map((notification) => {
                                      const isUnread = !notification.readAt;
                                      return (
                                          <li key={notification.id}>
                                              <button
                                                  type="button"
                                                  onClick={() => onItemClick(notification)}
                                                  className={twMerge(
                                                      'flex w-full items-start gap-3 px-4 py-3 text-start transition-colors hover:bg-gray-50',
                                                      isUnread && 'bg-primary-25',
                                                  )}
                                              >
                                                  <span
                                                      className={twMerge(
                                                          'mt-1.5 size-2 shrink-0 rounded-full',
                                                          isUnread ? 'bg-primary-500' : 'bg-transparent',
                                                      )}
                                                  />
                                                  <Div className="flex min-w-0 flex-1 flex-col gap-0.5">
                                                      <Label
                                                          variant={EVariantLabel.bodySmall}
                                                          color="text-gray-900"
                                                          className="line-clamp-2 font-semibold"
                                                      >
                                                          {notification.title}
                                                      </Label>
                                                      {notification.body ? (
                                                          <Label
                                                              variant={EVariantLabel.caption}
                                                              color="text-gray-600"
                                                              className="line-clamp-2"
                                                          >
                                                              {notification.body}
                                                          </Label>
                                                      ) : null}
                                                      <Label variant={EVariantLabel.caption} color="text-gray-400">
                                                          {formatDateTimeNumeric(notification.createdAt)}
                                                      </Label>
                                                  </Div>
                                              </button>
                                          </li>
                                      );
                                  })}
                              </ul>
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
            <button
                ref={buttonRef}
                type="button"
                aria-label={unread > 0 ? t('bellUnread', { count: unread }) : t('bell')}
                aria-haspopup="dialog"
                aria-expanded={open}
                onClick={() => setOpen((value) => !value)}
                className={buttonClass}
            >
                <Icon
                    name={IconComponentsEnum.bell}
                    size={ESize.sm}
                    color={onDark ? 'text-white' : 'text-gray-700'}
                />
                {unread > 0 ? (
                    <span
                        className={twMerge(
                            'absolute -end-1 -top-1 z-10 flex min-w-5 items-center justify-center rounded-full bg-accent-500 px-1',
                            onDark ? 'ring-2 ring-primary-500' : 'ring-2 ring-white',
                        )}
                    >
                        <Label variant={EVariantLabel.caption} color="text-white" className="font-semibold tabular-nums">
                            {unread > 99 ? '99+' : unread}
                        </Label>
                    </span>
                ) : null}
            </button>
            {panel}
        </div>
    );
}
