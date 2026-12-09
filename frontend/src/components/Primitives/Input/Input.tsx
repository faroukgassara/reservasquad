import useDisableNumberInputScroll from '@/hooks/useDisableNumberInputScroll';
import { EInputSize, EInputStatus, EInputType, ESize, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { forwardRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import IconButton from '../IconButton/IconButton';
import { twMerge } from 'tailwind-merge';
import { IInput } from '@/interfaces/IPrimitives/IInput/IInput';
import Label from '../Label/Label';
import Icon from '../Icon/Icon';
import { INPUT_SIZES, INPUT_STATUS_FIELD, INPUT_STATUS_HINT_COLOR, INPUT_STATUS_ICON_COLOR } from '@/common/Data/Data';

function resolveInputStatus(error?: boolean, status?: EInputStatus): EInputStatus {
    if (error) return EInputStatus.error;
    return status ?? EInputStatus.default;
}

/** Keeps digits and, for decimals, one separator written as a dot. */
function cleanNumber(raw: string, integer: boolean): string {
    if (integer) return raw.replace(/\D/g, '');
    const kept = raw.replace(/[^\d.,]/g, '');
    const last = Math.max(kept.lastIndexOf('.'), kept.lastIndexOf(','));
    if (last < 0) return kept;
    return `${kept.slice(0, last).replace(/[.,]/g, '')}.${kept.slice(last + 1)}`;
}

function getHorizontalPadding(
    size: EInputSize,
    hasLeftIcon: boolean,
    hasRightIcon: boolean,
): string {
    if (hasLeftIcon && hasRightIcon) {
        return size === EInputSize.large ? 'px-11' : 'px-10';
    }
    if (hasLeftIcon) {
        return size === EInputSize.large ? 'ps-11 pe-4' : 'ps-10 pe-3';
    }
    if (hasRightIcon) {
        return size === EInputSize.large ? 'ps-4 pe-11' : 'ps-3 pe-10';
    }
    return size === EInputSize.large ? 'px-4' : 'px-3';
}

function getFieldWrapperClassName({
    status,
    size,
    disabled,
    className,
}: {
    status: EInputStatus;
    size: EInputSize;
    disabled?: boolean;
    className?: string;
}): string {
    const sizeConfig = INPUT_SIZES[size];

    return twMerge(
        'relative flex w-full items-center rounded-xl border transition-colors duration-200',
        sizeConfig.field,
        INPUT_STATUS_FIELD[status],
        'has-[:autofill]:border-gray-300 has-[:autofill]:bg-gray-50 has-[:autofill]:transition-none',
        disabled && 'cursor-not-allowed border-gray-100 bg-gray-25 opacity-70 hover:border-gray-100',
        className,
    );
}

function getFieldClassName(
    size: EInputSize,
    hasLeftIcon: boolean,
    hasRightIcon: boolean,
    isTextArea = false,
): string {
    const sizeConfig = INPUT_SIZES[size];

    return twMerge(
        'min-w-0 flex-1 border-0 bg-transparent outline-none shadow-none ring-0',
        sizeConfig.text,
        'text-gray-900 placeholder:text-gray-400 ds-input-field',
        'disabled:cursor-not-allowed disabled:text-gray-400',
        getHorizontalPadding(size, hasLeftIcon, hasRightIcon),
        isTextArea ? 'w-full resize-none py-2.5' : 'py-0 leading-normal',
    );
}

const Input = forwardRef<HTMLInputElement, IInput>(
    (
        {
            error,
            status,
            size = EInputSize.medium,
            leftIcon,
            rightIcon,
            className = '',
            disabled,
            readOnly,
            isPassword,
            type,
            label,
            hintText,
            required,
            id,
            containerClassName = '',
            onChange,
            onClick,
            isTextArea = false,
            rows,
            placeholder,
            value,
            onKeyDown,
            onRightIconClick,
            suffix,
            name,
            autoComplete,
            inputMode,
            min,
            max,
            step,
            maxLength,
            autoFocus,
            pattern,
            rightIconLabel,
            'aria-label': ariaLabel,
        },
        ref,
    ) => {
        useDisableNumberInputScroll();
        const tCommon = useTranslations('common');

        // A password field starts masked even when the caller gives no `type`.
        const [inputType, setInputType] = useState(type ?? (isPassword ? EInputType.password : undefined));

        const resolvedStatus = resolveInputStatus(error, status);
        const sizeConfig = INPUT_SIZES[size];
        const showPasswordToggle = isPassword && !rightIcon;
        const hasRightSlot = Boolean(rightIcon || showPasswordToggle);
        const iconColor = INPUT_STATUS_ICON_COLOR[resolvedStatus];
        const hintColor = INPUT_STATUS_HINT_COLOR[resolvedStatus];

        const wrapperClassName = getFieldWrapperClassName({
            status: resolvedStatus,
            size,
            disabled,
            className,
        });

        const fieldClassName = getFieldClassName(size, Boolean(leftIcon), hasRightSlot, isTextArea);

        const isInteger = inputType === EInputType.intNumber;
        const isNumeric = isInteger || inputType === EInputType.number;

        // What is being typed ("12.") is kept on screen while the caller holds the same number (12).
        const [draft, setDraft] = useState<string | null>(null);
        const keepsDraft = isNumeric && draft !== null && (draft === String(value ?? '') || Number(draft) === Number(value));
        const shownValue = keepsDraft ? draft : value;

        const fieldId = isTextArea ? `${id}-textarea` : id;
        const hintId = `${id}-hint`;
        const isInvalid = resolvedStatus === EInputStatus.error;
        const describedProps = {
            'aria-invalid': isInvalid || undefined,
            'aria-describedby': hintText ? hintId : undefined,
            'aria-required': required || undefined,
            'aria-label': ariaLabel,
        };

        const handleOnChangeInput = (e: React.ChangeEvent<HTMLInputElement>) => {
            if (isNumeric) {
                const field = e.target;
                const raw = field.value;
                const previous = String(shownValue ?? '');
                const typedSecondSeparator =
                    raw.length === previous.length + 1 && (raw.match(/[.,]/g)?.length ?? 0) > 1;
                const cleaned = typedSecondSeparator ? previous : cleanNumber(raw, isInteger);
                if (cleaned !== raw) {
                    const caret = Math.max(0, (field.selectionStart ?? raw.length) - (raw.length - cleaned.length));
                    field.value = cleaned;
                    field.setSelectionRange(caret, caret);
                }
                setDraft(cleaned);
            }
            onChange?.(e);
        };

        const renderLabel = () => {
            if (!label) return null;

            return (
                <Label htmlFor={fieldId} className="mb-1.5" variant={EVariantLabel.bodySmall} color="text-gray-900">
                    {label}
                    {required && (
                        <span aria-hidden="true">
                            <Label color="text-primary-500" className="align-middle" variant={EVariantLabel.bodySmall}>
                                *
                            </Label>
                        </span>
                    )}
                </Label>
            );
        };

        const renderHintText = () => {
            if (!hintText) return null;

            return (
                <div id={hintId} role={isInvalid ? 'alert' : undefined} className="mt-1.5 flex items-center gap-1.5">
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

        const renderLeftIcon = () => {
            if (!leftIcon) return null;

            return (
                <Icon
                    color={iconColor}
                    className={twMerge('pointer-events-none absolute top-1/2 -translate-y-1/2', sizeConfig.iconLeft)}
                    name={leftIcon}
                    size={sizeConfig.iconSize}
                />
            );
        };

        const renderRightIcon = () => {
            if (showPasswordToggle) {
                const masked = inputType === EInputType.password;
                return (
                    <IconButton
                        icon={masked ? IconComponentsEnum.eye : IconComponentsEnum.eyeClose}
                        label={tCommon(masked ? 'showPassword' : 'hidePassword')}
                        onClick={() => setInputType(masked ? EInputType.text : EInputType.password)}
                        color={iconColor}
                        size={sizeConfig.iconSize}
                        disabled={disabled}
                        className="absolute end-0 top-0 h-full w-11 sm:h-full sm:w-11"
                    />
                );
            }

            if (!rightIcon) return null;

            if (onRightIconClick) {
                return (
                    <IconButton
                        icon={rightIcon}
                        label={rightIconLabel ?? label ?? placeholder ?? ''}
                        onClick={onRightIconClick}
                        color={iconColor}
                        size={sizeConfig.iconSize}
                        disabled={disabled}
                        className="absolute end-0 top-0 h-full w-11 sm:h-full sm:w-11"
                    />
                );
            }

            return (
                <Icon
                    color={iconColor}
                    className={twMerge('pointer-events-none absolute top-1/2 -translate-y-1/2 select-none', sizeConfig.iconRight)}
                    name={rightIcon}
                    size={sizeConfig.iconSize}
                />
            );
        };

        return (
            <div className={twMerge('flex w-full flex-col', containerClassName)}>
                {renderLabel()}
                <div
                    className={twMerge(
                        wrapperClassName,
                        isTextArea && (size === EInputSize.large ? 'h-auto min-h-28' : 'h-auto min-h-24'),
                    )}
                >
                    {renderLeftIcon()}
                    {isTextArea ? (
                        <textarea
                            ref={ref as React.Ref<HTMLTextAreaElement>}
                            className={fieldClassName}
                            disabled={disabled}
                            id={fieldId}
                            name={name}
                            maxLength={maxLength}
                            autoFocus={autoFocus}
                            {...describedProps}
                            readOnly={readOnly}
                            rows={rows}
                            value={value}
                            placeholder={placeholder}
                            onChange={(e) => {
                                onChange?.(e as unknown as React.ChangeEvent<HTMLInputElement>);
                            }}
                        />
                    ) : (
                        <input
                            ref={ref}
                            type={isNumeric ? 'text' : inputType}
                            inputMode={inputMode ?? (isInteger ? 'numeric' : isNumeric ? 'decimal' : undefined)}
                            name={name}
                            autoComplete={autoComplete}
                            min={min}
                            max={max}
                            step={step}
                            maxLength={maxLength}
                            autoFocus={autoFocus}
                            pattern={pattern}
                            {...describedProps}
                            className={fieldClassName}
                            disabled={disabled}
                            id={id}
                            readOnly={readOnly}
                            value={shownValue}
                            placeholder={placeholder}
                            onClick={onClick}
                            onChange={handleOnChangeInput}
                            onKeyDown={onKeyDown}
                            onBlur={() => setDraft(null)}
                        />
                    )}
                    {renderRightIcon()}
                    {suffix ? <div className="flex shrink-0 items-center pe-1">{suffix}</div> : null}
                </div>
                {renderHintText()}
            </div>
        );
    },
);

Input.displayName = 'Input';

export default Input;
