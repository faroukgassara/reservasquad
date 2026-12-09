import { memo, type ReactNode } from 'react';
import { twMerge } from 'tailwind-merge';
import Icon from '@/components/Primitives/Icon/Icon';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import { EButtonSize, EButtonType, ESize } from '@/Enum/Enum';
import type { ELabelColor } from '@/theme/labelColors';
import IButton from '@/interfaces/IPrimitives/IButton/IButton';
import { BUTTON_SIZES, ICON_ONLY_SIZES, TYPE_VARIANT_CLASSES } from '@/common/Data/Data';

const Button = memo(function Button({
  text,
  icon,
  iconPosition = 'left',
  size = EButtonSize.medium,
  type = EButtonType.primary,
  htmlType = 'button',
  disabled = false,
  isLoading = false,
  onClick,
  className = '',
  id,
  spinnerColor,
  spinnerSize = ESize.md,
  'aria-label': ariaLabel,
  'aria-expanded': ariaExpanded,
}: IButton) {
  const isIconOnly = iconPosition === 'only' && Boolean(icon);

  const buttonClassName = twMerge(
    [
      'ds-btn relative flex items-center justify-center whitespace-nowrap transition-colors duration-200',
      ...(isIconOnly
        ? [ICON_ONLY_SIZES[size], 'rounded-full']
        : [BUTTON_SIZES[size], 'rounded-xl py-2']),
      TYPE_VARIANT_CLASSES[type],
      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2',
      className,
    ]
      .filter((c): c is string => Boolean(c))
      .join(' '),
  );

  // While loading, the content stays in place (invisible) so the button keeps its width and name.
  let content: ReactNode;
  if (isIconOnly && icon) {
    content = (
      <span className={twMerge('flex', isLoading && 'opacity-0')}>
        <Icon
          name={icon.name}
          size={icon.size}
          color={icon.color}
        />
      </span>
    );
  } else {
    content = (
      <span
        className={twMerge(
          'relative flex w-full items-center justify-center gap-1',
          iconPosition === 'right' && 'flex-row-reverse',
          isLoading && 'opacity-0',
        )}
      >
        {icon && (
          <Icon
            name={icon.name}
            size={icon.size}
            color={icon.color}
          />
        )}
        {text}
      </span>
    );
  }

  const isDisabled = disabled || isLoading;

  return (
    <button
      type={htmlType}
      className={buttonClassName}
      disabled={isDisabled}
      aria-busy={isLoading || undefined}
      onClick={isDisabled ? undefined : onClick}
      id={id}
      aria-label={ariaLabel}
      aria-expanded={ariaExpanded}
    >
      {content}
      {isLoading && (
        <span className="absolute inset-0 flex items-center justify-center">
          <Spinner
            size={icon?.size || spinnerSize || ESize.md}
            color={spinnerColor as ELabelColor}
          />
        </span>
      )}
    </button>
  );
});

export default Button;
