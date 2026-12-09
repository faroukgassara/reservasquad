'use client';

import { useTranslations } from 'next-intl';
import Button from '@/components/Primitives/Button/Button';
import Icon from '@/components/Primitives/Icon/Icon';
import { EButtonSize, EButtonType, ESize, IconComponentsEnum } from '@/Enum/Enum';

export interface IFilterChip {
    key: string;
    label: string;
    onRemove: () => void;
}

/** The filters in use, each removable, with one button to clear them all. */
export default function FilterChips({ chips, onReset }: Readonly<{ chips: IFilterChip[]; onReset: () => void }>) {
    const tCommon = useTranslations('common');
    if (chips.length === 0) return null;

    return (
        <div className="flex flex-wrap items-center gap-2">
            {chips.map((chip) => (
                <button
                    key={chip.key}
                    type="button"
                    onClick={chip.onRemove}
                    aria-label={`${tCommon('clear')} : ${chip.label}`}
                    className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-primary-200 bg-primary-25 px-3 text-sm text-primary-700 hover:bg-primary-50 focus-visible:outline-2 focus-visible:outline-primary-500"
                >
                    <span className="max-w-56 truncate">{chip.label}</span>
                    <Icon name={IconComponentsEnum.close} size={ESize.xs} color="text-primary-600" />
                </button>
            ))}
            <Button
                id="filters-reset"
                type={EButtonType.tertiary}
                size={EButtonSize.small}
                text={tCommon('reset')}
                onClick={onReset}
            />
        </div>
    );
}
