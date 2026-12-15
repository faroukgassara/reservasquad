'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import Label from '@/components/Primitives/Label/Label';
import { useToast } from '@/contexts/ToastContext';
import { EButtonType, EToastType, EVariantLabel } from '@/Enum/Enum';
import { disablePush, enablePush, getPushStatus, PushSetupError, type PushStatus } from '@/lib/push-notifications';

/** "Notifications" block on the student profile: turns push on or off for this device. */
export default function EspacePushSettings() {
    const t = useTranslations('espace.push');
    const tCommon = useTranslations('common');
    const { openToast } = useToast();
    const [status, setStatus] = useState<PushStatus | null>(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        let cancelled = false;
        void getPushStatus().then((next) => {
            if (!cancelled) setStatus(next);
        });
        return () => {
            cancelled = true;
        };
    }, []);

    const turnOn = async () => {
        setBusy(true);
        try {
            await enablePush();
            setStatus('on');
            openToast(t('enabledTitle'), t('enabledBody'), { type: EToastType.SUCCESS });
        } catch (error) {
            const reason = error instanceof PushSetupError ? error.reason : 'failed';
            if (reason === 'denied') setStatus('denied');
            openToast(tCommon('error'), t(`error.${reason}`), { type: EToastType.ERROR });
        } finally {
            setBusy(false);
        }
    };

    const turnOff = async () => {
        setBusy(true);
        try {
            await disablePush();
            setStatus('off');
        } catch {
            openToast(tCommon('error'), t('error.failed'), { type: EToastType.ERROR });
        } finally {
            setBusy(false);
        }
    };

    if (status === null || status === 'unsupported' || status === 'no-worker') return null;

    return (
        <Div className="mt-6 border-t border-gray-200 pt-6">
            <Label as="h2" variant={EVariantLabel.h6} color="text-gray-900" className="block">
                {t('title')}
            </Label>
            <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="mb-4 mt-1 block">
                {status === 'on'
                    ? t('onBody')
                    : status === 'denied'
                      ? t('deniedBody')
                      : status === 'ios-install-first'
                        ? t('iosBody')
                        : t('offBody')}
            </Label>
            {status === 'off' ? (
                <Button
                    id="espace-push-enable"
                    type={EButtonType.primary}
                    text={t('enable')}
                    isLoading={busy}
                    loadingText={t('working')}
                    className="w-full justify-center tablet:w-auto"
                    onClick={() => void turnOn()}
                />
            ) : null}
            {status === 'on' ? (
                <Button
                    id="espace-push-disable"
                    type={EButtonType.secondary}
                    text={t('disable')}
                    isLoading={busy}
                    loadingText={t('working')}
                    className="w-full justify-center tablet:w-auto"
                    onClick={() => void turnOff()}
                />
            ) : null}
        </Div>
    );
}
