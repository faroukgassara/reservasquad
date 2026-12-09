'use client';

import { useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import Button from '@/components/Primitives/Button/Button';
import Icon from '@/components/Primitives/Icon/Icon';
import { EButtonSize, EButtonType, ESize, IconComponentsEnum } from '@/Enum/Enum';

/** A load that failed, with a way to try again. Never show "no results" or a spinner for an error. */
export default function ErrorState({
    onRetry,
    message,
    className,
}: Readonly<{ onRetry?: () => void; message?: string; className?: string }>) {
    const t = useTranslations('common');

    return (
        <div
            role="alert"
            className={twMerge('flex flex-col items-center gap-3 rounded-2xl border border-danger-100 bg-danger-25 p-6 text-center', className)}
        >
            <Icon name={IconComponentsEnum.alert} size={ESize.lg} color="text-danger-600" />
            <div>
                <p className="text-base font-semibold text-gray-900">{t('errorStateTitle')}</p>
                <p className="mt-1 text-sm text-gray-600">{message ?? t('errorStateBody')}</p>
            </div>
            {onRetry ? (
                <Button id="error-state-retry" type={EButtonType.secondary} size={EButtonSize.small} text={t('retry')} onClick={onRetry} />
            ) : null}
        </div>
    );
}
