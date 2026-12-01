'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Modal from '@/components/Primitives/Modal/Modal';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import Label from '@/components/Primitives/Label/Label';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import { useToast } from '@/contexts/ToastContext';
import { fetchClientEspaceQr } from '@/lib/credit-api';
import { EButtonSize, EButtonType, ESize, EToastType, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';

interface PosClientEspaceQrModalProps {
    clientId: string;
    clientName: string;
}

export default function PosClientEspaceQrModal({
    clientId,
    clientName,
}: Readonly<PosClientEspaceQrModalProps>) {
    const t = useTranslations('pos.clients.espaceQr');
    const tCommon = useTranslations('common');
    const { openToast } = useToast();
    const [qrCode, setQrCode] = useState<string | null>(null);

    const { data, isLoading, error } = useQuery({
        queryKey: ['client-espace-qr', clientId],
        queryFn: () => fetchClientEspaceQr(clientId),
    });

    const inviteUrl = data?.inviteUrl ?? '';

    useEffect(() => {
        if (!inviteUrl) {
            setQrCode(null);
            return;
        }
        let cancelled = false;
        import('qrcode')
            .then((QRCodeModule) => {
                const QRCode = QRCodeModule.default || QRCodeModule;
                return QRCode.toDataURL(inviteUrl, { width: 512, margin: 2, errorCorrectionLevel: 'M' });
            })
            .then((url) => {
                if (!cancelled) setQrCode(url);
            })
            .catch((err: Error) => {
                if (!cancelled) openToast(tCommon('error'), err.message, { type: EToastType.ERROR });
            });
        return () => {
            cancelled = true;
        };
    }, [inviteUrl, openToast, tCommon]);

    const statusLabel =
        data?.status === 'ready'
            ? t('statusReady')
            : data?.status === 'needs_activation'
              ? t('statusNeedsActivation')
              : t('statusNeedsProfile');

    return (
        <Modal title={t('title')} subTitle={t('subtitle', { name: clientName })} canClose canCloseOnClickOutisde>
            <Div className="flex flex-col items-center gap-4">
                {isLoading || error ? (
                    <Div className="flex min-h-48 items-center justify-center">
                        {isLoading ? (
                            <Spinner color="text-primary-500" size={ESize.lg} />
                        ) : (
                            <Label variant={EVariantLabel.bodySmall} color="text-accent-600">
                                {error instanceof Error ? error.message : tCommon('error')}
                            </Label>
                        )}
                    </Div>
                ) : (
                    <>
                        <Div className="relative flex aspect-square w-full max-w-64 items-center justify-center rounded-2xl border border-gray-100 bg-white p-2">
                            {qrCode ? (
                                <Image
                                    src={qrCode}
                                    alt={t('qrAlt', { name: clientName })}
                                    width={256}
                                    height={256}
                                    unoptimized
                                    className="size-full object-contain"
                                />
                            ) : (
                                <Spinner color="text-primary-500" size={ESize.lg} />
                            )}
                        </Div>
                        <Label variant={EVariantLabel.caption} color="text-gray-500" className="text-center">
                            {statusLabel}
                        </Label>
                        <Div className="grid w-full gap-2 sm:grid-cols-3">
                            <Button
                                id="client-espace-qr-open"
                                type={EButtonType.primary}
                                size={EButtonSize.small}
                                text={t('open')}
                                onClick={() => window.open(inviteUrl, '_blank', 'noopener,noreferrer')}
                            />
                            <Button
                                id="client-espace-qr-copy"
                                type={EButtonType.secondary}
                                size={EButtonSize.small}
                                text={t('copy')}
                                onClick={() => {
                                    void navigator.clipboard
                                        .writeText(inviteUrl)
                                        .then(() =>
                                            openToast(tCommon('success'), t('copied'), {
                                                type: EToastType.SUCCESS,
                                            }),
                                        )
                                        .catch((err: Error) =>
                                            openToast(tCommon('error'), err.message, {
                                                type: EToastType.ERROR,
                                            }),
                                        );
                                }}
                            />
                            <Button
                                id="client-espace-qr-download"
                                type={EButtonType.secondary}
                                size={EButtonSize.small}
                                iconPosition="left"
                                icon={{ name: IconComponentsEnum.arrowDown, size: ESize.sm, color: 'text-primary-500' }}
                                text={t('download')}
                                disabled={!qrCode}
                                onClick={() => {
                                    if (!qrCode) return;
                                    const link = document.createElement('a');
                                    link.href = qrCode;
                                    link.download = `espace-${clientName.replaceAll(/\s+/g, '-')}.png`;
                                    link.click();
                                }}
                            />
                        </Div>
                    </>
                )}
            </Div>
        </Modal>
    );
}
