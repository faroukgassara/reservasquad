'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import { EInputSize, EInputStatus, ESize, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { INPUT_SIZES, INPUT_STATUS_FIELD, INPUT_STATUS_HINT_COLOR, INPUT_STATUS_ICON_COLOR } from '@/common/Data/Data';
import { formatDateDisplay, hasDateValue, resolveInputStatus } from './datePicker.utils';
import Label from '../Label/Label';
import Icon from '../Icon/Icon';
import DatePickerCalendar from './DatePickerCalendar';
import { useFloatingDialog } from './useFloatingPopover';

export interface IDatePickerFieldProps {
    id: string;
    label?: string;
    required?: boolean;
    prefix?: string;
    value?: string;
    min?: string;
    max?: string;
    disabled?: boolean;
    error?: boolean;
    status?: EInputStatus;
    size?: EInputSize;
    className?: string;
    containerClassName?: string;
    placeholder?: string;
    hintText?: string;
    onChange?: (value: string) => void;
}

function getDateFieldWrapperClassName({
    status,
    size,
    disabled,
    hasValue,
    isOpen,
    className,
}: {
    status: EInputStatus;
    size: EInputSize;
    disabled?: boolean;
    hasValue: boolean;
    isOpen: boolean;
    className?: string;
}): string {
    const sizeConfig = INPUT_SIZES[size];

    return twMerge(
        'relative flex w-full min-w-0 items-center rounded-xl border bg-white text-start transition-colors duration-200',
        sizeConfig.field,
        INPUT_STATUS_FIELD[status],
        status === EInputStatus.default && hasValue && !disabled && 'border-gray-400 bg-gray-50',
        disabled && 'cursor-not-allowed border-gray-200 bg-gray-50 opacity-60 hover:border-gray-200',
        !disabled && 'cursor-pointer',
        isOpen && 'border-2',
        className,
    );
}

const DatePickerField = ({
    id,
    label,
    required,
    prefix,
    value,
    min,
    max,
    disabled,
    error,
    status,
    size = EInputSize.medium,
    className,
    containerClassName,
    placeholder,
    hintText,
    onChange,
}: IDatePickerFieldProps) => {
    const tCommon = useTranslations('common');
    const [isOpen, setIsOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);
    const { mounted, triggerRef, popoverRef, popoverStyle, attachPopover } = useFloatingDialog(isOpen, () => setIsOpen(false));
    const resolvedStatus = resolveInputStatus(error, status);
    const sizeConfig = INPUT_SIZES[size];
    const iconColor = INPUT_STATUS_ICON_COLOR[resolvedStatus];
    const filled = hasDateValue(value);
    const displayValue = formatDateDisplay(value);
    const calendarId = useId();

    const handleClickOutside = useCallback((event: MouseEvent) => {
        const target = event.target as Node;
        if (containerRef.current?.contains(target) || popoverRef.current?.contains(target)) {
            return;
        }
        setIsOpen(false);
    }, [popoverRef]);

    useEffect(() => {
        if (!isOpen) return;

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isOpen, handleClickOutside]);

    const handleChange = (nextValue: string) => {
        onChange?.(nextValue);
        setIsOpen(false);
    };

    const calendarPopover =
        isOpen && !disabled && mounted
            ? createPortal(
                  <div
                      ref={attachPopover}
                      id={calendarId}
                      role="dialog"
                      data-floating
                      aria-label={tCommon('calendar')}
                      style={popoverStyle}
                      className="w-max max-w-[calc(100vw-1rem)]"
                  >
                      <DatePickerCalendar
                          value={value}
                          min={min}
                          max={max}
                          onChange={handleChange}
                          onClose={() => setIsOpen(false)}
                      />
                  </div>,
                  document.body,
              )
            : null;

    return (
        <div
            ref={containerRef}
            className={twMerge('relative flex w-full min-w-0 flex-col', containerClassName)}
        >
            {label ? (
                <Label htmlFor={id} className="mb-1.5" variant={EVariantLabel.bodySmall} color="text-gray-900">
                    {label}
                    {required ? (
                        <Label color="text-primary-500" className="align-middle" variant={EVariantLabel.bodySmall}>
                            *
                        </Label>
                    ) : null}
                </Label>
            ) : null}

            <div className="relative w-full min-w-0">
                <button
                    ref={triggerRef}
                    id={id}
                    type="button"
                    disabled={disabled}
                    aria-expanded={isOpen}
                    aria-haspopup="dialog"
                    aria-controls={isOpen ? calendarId : undefined}
                    aria-describedby={hintText ? `${id}-value ${id}-hint` : `${id}-value`}
                    aria-invalid={resolvedStatus === EInputStatus.error || undefined}
                    onClick={() => !disabled && setIsOpen((open) => !open)}
                    className={getDateFieldWrapperClassName({
                        status: resolvedStatus,
                        size,
                        disabled,
                        hasValue: filled,
                        isOpen,
                        className,
                    })}
                >
                    {prefix ? (
                        <Label
                            variant={EVariantLabel.bodySmall}
                            color={filled ? 'text-gray-900' : 'text-gray-500'}
                            className={twMerge(
                                'pointer-events-none shrink-0 whitespace-nowrap',
                                size === EInputSize.large ? 'ps-4' : 'ps-3',
                            )}
                        >
                            {prefix} :
                        </Label>
                    ) : null}
                    <Label
                        id={`${id}-value`}
                        variant={EVariantLabel.bodySmall}
                        color={filled ? 'text-gray-900' : 'text-gray-400'}
                        className={twMerge(
                            'min-w-0 flex-1 truncate text-start leading-none',
                            !prefix && (size === EInputSize.large ? 'ps-4' : 'ps-3'),
                            size === EInputSize.large ? 'pe-11' : 'pe-10',
                            sizeConfig.text,
                        )}
                    >
                        {displayValue || (placeholder ?? tCommon('datePlaceholder'))}
                    </Label>
                    <Icon
                        name={IconComponentsEnum.calendar}
                        color={iconColor}
                        className={twMerge('pointer-events-none absolute top-1/2 -translate-y-1/2', sizeConfig.iconRight)}
                        size={sizeConfig.iconSize}
                    />
                </button>
            </div>

            {hintText ? (
                <div id={`${id}-hint`} role={resolvedStatus === EInputStatus.error ? 'alert' : undefined} className="mt-1.5 flex items-center gap-1.5">
                    <Icon color={INPUT_STATUS_HINT_COLOR[resolvedStatus]} name={IconComponentsEnum.info} size={ESize.xs} />
                    <Label variant={EVariantLabel.hint} color={INPUT_STATUS_HINT_COLOR[resolvedStatus]}>
                        {hintText}
                    </Label>
                </div>
            ) : null}

            {calendarPopover}
        </div>
    );
};

export default DatePickerField;
