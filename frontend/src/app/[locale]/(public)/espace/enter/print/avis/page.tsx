'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import BrandLogo from '@/components/Primitives/BrandLogo/BrandLogo';
import Button from '@/components/Primitives/Button/Button';
import Label from '@/components/Primitives/Label/Label';
import { EButtonType, EVariantLabel } from '@/Enum/Enum';
import { GOOGLE_REVIEW_URL } from '@/lib/google-review';

/** Poster for the till: the QR opens the Google review form. */
export default function EspaceReviewPosterPage() {
    const t = useTranslations('espace.reviewPoster');
    const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        void import('qrcode').then(async (mod) => {
            const QRCode = mod.default || mod;
            const url = await QRCode.toDataURL(GOOGLE_REVIEW_URL, { width: 1024, margin: 2, errorCorrectionLevel: 'H' });
            if (!cancelled) setQrDataUrl(url);
        });
        return () => {
            cancelled = true;
        };
    }, []);

    return (
        <div className="min-h-dvh bg-white px-6 py-10 text-center print:px-0 print:py-8">
            <div className="mx-auto flex max-w-lg flex-col items-center gap-6">
                <BrandLogo alt="Biblio Squad" width={180} height={42} className="h-10 w-auto print:h-12" priority />
                <Label as="h1" variant={EVariantLabel.h3} color="text-gray-900" className="block">
                    {t('title')}
                </Label>
                <Label variant={EVariantLabel.body} color="text-gray-700" className="block max-w-sm">
                    {t('subtitle')}
                </Label>

                <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm print:border-0 print:p-0 print:shadow-none">
                    {qrDataUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={qrDataUrl} alt={t('qrAlt')} className="size-72 sm:size-80 print:size-96" />
                    ) : (
                        <div className="size-72 sm:size-80" />
                    )}
                </div>

                <Button
                    id="espace-review-poster-print"
                    type={EButtonType.primary}
                    text={t('print')}
                    className="justify-center print:hidden"
                    disabled={!qrDataUrl}
                    onClick={() => window.print()}
                />
            </div>
        </div>
    );
}
