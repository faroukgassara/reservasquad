'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useTranslations } from 'next-intl';
import Icon from '@/components/Primitives/Icon/Icon';
import { useToast } from '@/contexts/ToastContext';
import { ESize, EToastType, IconComponentsEnum } from '@/Enum/Enum';
import { enablePush, getPushStatus, PushSetupError } from '@/lib/push-notifications';

const DISMISS_KEY = 'espace-push-dismissed-at';
/** "Later" brings the pop-up back after a day (blocking in the browser hides it for good). */
const DISMISS_FOR_MS = 24 * 60 * 60 * 1000;
/** Let the home page appear first instead of covering it right away. */
const SHOW_AFTER_MS = 1_500;

function dismissedRecently(): boolean {
    try {
        const at = Number(localStorage.getItem(DISMISS_KEY));
        return Number.isFinite(at) && at > 0 && Date.now() - at < DISMISS_FOR_MS;
    } catch {
        return false;
    }
}

/**
 * Pop-up on the student home asking to turn on notifications. The browser only shows its own
 * permission prompt after a tap, so this pop-up is that tap. It opens only while notifications
 * can still be turned on (not yet allowed, not blocked) and wasn't put off in the last day.
 */
export default function EspacePushPrompt() {
    const t = useTranslations('espace.push');
    const tCommon = useTranslations('common');
    const { openToast } = useToast();
    const [open, setOpen] = useState(false);
    // Mounted once it has opened (client only), so the closing animation can still play.
    const [shown, setShown] = useState(false);
    const [busy, setBusy] = useState(false);
    const enableRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (dismissedRecently()) return;
        let cancelled = false;
        // iPhone outside the home-screen app can't subscribe: the install banner covers that case.
        const timer = setTimeout(() => {
            void getPushStatus().then((status) => {
                if (cancelled || status !== 'off') return;
                setShown(true);
                setOpen(true);
            });
        }, SHOW_AFTER_MS);
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, []);

    const later = useCallback(() => {
        try {
            localStorage.setItem(DISMISS_KEY, String(Date.now()));
        } catch {
            // Storage unavailable: hide for this visit only.
        }
        setOpen(false);
    }, []);

    useEffect(() => {
        if (!open) return;
        enableRef.current?.focus();
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !busy) later();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, busy, later]);

    const turnOn = async () => {
        setBusy(true);
        try {
            await enablePush();
            setOpen(false);
            openToast(t('enabledTitle'), t('enabledBody'), { type: EToastType.SUCCESS });
        } catch (error) {
            const reason = error instanceof PushSetupError ? error.reason : 'failed';
            // Declined: the browser won't ask again, so the pop-up has nothing left to offer.
            if (reason === 'denied') setOpen(false);
            openToast(tCommon('error'), t(`error.${reason}`), { type: EToastType.ERROR });
        } finally {
            setBusy(false);
        }
    };

    if (!shown) return null;

    return createPortal(
        <AnimatePresence>
            {open ? (
                <motion.div
                    key="push-prompt"
                    className="fixed inset-0 z-[70] flex items-end justify-center bg-[#000]/40 p-0 tablet:items-center tablet:p-6"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => {
                        if (!busy) later();
                    }}
                >
                    <motion.div
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="espace-push-prompt-title"
                        aria-describedby="espace-push-prompt-body"
                        className="w-full max-w-sm rounded-t-3xl bg-white px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6 text-center shadow-xl tablet:rounded-3xl tablet:pb-6"
                        initial={{ y: 40, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: 40, opacity: 0 }}
                        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                        onClick={(event) => event.stopPropagation()}
                    >
                        <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-primary-500">
                            <Icon
                                name={IconComponentsEnum.bell}
                                size={ESize.md}
                                color="text-white"
                                className="text-[#fff]"
                            />
                        </span>
                        <h2 id="espace-push-prompt-title" className="mt-4 text-lg font-bold text-gray-900">
                            {t('bannerTitle')}
                        </h2>
                        <p id="espace-push-prompt-body" className="mt-1.5 text-sm text-gray-600">
                            {t('bannerBody')}
                        </p>
                        <button
                            ref={enableRef}
                            type="button"
                            id="espace-push-prompt-enable"
                            disabled={busy}
                            onClick={() => void turnOn()}
                            className="ds-btn mt-5 w-full cursor-pointer rounded-xl bg-primary-500 px-4 py-3 text-sm font-semibold text-[#fff] hover:bg-primary-600 disabled:cursor-wait disabled:opacity-70"
                        >
                            {busy ? t('working') : t('enable')}
                        </button>
                        <button
                            type="button"
                            id="espace-push-prompt-later"
                            disabled={busy}
                            onClick={later}
                            className="mt-2 w-full cursor-pointer rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-100 disabled:cursor-wait disabled:opacity-70"
                        >
                            {t('bannerDismiss')}
                        </button>
                    </motion.div>
                </motion.div>
            ) : null}
        </AnimatePresence>,
        document.body,
    );
}
