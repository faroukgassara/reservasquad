'use client';

import { useTranslations } from 'next-intl';
import Button from '@/components/Primitives/Button/Button';
import { EButtonSize, EButtonType, ESize, IconComponentsEnum } from '@/Enum/Enum';

/** The back arrow beside a page title. It points right in Arabic, where pages read from right to left. */
export default function BackButton({ id, onClick }: Readonly<{ id: string; onClick: () => void }>) {
    const t = useTranslations('common');
    return (
        <Button
            id={id}
            type={EButtonType.tertiary}
            size={EButtonSize.medium}
            iconPosition="only"
            icon={{ name: IconComponentsEnum.arrowLeft, size: ESize.md, color: 'text-primary-600' }}
            onClick={onClick}
            aria-label={t('back')}
            className="mt-0.5 shrink-0 border-none bg-gray-100 hover:bg-gray-100 hover:opacity-70 rtl:-scale-x-100"
        />
    );
}
