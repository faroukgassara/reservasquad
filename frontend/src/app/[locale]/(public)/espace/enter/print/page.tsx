'use client';

import { useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import BrandLogo from '@/components/Primitives/BrandLogo/BrandLogo';
import Button from '@/components/Primitives/Button/Button';
import Label from '@/components/Primitives/Label/Label';
import { EButtonType, EVariantLabel } from '@/Enum/Enum';
import { Routes } from '@/lib/routes';

export default function EspaceEnterPrintPage() {
    const t = useTranslations('espace.enterPrint');
    const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

    const registerUrl = useMemo(() => {
        if (typeof window === 'undefined') return '';
        const callback = encodeURIComponent(Routes.Espace.enter);
        return `${window.location.origin}${Routes.Espace.register}?callbackUrl=${callback}`;
    }, []);

    useEffect(() => {
        if (!registerUrl) return;
        let cancelled = false;
        import('qrcode')
            .then((mod) => {
                const QRCode = mod.default || mod;
                return QRCode.toDataURL(registerUrl, {
                    width: 1024,
                    margin: 2,
                    errorCorrectionLevel: 'H',
                });
            })
            .then((url) => {
                if (!cancelled) setQrDataUrl(url);
            })
            .catch(() => {
                if (!cancelled) setQrDataUrl(null);
            });
        return () => {
            cancelled = true;
        };
    }, [registerUrl]);

    return (
        <div className="min-h-dvh bg-white px-6 py-10 text-center print:px-0 print:py-8">
            <div className="mx-auto flex max-w-lg flex-col items-center gap-6">
                <BrandLogo alt="Biblio Squad" width={180} height={42} className="h-10 w-auto print:h-12" priority />
                <Label as="h1" variant={EVariantLabel.h3} color="text-gray-900" className="block">
                    {t('title')}
                </Label>
                <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="block max-w-sm">
                    {t('subtitle')}
                </Label>

                <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm print:border-0 print:p-0 print:shadow-none">
                    {qrDataUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={qrDataUrl} alt={t('qrAlt')} className="size-72 sm:size-80 print:size-96" />
                    ) : (
                        <div className="flex size-72 items-center justify-center sm:size-80">
                            <Label variant={EVariantLabel.bodySmall} color="text-gray-400">
                                {t('loading')}
                            </Label>
                        </div>
                    )}
                </div>

                <Label variant={EVariantLabel.caption} color="text-gray-400" className="break-all">
                    {registerUrl}
                </Label>

                <Button
                    id="espace-enter-print"
                    type={EButtonType.primary}
                    text={t('print')}
                    className="justify-center print:hidden"
                    onClick={() => window.print()}
                />
            </div>
        </div>
    );
}
