'use client';

import { useCallback } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
    FEEDBACK_CATEGORIES,
    FEEDBACK_LOCATIONS,
    type FeedbackCategory,
    type FeedbackLocation,
} from '@/lib/feedback-api';
import { formatMoney } from '@/lib/money';
import type { AppNotification } from '@/lib/notification-api';
import { formatPortalDate, formatPortalTimeRange } from '@/lib/portal-api';
import { formatSaleNumber, formatSubscriptionNumber } from '@/lib/pos-api';

/** Localised title/body for a stored notification (falls back to the server-side French text). */
export function useNotificationText() {
    const t = useTranslations('notifications');
    const tFeedback = useTranslations('feedback');
    const locale = useLocale();

    return useCallback(
        (notification: AppNotification): { title: string; body: string } => {
            const data = notification.data;
            if (notification.type === 'PROFESSOR_RESERVATION_CREATED' && data?.startAt && data.endAt) {
                return {
                    title: t('professorBookedTitle', { professor: data.professorName ?? '' }),
                    body: t('professorBookedBody', {
                        room: data.roomName ?? '',
                        date: formatPortalDate(data.startAt, locale),
                        time: formatPortalTimeRange(data.startAt, data.endAt, locale),
                    }),
                };
            }
            if (notification.type === 'STUDENT_ROOM_BOOKED' && data?.clientName && data.startAt && data.endAt) {
                const when = {
                    room: data.roomName ?? '',
                    date: formatPortalDate(data.startAt, locale),
                    time: formatPortalTimeRange(data.startAt, data.endAt, locale),
                };
                return data.cancelled
                    ? {
                          title: t('studentRoomCancelledTitle', { client: data.clientName }),
                          body: t('professorBookedBody', when),
                      }
                    : {
                          title: t('studentRoomTitle', { client: data.clientName }),
                          body: t('studentRoomBody', { ...when, total: formatMoney(data.price ?? 0) }),
                      };
            }
            if (notification.type === 'STUDENT_STORY_REPORTED') {
                if (data?.message === true) return { title: t('studentMessageTitle'), body: t('studentMessageBody') };
                return {
                    title: t('studentStoryTitle'),
                    body: data?.hidden ? t('studentStoryHidden') : t('studentStoryVisible'),
                };
            }
            if (notification.type === 'STUDENT_PASS_APPLIED' && data?.clientName) {
                return {
                    title: t('studentPassTitle', { client: data.clientName }),
                    body: t('studentPassBody', {
                        product: data.productName ?? '',
                        number:
                            typeof data.number === 'number'
                                ? formatSubscriptionNumber(data.number)
                                : '',
                        total: formatMoney(data.total ?? 0),
                    }),
                };
            }
            if (notification.type === 'STUDENT_BUVETTE_ORDER' && data?.clientName) {
                return {
                    title: t('studentBuvetteTitle', { client: data.clientName }),
                    body: t('studentBuvetteBody', {
                        number:
                            typeof data.number === 'number' ? formatSaleNumber(data.number) : '',
                        count: data.itemCount ?? 0,
                        total: formatMoney(data.total ?? 0),
                    }),
                };
            }
            // Attendance claims cost no points: never show "0 pts". Older claims sent no product or
            // number, so they fall back to the server-written body, which names the tier and order.
            if (
                notification.type === 'STUDENT_REWARD_REDEEMED' &&
                data?.clientName &&
                typeof data.kind === 'string' &&
                data.kind.startsWith('presence-')
            ) {
                const title = t('studentPresenceRewardTitle', { client: data.clientName });
                if (!data.productName || typeof data.number !== 'number') {
                    return { title, body: notification.body ?? '' };
                }
                return {
                    title,
                    body: t('studentPresenceRewardBody', {
                        label: data.label ?? '',
                        product: data.productName,
                        number:
                            data.kind === 'presence-buvette'
                                ? formatSaleNumber(data.number)
                                : formatSubscriptionNumber(data.number),
                    }),
                };
            }
            if (
                notification.type === 'STUDENT_REWARD_REDEEMED' &&
                data?.clientName &&
                typeof data.kind === 'string' &&
                data.kind.startsWith('wheel-') &&
                typeof data.number === 'number'
            ) {
                return {
                    title: t('studentWheelTitle', { client: data.clientName }),
                    body: t('studentPresenceRewardBody', {
                        label: data.label ?? '',
                        product: data.productName ?? '',
                        number:
                            data.kind === 'wheel-buvette'
                                ? formatSaleNumber(data.number)
                                : formatSubscriptionNumber(data.number),
                    }),
                };
            }
            if (notification.type === 'STUDENT_REWARD_REDEEMED' && data?.clientName) {
                const numberLabel =
                    typeof data.number === 'number'
                        ? data.kind === 'buvette'
                            ? formatSaleNumber(data.number)
                            : formatSubscriptionNumber(data.number)
                        : '';
                return {
                    title: t('studentRewardTitle', { client: data.clientName }),
                    body: t('studentRewardBody', {
                        product: data.productName ?? '',
                        number: numberLabel,
                        points: data.pointsCost ?? 0,
                    }),
                };
            }
            if (notification.type === 'STUDENT_FEEDBACK_SUBMITTED' && data?.category) {
                const known = (FEEDBACK_CATEGORIES as readonly string[]).includes(data.category);
                const category = known ? tFeedback(`category.${data.category as FeedbackCategory}`) : data.category;
                const sender = data.anonymous || !data.clientName ? tFeedback('admin.anonymous') : data.clientName;
                const place =
                    data.location && (FEEDBACK_LOCATIONS as readonly string[]).includes(data.location)
                        ? tFeedback(`location.${data.location as FeedbackLocation}`)
                        : null;
                return {
                    title: place
                        ? t('studentFeedbackTitleRoom', { category, room: place })
                        : t('studentFeedbackTitle', { category }),
                    body: data.message ? `${sender} · ${data.message}` : sender,
                };
            }
            return { title: notification.title, body: notification.body ?? '' };
        },
        [t, tFeedback, locale],
    );
}
