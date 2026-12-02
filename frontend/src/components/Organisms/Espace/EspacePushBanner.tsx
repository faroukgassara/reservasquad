'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import Icon from '@/components/Primitives/Icon/Icon';
import { useToast } from '@/contexts/ToastContext';
import { ESize, EToastType, IconComponentsEnum } from '@/Enum/Enum';
import { enablePush, getPushStatus, PushSetupError } from '@/lib/push-notifications';

const DISMISS_KEY = 'espace-push-dismissed-at';
/** A dismissed banner comes back after a week (blocking in the browser hides it for good). */
const DISMISS_FOR_MS = 7 * 24 * 60 * 60 * 1000;

function dismissedRecently(): boolean {
    try {
        const at = Number(localStorage.getItem(DISMISS_KEY));
        return Number.isFinite(at) && at > 0 && Date.now() - at < DISMISS_FOR_MS;
    } catch {
        return false;
    }
}

/**
 * One-tap "turn on notifications" on the student home. The browser only shows its permission
 * prompt after a tap, so this can't happen by itself; it appears only while notifications can
 * still be turned on (not yet allowed, not blocked) and wasn't dismissed in the last week.
 */
export default function EspacePushBanner() {
    const t = useTranslations('espace.push');
    const tCommon = useTranslations('common');
    const { openToast } = useToast();
    const [visible, setVisible] = useState(false);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (dismissedRecently()) return;
        let cancelled = false;
        // iPhone outside the home-screen app can't subscribe: the install banner covers that case.
        void getPushStatus().then((status) => {
            if (!cancelled && status === 'off') setVisible(true);
        });
        return () => {
            cancelled = true;
        };
    }, []);

    if (!visible) return null;

    const dismiss = () => {
        try {
            localStorage.setItem(DISMISS_KEY, String(Date.now()));
        } catch {
            // Storage unavailable: hide for this visit only.
        }
        setVisible(false);
    };

    const turnOn = async () => {
        setBusy(true);
        try {
            await enablePush();
            setVisible(false);
            openToast(t('enabledTitle'), t('enabledBody'), { type: EToastType.SUCCESS });
        } catch (error) {
            const reason = error instanceof PushSetupError ? error.reason : 'failed';
            // Declined: the browser won't ask again, so the banner has nothing left to offer.
            if (reason === 'denied') setVisible(false);
            openToast(tCommon('error'), t(`error.${reason}`), { type: EToastType.ERROR });
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="relative flex items-start gap-3 rounded-2xl border border-primary-100 bg-primary-10 p-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-500">
                <Icon name={IconComponentsEnum.bell} size={ESize.sm} color="text-white" className="text-[#fff]" />
            </span>
            <div className="min-w-0 flex-1 pe-6">
                <p className="text-sm font-semibold text-gray-900">{t('bannerTitle')}</p>
                <p className="mt-0.5 text-xs text-gray-600">{t('bannerBody')}</p>
                <button
                    type="button"
                    id="espace-push-banner-enable"
                    disabled={busy}
                    onClick={() => void turnOn()}
                    className="ds-btn mt-3 cursor-pointer rounded-lg bg-primary-500 px-4 py-1.5 text-sm font-semibold text-[#fff] hover:bg-primary-600 disabled:cursor-wait disabled:opacity-70"
                >
                    {busy ? t('working') : t('enable')}
                </button>
            </div>
            <button
                type="button"
                onClick={dismiss}
                aria-label={t('bannerDismiss')}
                className="absolute end-2 top-2 flex size-8 cursor-pointer items-center justify-center rounded-full text-gray-500 hover:bg-gray-100"
            >
                <Icon name={IconComponentsEnum.close} size={ESize.sm} color="text-gray-500" />
            </button>
        </div>
    );
}
