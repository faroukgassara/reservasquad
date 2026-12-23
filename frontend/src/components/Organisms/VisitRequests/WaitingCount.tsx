'use client';

import { useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import { usePathname } from '@/i18n/navigation';
import { Routes } from '@/lib/routes';

/** How many visitors wait for an answer, beside each link that leads to them. Their own page already says it. */
export default function WaitingCount({ count, className }: Readonly<{ count: number; className?: string }>) {
    const t = useTranslations('sidebar');
    const pathname = usePathname();
    if (count < 1 || pathname === Routes.Settings.visits) return null;
    return (
        <span
            className={twMerge(
                // relative: holds the hidden text, which would make the page scroll sideways from a scrolling menu.
                'relative min-w-4 rounded-full bg-accent-500 px-1 text-center text-[11px]/4 font-bold text-[#fff] tabular-nums dark:bg-accent-300',
                className,
            )}
        >
            <span aria-hidden="true">{count > 99 ? '99+' : count}</span>
            <span className="sr-only">{t('waitingVisits', { count })}</span>
        </span>
    );
}
