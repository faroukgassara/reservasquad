'use client';

import { useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import type { FeedbackStatus } from '@/lib/feedback-api';

const TONE: Record<FeedbackStatus, string> = {
    NEW: 'bg-danger-50 text-danger-700',
    IN_PROGRESS: 'bg-warning-50 text-warning-700',
    RESOLVED: 'bg-success-50 text-success-700',
};

export default function FeedbackStatusPill({ status, className }: Readonly<{ status: FeedbackStatus; className?: string }>) {
    const t = useTranslations('feedback.status');
    return (
        <span
            className={twMerge(
                'inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold',
                TONE[status],
                className,
            )}
        >
            {t(status)}
        </span>
    );
}
