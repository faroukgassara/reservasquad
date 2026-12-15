'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import Icon from '@/components/Primitives/Icon/Icon';
import { useToast } from '@/contexts/ToastContext';
import { ESize, EToastType, IconComponentsEnum } from '@/Enum/Enum';
import { enablePush, getPushStatus, PushSetupError } from '@/lib/push-notifications';

const DISMISS_KEY = 'espace-push-dismissed-at';
/** "Later" brings the card back after a day (blocking in the browser hides it for good). */
const DISMISS_FOR_MS = 24 * 60 * 60 * 1000;

function dismissedRecently(): boolean {
    try {
        const at = Number(localStorage.getItem(DISMISS_KEY));
        return Number.isFinite(at) && at > 0 && Date.now() - at < DISMISS_FOR_MS;
    } catch {
        return false;
    }
}

/**
 * Card on the student home asking to turn on notifications, in the page rather than over it. The
 * browser only shows its own permission prompt after a tap, so this button is that tap. It shows only
 * while notifications can still be turned on (not yet allowed, not blocked) and wasn't put off today.
 */
export default function EspacePushPrompt() {
    const t = useTranslations('espace.push');
    const tCommon = useTranslations('common');
    const { openToast } = useToast();
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (dismissedRecently()) return;
        let cancelled = false;
        // iPhone outside the home-screen app can't subscribe: the install banner covers that case.
        void getPushStatus().then((status) => {
            if (!cancelled && status === 'off') setOpen(true);
        });
        return () => {
            cancelled = true;
        };
    }, []);

    const later = () => {
        try {
            localStorage.setItem(DISMISS_KEY, String(Date.now()));
        } catch {
            // Storage unavailable: hide for this visit only.
        }
        setOpen(false);
    };

    const turnOn = async () => {
        setBusy(true);
        try {
            await enablePush();
            setOpen(false);
            openToast(t('enabledTitle'), t('enabledBody'), { type: EToastType.SUCCESS });
        } catch (error) {
            const reason = error instanceof PushSetupError ? error.reason : 'failed';
            // Declined: the browser won't ask again, so the card has nothing left to offer.
            if (reason === 'denied') setOpen(false);
            openToast(tCommon('error'), t(`error.${reason}`), { type: EToastType.ERROR });
        } finally {
            setBusy(false);
        }
    };

    if (!open) return null;

    return (
        <section
            aria-labelledby="espace-push-prompt-title"
            className="flex items-start gap-3 rounded-2xl border border-primary-100 bg-primary-10 p-4"
        >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-500">
                <Icon name={IconComponentsEnum.bell} size={ESize.md} color="text-white" />
            </span>
            <div className="min-w-0 flex-1">
                <h2 id="espace-push-prompt-title" className="text-sm font-semibold text-gray-900">
                    {t('bannerTitle')}
                </h2>
                <p className="mt-0.5 text-xs text-gray-600">{t('bannerBody')}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        id="espace-push-prompt-enable"
                        disabled={busy}
                        onClick={() => void turnOn()}
                        className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-primary-500 px-4 text-sm font-semibold text-white hover:bg-primary-600 disabled:cursor-wait disabled:opacity-70"
                    >
                        {busy ? <Spinner size={ESize.xs} color="text-white" /> : null}
                        {busy ? t('working') : t('enable')}
                    </button>
                    <button
                        type="button"
                        id="espace-push-prompt-later"
                        disabled={busy}
                        onClick={later}
                        className="min-h-11 cursor-pointer rounded-lg px-3 text-sm font-semibold text-gray-600 hover:bg-gray-100 disabled:cursor-wait disabled:opacity-70"
                    >
                        {t('bannerDismiss')}
                    </button>
                </div>
            </div>
        </section>
    );
}
