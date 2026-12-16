'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Label from '@/components/Primitives/Label/Label';
import Skeleton from '@/components/Primitives/Skeleton/Skeleton';
import { EVariantLabel } from '@/Enum/Enum';
import { Link } from '@/i18n/navigation';
import { fetchReviewStats } from '@/lib/google-review';
import { Routes } from '@/lib/routes';

/** Students asked for a Google review, students who opened Google, and the poster for the till. */
export default function GoogleReviewStats() {
    const t = useTranslations('feedback.google');
    const { data, isError } = useQuery({ queryKey: ['admin-review-stats'], queryFn: fetchReviewStats });

    return (
        <section className="flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white p-4 tablet:flex-row tablet:items-center tablet:justify-between tablet:p-5">
            <div className="min-w-0">
                <Label as="h2" variant={EVariantLabel.bodySmall} color="text-gray-900" className="block font-semibold">
                    {t('title')}
                </Label>
                {data ? (
                    <Label variant={EVariantLabel.bodySmall} color="text-gray-800" className="mt-1 block">
                        {t('asked', { asked: data.asked, opened: data.openedAfterAsk })}
                        {data.opened > data.openedAfterAsk
                            ? ` ${t('alone', { count: data.opened - data.openedAfterAsk })}`
                            : ''}
                    </Label>
                ) : isError ? (
                    <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="mt-1 block">
                        {t('unavailable')}
                    </Label>
                ) : (
                    <Skeleton className="mt-1 h-5 w-64 rounded" />
                )}
                <Label variant={EVariantLabel.caption} color="text-gray-500" className="mt-1 block">
                    {t('note')}
                </Label>
            </div>
            <Link
                id="feedback-review-poster"
                href={Routes.Espace.reviewPoster}
                target="_blank"
                className="flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-800 transition-colors hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500"
            >
                {t('poster')}
            </Link>
        </section>
    );
}
