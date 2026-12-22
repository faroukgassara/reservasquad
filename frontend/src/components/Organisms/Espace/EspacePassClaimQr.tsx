'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import Label from '@/components/Primitives/Label/Label';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import { EButtonType, ESize, EVariantLabel } from '@/Enum/Enum';
import { formatMoney } from '@/lib/format';

interface EspacePassClaimQrProps {
    productName: string;
    total: number;
    qrPayload: string;
    expiresAt: string | null;
    /** Extra line under the pass name, e.g. when a renewal starts. */
    detail?: string | null;
    onCancel: () => void;
}

export default function EspacePassClaimQr({
    productName,
    total,
    qrPayload,
    expiresAt,
    detail = null,
    onCancel,
}: Readonly<EspacePassClaimQrProps>) {
    const t = useTranslations('espace.enter');
    /** The code drawn for one payload: an older one is never shown for a new payload. */
    const [drawn, setDrawn] = useState<{ payload: string; url: string | null } | null>(null);
    const current = drawn?.payload === qrPayload ? drawn : null;
    const dataUrl = current?.url ?? null;
    const failed = current !== null && current.url === null;

    useEffect(() => {
        let cancelled = false;
        void import('qrcode')
            .then((mod) => {
                const QRCode = mod.default || mod;
                return QRCode.toDataURL(qrPayload, {
                    width: 512,
                    margin: 2,
                    errorCorrectionLevel: 'M',
                });
            })
            .then((url) => {
                if (!cancelled) setDrawn({ payload: qrPayload, url });
            })
            .catch(() => {
                if (!cancelled) setDrawn({ payload: qrPayload, url: null });
            });
        return () => {
            cancelled = true;
        };
    }, [qrPayload]);

    return (
        <Div className="mt-6 rounded-2xl border border-gray-200 bg-white px-5 py-6">
            <Label as="h2" variant={EVariantLabel.h5} color="text-gray-900" className="block">
                {t('qrTitle')}
            </Label>
            <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="mt-1 block">
                {t('qrBody')}
            </Label>

            <Div className="mt-5 flex flex-col items-center gap-3">
                {failed ? (
                    <Label variant={EVariantLabel.bodySmall} color="text-danger-600">
                        {t('qrFailed')}
                    </Label>
                ) : dataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- dynamic QR data URL
                    <img
                        src={dataUrl}
                        alt={t('qrAlt')}
                        className="size-56 rounded-xl border border-gray-100 bg-[#fff] p-2 sm:size-64"
                    />
                ) : (
                    <Div className="flex size-56 items-center justify-center sm:size-64">
                        <Spinner size={ESize.lg} color="text-primary-500" />
                    </Div>
                )}
            </Div>

            <Div className="mt-5 border-t border-gray-100 pt-4 text-center">
                <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="block">
                    {productName}
                </Label>
                {detail ? (
                    <Label variant={EVariantLabel.caption} color="text-gray-500" className="mt-0.5 block">
                        {detail}
                    </Label>
                ) : null}
                <Label as="p" variant={EVariantLabel.h5} color="text-primary-500" className="mt-1 block tabular-nums">
                    {formatMoney(total)}
                </Label>
                {expiresAt ? (
                    <Label variant={EVariantLabel.caption} color="text-gray-400" className="mt-2 block">
                        {t('qrExpiresHint')}
                    </Label>
                ) : null}
            </Div>
            <Button
                id="espace-enter-cancel"
                type={EButtonType.secondary}
                text={t('cancelRequest')}
                className="mt-5 min-h-11 w-full justify-center"
                onClick={onCancel}
            />
        </Div>
    );
}
