'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import { useDialog } from '@/hooks/useDialog';
import { Link } from '@/i18n/navigation';
import { fetchReviewAsk, GOOGLE_REVIEW_URL, REVIEW_ASK_QUERY_KEY, saveReviewAnswer } from '@/lib/google-review';
import { Routes } from '@/lib/routes';
import { ESize, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';

/**
 * Asks for a Google review when the server says it is this student's turn.
 * Everyone gets the same two choices: Google forbids sending only happy customers to it.
 * Yields to the announcement modal; the question is then still there on the next visit to the home page.
 */
export default function EspaceReviewPrompt() {
    const t = useTranslations('espace.reviewPrompt');
    const queryClient = useQueryClient();
    const { data } = useQuery({ queryKey: REVIEW_ASK_QUERY_KEY, queryFn: fetchReviewAsk });
    const ask = data?.ask ?? false;
    const [settled, setSettled] = useState(false);

    useEffect(() => {
        if (!ask) return undefined;
        // Let the home settle, and don't cover an announcement already on screen.
        const timer = window.setTimeout(() => {
            if (!document.getElementById('espace-message-close')) setSettled(true);
        }, 1400);
        return () => window.clearTimeout(timer);
    }, [ask]);

    const answer = (value: 'opened' | 'dismissed') => {
        setSettled(false);
        queryClient.setQueryData(REVIEW_ASK_QUERY_KEY, { ask: false, visits: data?.visits ?? 0 });
        void saveReviewAnswer(value);
    };
    const later = () => answer('dismissed');
    const dialogRef = useDialog(later);

    if (!ask || !settled) return null;

    return createPortal(
        <div
            className="fixed inset-0 z-[60] flex items-end justify-center bg-[#000]/40 p-0 tablet:items-center tablet:p-6"
            onClick={later}
        >
            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="espace-review-title"
                className="flex w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-6 shadow-xl tablet:rounded-3xl"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="flex items-start gap-3">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary-500">
                        <Icon name={IconComponentsEnum.star} size={ESize.md} color="text-white" className="text-[#fff]" />
                    </span>
                    <div className="min-w-0 flex-1 pt-1">
                        <Label
                            as="h2"
                            id="espace-review-title"
                            variant={EVariantLabel.h6}
                            color="text-gray-900"
                            className="block"
                        >
                            {t('title', { count: data?.visits ?? 0 })}
                        </Label>
                        <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="mt-1 block">
                            {t('body')}
                        </Label>
                    </div>
                </div>

                <div className="mt-6 flex flex-col gap-2">
                    {/* A real link: phones open it in the Google app or a new tab, never blocked as a popup. */}
                    <a
                        id="espace-review-google"
                        href={GOOGLE_REVIEW_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => answer('opened')}
                        className="flex min-h-12 w-full items-center justify-center rounded-xl bg-primary-500 px-4 py-2.5 text-center text-sm font-semibold text-[#fff] transition-colors hover:bg-primary-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500"
                    >
                        {t('google')}
                    </a>
                    <Link
                        id="espace-review-report"
                        href={Routes.Espace.signaler}
                        onClick={later}
                        className="flex min-h-12 w-full items-center justify-center rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-center text-sm font-semibold text-gray-800 transition-colors hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500"
                    >
                        {t('report')}
                    </Link>
                    <button
                        type="button"
                        id="espace-review-later"
                        onClick={later}
                        className="min-h-11 w-full cursor-pointer rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500"
                    >
                        {t('later')}
                    </button>
                </div>
            </div>
        </div>,
        document.body,
    );
}
