'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import EspaceQrScanner from '@/components/Organisms/Espace/EspaceQrScanner';
import { useToast } from '@/contexts/ToastContext';
import { EToastType } from '@/Enum/Enum';
import { useRouter } from '@/i18n/navigation';
import { espacePathFromQr } from '@/lib/espace-qr';

function QrGlyph({ className }: Readonly<{ className?: string }>) {
    return (
        <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className}>
            <path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16" />
            <path d="M8 8h3v3H8zM13 13h3v3h-3zM13 8h3M8 13v3" />
        </svg>
    );
}

/**
 * Scans the Space QR (invite) or the Entrance QR from inside the app, so the student stays in the
 * installed app instead of the phone opening the link in a browser.
 */
export default function EspaceScanButton({ className }: Readonly<{ className?: string }>) {
    const t = useTranslations('espace.scan');
    const tCommon = useTranslations('common');
    const router = useRouter();
    const { openToast } = useToast();
    const [open, setOpen] = useState(false);

    const handleResult = (text: string) => {
        setOpen(false);
        const path = espacePathFromQr(text);
        if (!path) {
            openToast(tCommon('error'), t('notOurs'), { type: EToastType.ERROR });
            return;
        }
        router.push(path);
    };

    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                className={twMerge(
                    'ds-btn inline-flex cursor-pointer items-center gap-2 rounded-full bg-primary-500 py-2 pe-4 ps-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-primary-600',
                    className,
                )}
            >
                <QrGlyph className="size-5" />
                {t('button')}
            </button>
            {open ? <EspaceQrScanner onResult={handleResult} onClose={() => setOpen(false)} /> : null}
        </>
    );
}
