'use client';

import { useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
import Icon from '@/components/Primitives/Icon/Icon';
import { ESize, IconComponentsEnum } from '@/Enum/Enum';
import {
    getPwaServerSnapshot,
    getPwaSnapshot,
    isIosDevice,
    promptPwaInstall,
    subscribePwa,
} from '@/lib/pwa';

const DISMISS_KEY = 'espace-install-dismissed-at';
/** A dismissed banner comes back after two weeks. */
const DISMISS_FOR_MS = 14 * 24 * 60 * 60 * 1000;

const subscribeNoop = () => () => {};

type ClientFacts = { phone: boolean; ios: boolean; dismissed: boolean };
// Read once per page load: React needs the same object back on every render.
let clientFacts: ClientFacts | null = null;
function getClientFacts(): ClientFacts {
    clientFacts ??= {
        phone: window.matchMedia('(pointer: coarse)').matches,
        ios: isIosDevice(),
        dismissed: dismissedRecently(),
    };
    return clientFacts;
}

function dismissedRecently(): boolean {
    try {
        const at = Number(localStorage.getItem(DISMISS_KEY));
        return Number.isFinite(at) && at > 0 && Date.now() - at < DISMISS_FOR_MS;
    } catch {
        return false;
    }
}

function ShareGlyph() {
    return (
        <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="inline size-4 align-text-bottom">
            <path d="M12 3v12M8 7l4-4 4 4M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
        </svg>
    );
}

/** Whether the install invitation is on screen: other invitations wait for it. */
export function useInstallBannerVisible(): boolean {
    const pwa = useSyncExternalStore(subscribePwa, getPwaSnapshot, getPwaServerSnapshot);
    // Browser-only facts, read after hydration so the server render stays empty.
    const client = useSyncExternalStore(subscribeNoop, getClientFacts, () => null);
    if (!client || pwa.isInstalled || client.dismissed || !client.phone) return false;
    return pwa.canPrompt || client.ios;
}

/**
 * Invites students on a phone to install the student space as an app, right where they land
 * after joining or signing up. Android: one-tap install. iPhone: Share → Add to Home Screen.
 */
export default function EspaceInstallBanner({
    visible,
    onDismiss,
}: Readonly<{ visible: boolean; onDismiss: () => void }>) {
    const t = useTranslations('espace.install');
    const pwa = useSyncExternalStore(subscribePwa, getPwaSnapshot, getPwaServerSnapshot);
    if (!visible) return null;
    const ios = isIosDevice();

    const dismiss = () => {
        try {
            localStorage.setItem(DISMISS_KEY, String(Date.now()));
        } catch {
            // Storage unavailable: hide for this visit only.
        }
        if (clientFacts) clientFacts = { ...clientFacts, dismissed: true };
        onDismiss();
    };

    return (
        <div className="relative flex items-start gap-3 rounded-2xl border border-primary-100 bg-primary-10 p-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-500">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/icons/icon-192.png" alt="" className="size-7 rounded-md" />
            </span>
            <div className="min-w-0 flex-1 pe-8">
                <p className="text-sm font-semibold text-gray-900">{t('title')}</p>
                <p className="mt-0.5 text-xs text-gray-600">
                    {ios && !pwa.canPrompt ? (
                        <>
                            {t('iosBefore')} <ShareGlyph /> {t('iosAfter')}
                        </>
                    ) : (
                        t('body')
                    )}
                </p>
                {pwa.canPrompt ? (
                    <button
                        type="button"
                        onClick={() => void promptPwaInstall()}
                        className="ds-btn mt-3 cursor-pointer rounded-lg bg-primary-500 px-4 py-1.5 text-sm font-semibold text-white hover:bg-primary-600"
                    >
                        {t('action')}
                    </button>
                ) : null}
            </div>
            <button
                type="button"
                onClick={dismiss}
                aria-label={t('dismiss')}
                className="absolute end-1 top-1 flex size-11 cursor-pointer items-center justify-center rounded-full text-gray-500 hover:bg-gray-100"
            >
                <Icon name={IconComponentsEnum.close} size={ESize.sm} color="text-gray-500" />
            </button>
        </div>
    );
}
