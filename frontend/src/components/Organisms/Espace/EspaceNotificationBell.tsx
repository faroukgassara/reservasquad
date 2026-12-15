'use client';

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import { useToast } from '@/contexts/ToastContext';
import Div from '@/components/Primitives/Div/Div';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import { ESize, EToastType, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { STUDENT_INBOX_QUERY_KEY, useStudentInbox } from '@/hooks/useStudentInbox';
import { formatDateTimeNumeric } from '@/lib/date-utils';
import { useRouter } from '@/i18n/navigation';
import {
    markAllStudentNotificationsRead,
    markStudentNotificationRead,
    studentNotificationLink,
    type StudentNotification,
} from '@/lib/student-notification-api';

const PANEL_WIDTH = 360;
const PANEL_GAP = 8;

type Tone = 'default' | 'onDark';

interface EspaceNotificationBellProps {
    /** Side rail sits on navy — use light icon/badge contrast. */
    tone?: Tone;
}

/** Roughly more than the two lines the list shows. */
function isLong(notification: StudentNotification): boolean {
    const body = notification.body ?? '';
    return notification.title.length > 60 || body.length > 70 || body.includes('\n');
}

export default function EspaceNotificationBell({ tone = 'default' }: Readonly<EspaceNotificationBellProps>) {
    const t = useTranslations('espace.inbox');
    const tCommon = useTranslations('common');
    const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
    const router = useRouter();
    const queryClient = useQueryClient();
    const { openToast } = useToast();
    const [open, setOpen] = useState(false);
    const [panelStyle, setPanelStyle] = useState<CSSProperties>({});
    const buttonRef = useRef<HTMLButtonElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);

    const { items, unread, isLoading, isError, refetch, isFetching, isFetchingMore, onScroll } =
        useStudentInbox(open);

    const refresh = () => queryClient.invalidateQueries({ queryKey: STUDENT_INBOX_QUERY_KEY });
    const readOne = useMutation({ mutationFn: markStudentNotificationRead, onSuccess: refresh });
    const readAll = useMutation({
        mutationFn: markAllStudentNotificationsRead,
        onSuccess: refresh,
        onError: (error: Error) => openToast(tCommon('error'), error.message, { type: EToastType.ERROR }),
    });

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

    // Keyboard users land in the panel when it opens, and back on the bell when it closes.
    useEffect(() => {
        if (!open) return;
        const bell = buttonRef.current;
        panelRef.current?.focus({ preventScroll: true });
        return () => bell?.focus({ preventScroll: true });
    }, [open]);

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

    const toggleExpanded = (notification: StudentNotification) => {
        if (!notification.readAt) readOne.mutate(notification.id);
        setExpanded((current) => {
            const next = new Set(current);
            if (!next.delete(notification.id)) next.add(notification.id);
            return next;
        });
    };

    /** A notification with a link goes there; one without stays open to be read. */
    const onItemClick = (notification: StudentNotification) => {
        const href = studentNotificationLink(notification);
        if (!href) {
            toggleExpanded(notification);
            return;
        }
        if (!notification.readAt) readOne.mutate(notification.id);
        setOpen(false);
        router.push(href);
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
                      tabIndex={-1}
                      aria-label={t('title')}
                      style={panelStyle}
                      className="flex flex-col outline-none overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg"
                  >
                      <Div className="flex shrink-0 items-center justify-between gap-3 border-b border-gray-100 px-4 py-3">
                          <Label as="p" variant={EVariantLabel.h6} color="text-gray-900" className="min-w-0 truncate">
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
                              <ul className="divide-y divide-gray-100">
                                  {items.map((notification) => {
                                      const isUnread = !notification.readAt;
                                      const long = isLong(notification);
                                      const isExpanded = expanded.has(notification.id);
                                      const textClass = isExpanded ? 'whitespace-pre-line break-words' : 'line-clamp-2';
                                      return (
                                          <li
                                              key={notification.id}
                                              className={twMerge('flex items-start', isUnread && 'bg-primary-25')}
                                          >
                                              <button
                                                  type="button"
                                                  onClick={() => onItemClick(notification)}
                                                  aria-expanded={long && !studentNotificationLink(notification) ? isExpanded : undefined}
                                                  className={twMerge(
                                                      'flex min-w-0 flex-1 items-start gap-3 py-3 ps-4 text-start transition-colors hover:bg-gray-50',
                                                      long ? 'pe-1' : 'pe-4',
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
                                                          className={twMerge(textClass, 'font-semibold')}
                                                      >
                                                          {notification.title}
                                                      </Label>
                                                      {notification.body ? (
                                                          <Label variant={EVariantLabel.caption} color="text-gray-600" className={textClass}>
                                                              {notification.body}
                                                          </Label>
                                                      ) : null}
                                                      <Label variant={EVariantLabel.caption} color="text-gray-400">
                                                          {formatDateTimeNumeric(notification.createdAt)}
                                                      </Label>
                                                  </Div>
                                              </button>
                                              {long ? (
                                                  <button
                                                      type="button"
                                                      onClick={() => toggleExpanded(notification)}
                                                      aria-expanded={isExpanded}
                                                      aria-label={tCommon(isExpanded ? 'hideDetails' : 'showDetails')}
                                                      className="me-1 mt-1.5 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg hover:bg-gray-100"
                                                  >
                                                      <Icon
                                                          name={IconComponentsEnum.chevronDown}
                                                          size={ESize.sm}
                                                          color="text-gray-500"
                                                          className={twMerge('transition-transform', isExpanded && 'rotate-180')}
                                                      />
                                                  </button>
                                              ) : null}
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
