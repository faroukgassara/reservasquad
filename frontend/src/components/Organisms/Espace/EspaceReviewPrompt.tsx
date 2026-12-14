'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import { useDialog } from '@/hooks/useDialog';
import { useRouter } from '@/i18n/navigation';
import { Routes } from '@/lib/routes';
import { ESize, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';

/** Direct Google review form for Biblio Squad. */
const GOOGLE_REVIEW_URL =
    'https://search.google.com/local/writereview?placeid=ChIJ5zCOQpnTARMRMLhkRJz935Y';

const SNOOZE_KEY = 'espace-review-snooze-until';
/** After a rating (or "don't ask"), wait this long before asking again. */
const SNOOZE_AFTER_RATE_MS = 90 * 24 * 60 * 60 * 1000;
/** "Not now" brings the prompt back after a week. */
const SNOOZE_LATER_MS = 7 * 24 * 60 * 60 * 1000;
/** Stars at or above this open Google; below go to feedback. */
const GOOGLE_MIN_STARS = 4;

function snoozed(): boolean {
    try {
        const until = Number(localStorage.getItem(SNOOZE_KEY));
        return Number.isFinite(until) && until > Date.now();
    } catch {
        return false;
    }
}

function writeSnooze(ms: number) {
    try {
        localStorage.setItem(SNOOZE_KEY, String(Date.now() + ms));
    } catch {
        // Storage unavailable: hidden for this visit only.
    }
}

/**
 * Soft 1–5 gate on the student home after a recent presence day.
 * 4–5 → Google review; 1–3 → in-app feedback. Yields to the announcement modal.
 */
export default function EspaceReviewPrompt({ eligible }: Readonly<{ eligible: boolean }>) {
    const t = useTranslations('espace.reviewPrompt');
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [hoverStar, setHoverStar] = useState(0);

    useEffect(() => {
        if (!eligible || snoozed()) {
            setOpen(false);
            return;
        }

        // Let the home settle, and don't cover an announcement already on screen.
        const timer = window.setTimeout(() => {
            if (document.getElementById('espace-message-close')) return;
            setOpen(true);
        }, 1400);

        return () => window.clearTimeout(timer);
    }, [eligible]);

    const close = () => setOpen(false);

    const later = () => {
        writeSnooze(SNOOZE_LATER_MS);
        close();
    };

    const rate = (stars: number) => {
        writeSnooze(SNOOZE_AFTER_RATE_MS);
        close();
        if (stars >= GOOGLE_MIN_STARS) {
            window.open(GOOGLE_REVIEW_URL, '_blank', 'noopener,noreferrer');
            return;
        }
        router.push(Routes.Espace.signaler);
    };

    const dialogRef = useDialog(later);

    if (!open || typeof document === 'undefined') return null;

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
                className="flex w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-xl tablet:rounded-3xl"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="flex items-start gap-3 px-6 pt-6">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary-500">
                        <Icon
                            name={IconComponentsEnum.star}
                            size={ESize.md}
                            color="text-white"
                            className="text-[#fff]"
                        />
                    </span>
                    <div className="min-w-0 flex-1 pt-1">
                        <Label
                            as="h2"
                            id="espace-review-title"
                            variant={EVariantLabel.h6}
                            color="text-gray-900"
                            className="block"
                        >
                            {t('title')}
                        </Label>
                        <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="mt-1 block">
                            {t('body')}
                        </Label>
                    </div>
                </div>

                <div
                    className="flex items-center justify-center gap-1 px-6 py-5"
                    role="group"
                    aria-label={t('starsLabel')}
                    onMouseLeave={() => setHoverStar(0)}
                >
                    {[1, 2, 3, 4, 5].map((star) => {
                        const active = star <= hoverStar;
                        return (
                            <button
                                key={star}
                                type="button"
                                id={`espace-review-star-${star}`}
                                aria-label={t('starAria', { count: star })}
                                onMouseEnter={() => setHoverStar(star)}
                                onFocus={() => setHoverStar(star)}
                                onClick={() => rate(star)}
                                className="flex size-12 cursor-pointer items-center justify-center rounded-xl transition-colors hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500"
                            >
                                <Icon
                                    name={IconComponentsEnum.star}
                                    size={ESize.lg}
                                    color={active ? 'text-accent-500' : 'text-gray-200'}
                                />
                            </button>
                        );
                    })}
                </div>

                <div className="border-t border-gray-100 px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3">
                    <button
                        type="button"
                        id="espace-review-later"
                        onClick={later}
                        className="min-h-11 w-full cursor-pointer rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-100"
                    >
                        {t('later')}
                    </button>
                </div>
            </div>
        </div>,
        document.body,
    );
}
