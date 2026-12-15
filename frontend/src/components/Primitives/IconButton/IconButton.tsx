import type { MouseEvent } from 'react';
import { twMerge } from 'tailwind-merge';
import Icon from '@/components/Primitives/Icon/Icon';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import { ESize, IconComponentsEnum } from '@/Enum/Enum';
import type { ELabelColor } from '@/theme/labelColors';

export interface IIconButtonProps {
    id?: string;
    icon: keyof typeof IconComponentsEnum;
    /** Translated accessible name, also shown as the tooltip. */
    label: string;
    onClick: (event: MouseEvent<HTMLButtonElement>) => void;
    size?: ESize;
    color?: ELabelColor;
    className?: string;
    iconClassName?: string;
    disabled?: boolean;
    isLoading?: boolean;
}

/** An icon that does something: a real button, 44px on phones. */
export default function IconButton({
    id,
    icon,
    label,
    onClick,
    size = ESize.sm,
    color = 'text-gray-600',
    className,
    iconClassName,
    disabled,
    isLoading = false,
}: Readonly<IIconButtonProps>) {
    return (
        <button
            type="button"
            id={id}
            aria-label={label}
            title={label}
            disabled={disabled || isLoading}
            aria-busy={isLoading || undefined}
            onClick={onClick}
            className={twMerge(
                'inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors hover:bg-gray-100 sm:size-9',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
                'disabled:cursor-not-allowed disabled:opacity-50',
                className,
            )}
        >
            {isLoading ? (
                <Spinner size={size} color={color} />
            ) : (
                <Icon name={icon} size={size} color={color} className={iconClassName} />
            )}
        </button>
    );
}
