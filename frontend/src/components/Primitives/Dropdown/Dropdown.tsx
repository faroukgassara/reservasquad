import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import { EBadgeSize, EBadgeType, EInputSize, EInputStatus, EInputType, ESize, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import Label from '../Label/Label';
import IDropdown, { IDropdownOption } from '@/interfaces/IPrimitives/IDropdown/IDropdown';
import Badge from '@/components/Primitives/Badge/Badge';
import Icon from '../Icon/Icon';
import Spinner from '../Spinner/Spinner';
import Input from '@/components/Primitives/Input/Input';
import { useFloatingPopover } from '@/components/Primitives/DatePicker/useFloatingPopover';
import { INPUT_SIZES, INPUT_STATUS_FIELD, INPUT_STATUS_ICON_COLOR, INPUT_STATUS_HINT_COLOR } from '@/common/Data/Data';

function resolveInputStatus(error?: boolean, status?: EInputStatus): EInputStatus {
    if (error) return EInputStatus.error;
    return status ?? EInputStatus.default;
}

function getTriggerHorizontalPadding(
    size: EInputSize,
    hasLeftIcon: boolean,
): string {
    if (hasLeftIcon) {
        return size === EInputSize.large ? 'ps-11 pe-11' : 'ps-10 pe-10';
    }
    return size === EInputSize.large ? 'ps-4 pe-11' : 'ps-3 pe-10';
}

function getMultiTriggerHeightClass(size: EInputSize): string {
    if (size === EInputSize.large) return 'h-auto min-h-12 py-1';
    if (size === EInputSize.small) return 'h-auto min-h-8 py-1';
    return 'h-auto min-h-10 py-1';
}

function getTriggerWrapperClassName({
    status,
    size,
    disabled,
    hasValue,
    isOpen,
    isMultiple,
    hasSelectedBadges,
    className,
}: {
    status: EInputStatus;
    size: EInputSize;
    disabled?: boolean;
    hasValue: boolean;
    isOpen: boolean;
    isMultiple: boolean;
    hasSelectedBadges: boolean;
    className?: string;
}): string {
    const sizeConfig = INPUT_SIZES[size];

    return twMerge(
        'relative flex w-full items-center rounded-xl border bg-white text-start transition-colors duration-200',
        isMultiple && hasSelectedBadges ? getMultiTriggerHeightClass(size) : sizeConfig.field,
        INPUT_STATUS_FIELD[status],
        status === EInputStatus.default && hasValue && !disabled && 'border-gray-400 bg-gray-50',
        disabled && 'cursor-not-allowed border-gray-200 bg-gray-50 opacity-60 hover:border-gray-200',
        !disabled && 'cursor-pointer',
        isOpen && 'border-2',
        className,
    );
}

const DropdownFieldLabel = ({
    label,
    required,
    fieldId,
}: {
    label: string;
    required?: boolean;
    fieldId: string;
}) => (
    <Label htmlFor={fieldId} className="mb-1.5" variant={EVariantLabel.bodySmall} color="text-gray-900">
        {label}
        {required && (
            <Label color="text-primary-500" className="align-middle" variant={EVariantLabel.bodySmall}>
                *
            </Label>
        )}
    </Label>
);

const DropdownHint = ({ id, hintText, error, status }: { id: string; hintText: string; error?: boolean; status?: EInputStatus }) => {
    const resolvedStatus = resolveInputStatus(error, status);
    const hintColor = INPUT_STATUS_HINT_COLOR[resolvedStatus];

    return (
        <div id={id} role={resolvedStatus === EInputStatus.error ? 'alert' : undefined} className="mt-1.5 flex items-center gap-1.5">
            <Icon
                color={hintColor}
                name={IconComponentsEnum.info}
                size={ESize.xs}
            />
            <Label variant={EVariantLabel.hint} color={hintColor}>
                {hintText}
            </Label>
        </div>
    );
};

const DropdownOptionItem = ({
    option,
    isSelected,
    onSelect,
}: {
    option: IDropdownOption;
    isSelected: boolean;
    onSelect: () => void;
}) => (
    <button
        type="button"
        role="option"
        aria-selected={isSelected}
        tabIndex={-1}
        onClick={onSelect}
        className={twMerge(
            'flex w-full items-center justify-between gap-2 px-3 py-2 text-start text-sm text-gray-900',
            'cursor-pointer transition-colors hover:bg-primary-50 focus:bg-primary-50 focus:outline-none',
            isSelected && 'bg-gray-50',
        )}
    >
        <span className="flex min-w-0 items-center gap-2">
            {option.icon && <span className="shrink-0">{option.icon}</span>}
            <span className="truncate">{option.label}</span>
        </span>
        {isSelected && (
            <Icon name={IconComponentsEnum.check} size={ESize.sm} color="text-primary-600" className="shrink-0" />
        )}
    </button>
);

function isMultipleValue(value: IDropdown['value']): value is (string | number)[] {
    return Array.isArray(value);
}

function toSelectedValues(value: IDropdown['value']): (string | number)[] {
    if (Array.isArray(value)) return value;
    if (value !== undefined) return [value];
    return [];
}

function getSingleTriggerLabel(
    selectedValues: (string | number)[],
    options: IDropdownOption[],
): string | undefined {
    const selected = options.find((option) => option.value === selectedValues[0]);
    return selected?.label;
}

const Dropdown = ({
    id,
    label,
    ariaLabel,
    required,
    error,
    status,
    size = EInputSize.medium,
    hintText,
    disabled,
    isLoading = false,
    className,
    placeholder,
    containerClassName,
    leftIcon,
    options,
    value,
    onChange,
    searchable = false,
}: IDropdown) => {
    const tCommon = useTranslations('common');
    const generatedId = useId();
    const fieldId = id || generatedId;
    const searchId = `${fieldId}-search`;
    const listId = `${fieldId}-list`;
    const valueId = `${fieldId}-value`;
    const hintId = `${fieldId}-hint`;
    const [search, setSearch] = useState('');
    const [isOpen, setIsOpen] = useState(false);
    const [width, setWidth] = useState(0);
    const anchorRef = useRef<HTMLDivElement>(null);
    const { mounted, triggerRef, popoverRef, popoverStyle, isPositioned } = useFloatingPopover(isOpen);

    const isMultiple = isMultipleValue(value);
    const selectedValues = useMemo(() => toSelectedValues(value), [value]);
    const selectedOptions = useMemo(
        () => options.filter((option) => selectedValues.includes(option.value)),
        [options, selectedValues],
    );
    const hideSelected = searchable && isMultiple;
    const hasSelectedBadges = isMultiple && selectedOptions.length > 0;
    const displayLabel = isMultiple ? undefined : getSingleTriggerLabel(selectedValues, options);
    const placeholderText = placeholder || tCommon('select');

    const visibleOptions = useMemo(() => {
        const query = search.trim().toLowerCase();
        return options.filter((option) => {
            if (hideSelected && selectedValues.includes(option.value)) return false;
            if (!query) return true;
            return option.label.toLowerCase().includes(query);
        });
    }, [options, search, selectedValues, hideSelected]);

    const open = () => {
        if (disabled) return;
        setWidth(anchorRef.current?.offsetWidth ?? 0);
        setIsOpen(true);
    };

    const close = useCallback((refocus: boolean) => {
        setIsOpen(false);
        setSearch('');
        if (refocus) triggerRef.current?.focus();
    }, [triggerRef]);

    useEffect(() => {
        if (!isOpen) return;
        const onMouseDown = (event: MouseEvent) => {
            const target = event.target as Node;
            if (anchorRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
            close(false);
        };
        document.addEventListener('mousedown', onMouseDown);
        return () => document.removeEventListener('mousedown', onMouseDown);
    }, [isOpen, close, popoverRef]);

    const optionNodes = () =>
        Array.from(popoverRef.current?.querySelectorAll<HTMLButtonElement>('[role="option"]') ?? []);

    // Focus moves into the list once it is on screen (the popover is hidden until it is placed).
    useEffect(() => {
        if (!isPositioned) return;
        const popover = popoverRef.current;
        if (searchable) {
            // Not on touch screens: it would raise the keyboard over the list.
            if (window.matchMedia('(pointer: fine)').matches) popover?.querySelector('input')?.focus({ preventScroll: true });
            return;
        }
        const target = popover?.querySelector<HTMLElement>('[aria-selected="true"]') ?? popover?.querySelector<HTMLElement>('[role="option"]');
        target?.focus({ preventScroll: true });
    }, [isPositioned, searchable, popoverRef]);

    const scrollToSelected = useCallback((list: HTMLDivElement | null) => {
        const selected = list?.querySelector<HTMLElement>('[aria-selected="true"]');
        if (!list || !selected) return;
        const offset = selected.offsetTop - list.offsetTop;
        list.scrollTop = offset - list.clientHeight / 2 + selected.offsetHeight / 2;
    }, []);

    const select = (picked: string | number) => {
        if (!isMultiple) {
            onChange?.(picked);
            close(true);
            return;
        }
        if (hideSelected) {
            if (!selectedValues.includes(picked)) onChange?.([...selectedValues, picked]);
            setSearch('');
            // The picked option leaves the list: keep the focus in the popover.
            popoverRef.current?.querySelector('input')?.focus({ preventScroll: true });
            return;
        }
        onChange?.(
            selectedValues.includes(picked)
                ? selectedValues.filter((item) => item !== picked)
                : [...selectedValues, picked],
        );
    };

    const onTriggerKeyDown = (event: React.KeyboardEvent) => {
        if (isOpen && event.key === 'Escape') {
            event.preventDefault();
            close(true);
        } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (isOpen) optionNodes()[0]?.focus();
            else open();
        }
    };

    const onPopoverKeyDown = (event: React.KeyboardEvent) => {
        if (event.key === 'Escape') {
            event.preventDefault();
            close(true);
            return;
        }
        // The browser then tabs on from the trigger.
        if (event.key === 'Tab') {
            close(true);
            return;
        }
        const inSearch = event.target instanceof HTMLInputElement;
        if (inSearch && event.key === 'Enter') {
            event.preventDefault();
            if (visibleOptions[0]) select(visibleOptions[0].value);
            return;
        }
        const nodes = optionNodes();
        const current = nodes.indexOf(event.target as HTMLButtonElement);
        let next: number | undefined;
        if (event.key === 'ArrowDown') next = current + 1;
        else if (event.key === 'ArrowUp') next = current - 1;
        else if (event.key === 'Home' && !inSearch) next = 0;
        else if (event.key === 'End' && !inSearch) next = nodes.length - 1;
        if (next === undefined || nodes.length === 0) return;
        event.preventDefault();
        nodes[(next + nodes.length) % nodes.length].focus();
    };

    const resolvedStatus = resolveInputStatus(error, status);
    const sizeConfig = INPUT_SIZES[size];
    const iconColor = INPUT_STATUS_ICON_COLOR[resolvedStatus];
    const boxClassName = getTriggerWrapperClassName({
        status: resolvedStatus,
        size,
        disabled,
        hasValue: isMultiple ? hasSelectedBadges : Boolean(displayLabel),
        isOpen,
        isMultiple,
        hasSelectedBadges,
        className,
    });
    const triggerProps = {
        type: 'button' as const,
        id: fieldId,
        disabled,
        'aria-haspopup': 'listbox' as const,
        'aria-busy': isLoading || undefined,
        'aria-expanded': isOpen,
        'aria-controls': isOpen ? listId : undefined,
        onClick: () => (isOpen ? close(false) : open()),
        onKeyDown: onTriggerKeyDown,
    };
    const icons = (
        <>
            {leftIcon && (
                <Icon
                    color={iconColor}
                    className={twMerge('pointer-events-none absolute top-1/2 -translate-y-1/2', sizeConfig.iconLeft)}
                    name={leftIcon}
                    size={sizeConfig.iconSize}
                />
            )}
            {isLoading ? (
                <Spinner
                    color={iconColor}
                    className={twMerge('pointer-events-none absolute top-1/2 -translate-y-1/2', sizeConfig.iconRight)}
                    size={sizeConfig.iconSize}
                />
            ) : (
                <Icon
                    name={isOpen ? IconComponentsEnum.chevronUp : IconComponentsEnum.chevronDown}
                    color={iconColor}
                    className={twMerge('pointer-events-none absolute top-1/2 -translate-y-1/2', sizeConfig.iconRight)}
                    size={sizeConfig.iconSize}
                />
            )}
        </>
    );
    const padding = getTriggerHorizontalPadding(size, Boolean(leftIcon));

    return (
        <div className={twMerge('relative flex w-full flex-col', containerClassName)}>
            {label && <DropdownFieldLabel label={label} required={required} fieldId={fieldId} />}

            <div ref={anchorRef} className="relative w-full">
                {isMultiple ? (
                    // The trigger lies under the badges: their remove buttons cannot sit inside another button.
                    <div className={boxClassName}>
                        <button
                            {...triggerProps}
                            ref={triggerRef}
                            aria-label={label ? undefined : (ariaLabel ?? placeholderText)}
                            className="absolute inset-0 cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-primary-500 disabled:cursor-not-allowed"
                        />
                        {icons}
                        <div className={twMerge('pointer-events-none relative flex min-w-0 flex-1 items-center', padding, hasSelectedBadges && 'flex-wrap gap-1')}>
                            {hasSelectedBadges ? (
                                selectedOptions.map((option) => (
                                    <span key={option.value} className="pointer-events-auto">
                                        <Badge
                                            id={`${fieldId}-badge-${option.value}`}
                                            text={option.label}
                                            type={EBadgeType.revprimary}
                                            size={EBadgeSize.tiny}
                                            isDismissible={!disabled}
                                            onDismiss={() => onChange?.(selectedValues.filter((item) => item !== option.value))}
                                        />
                                    </span>
                                ))
                            ) : (
                                <Label variant={EVariantLabel.bodySmall} color="text-gray-400" className="truncate">
                                    {placeholderText}
                                </Label>
                            )}
                        </div>
                    </div>
                ) : (
                    <button
                        {...triggerProps}
                        ref={triggerRef}
                        aria-label={label ? undefined : ariaLabel}
                        aria-describedby={hintText ? `${valueId} ${hintId}` : valueId}
                        aria-invalid={resolvedStatus === EInputStatus.error || undefined}
                        className={boxClassName}
                    >
                        {icons}
                        <span id={valueId} className={twMerge('flex h-full min-w-0 flex-1 items-center', padding, sizeConfig.text)}>
                            <Label
                                variant={EVariantLabel.bodySmall}
                                color={displayLabel ? 'text-gray-900' : 'text-gray-400'}
                                className="truncate leading-none"
                            >
                                {displayLabel || placeholderText}
                            </Label>
                        </span>
                    </button>
                )}
            </div>

            {isOpen && mounted &&
                createPortal(
                    <div
                        ref={popoverRef}
                        data-floating
                        style={{ ...popoverStyle, width: width || undefined }}
                        onKeyDown={onPopoverKeyDown}
                        className="flex min-w-40 flex-col overflow-hidden rounded-lg border border-gray-200 bg-white shadow-lg"
                    >
                        {searchable && (
                            <div className="border-b border-gray-100 p-2">
                                <Input
                                    id={searchId}
                                    type={EInputType.text}
                                    size={size}
                                    aria-label={tCommon('search')}
                                    placeholder={`${tCommon('search')}…`}
                                    value={search}
                                    onChange={(event: React.ChangeEvent<HTMLInputElement>) => setSearch(event.target.value)}
                                />
                            </div>
                        )}

                        <div
                            ref={scrollToSelected}
                            id={listId}
                            role="listbox"
                            aria-label={label || ariaLabel || placeholderText}
                            aria-multiselectable={isMultiple || undefined}
                            className="max-h-48 overflow-y-auto py-1"
                        >
                            {visibleOptions.map((option) => (
                                <DropdownOptionItem
                                    key={option.value}
                                    option={option}
                                    isSelected={selectedValues.includes(option.value)}
                                    onSelect={() => select(option.value)}
                                />
                            ))}
                        </div>
                        {(isLoading || visibleOptions.length === 0) && (
                            <div role={isLoading ? 'status' : undefined} className="flex items-center gap-2 px-3 py-3 text-sm text-gray-400">
                                {isLoading ? <Spinner size={ESize.xs} color="text-primary-500" /> : null}
                                {isLoading
                                    ? tCommon('loading')
                                    : search
                                      ? tCommon('noResults')
                                      : tCommon(hideSelected && options.length > 0 ? 'allSelected' : 'noOptions')}
                            </div>
                        )}
                    </div>,
                    document.body,
                )}

            {hintText && <DropdownHint id={hintId} hintText={hintText} error={error} status={status} />}
        </div>
    );
};

export default Dropdown;
