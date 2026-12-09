import type { ReactNode } from 'react';
import Div from '@/components/Primitives/Div/Div';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import Skeleton from '@/components/Primitives/Skeleton/Skeleton';
import { ESize, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import type { ELabelColor } from '@/theme/labelColors';

export interface IStatCard {
    icon: IconComponentsEnum;
    iconBg: string;
    iconColor: ELabelColor;
    label: string;
    value: string;
    action?: ReactNode;
    isLoading?: boolean;
    className?: string;
    /** A smaller tile for secondary figures: about half the height. */
    compact?: boolean;
}

const StatCard = ({
    icon,
    iconBg,
    iconColor,
    label,
    value,
    action,
    isLoading = false,
    className = '',
    compact = false,
}: IStatCard) => {
    return (
        <Div
            className={`relative border border-gray-200 bg-white ${compact ? 'rounded-xl px-3 py-2.5' : 'rounded-2xl p-4'} ${className}`}
        >
            <Div className={`flex items-center ${compact ? 'gap-2.5' : 'gap-3.5'}`}>
                <Div
                    className={`flex shrink-0 items-center justify-center ${iconBg} ${
                        compact ? 'size-8 rounded-lg' : 'size-11 rounded-xl'
                    }`}
                >
                    <Icon name={icon} size={ESize.sm} color={iconColor} />
                </Div>
                <Div className="min-w-0 flex flex-1 flex-col">
                    <Label
                        variant={EVariantLabel.caption}
                        color="text-gray-500"
                        className={`block truncate font-medium ${action ? 'pe-6' : ''}`}
                    >
                        {label}
                    </Label>
                    {isLoading ? (
                        <Skeleton className={`mt-1.5 w-24 ${compact ? 'h-5' : 'h-6'}`} />
                    ) : (
                        <span title={value} className={`block truncate font-semibold text-gray-900 tabular-nums ${
                                compact ? 'text-base sm:text-lg' : 'mt-0.5 text-xl sm:text-2xl'
                            }`}>
                            {value}
                        </span>
                    )}
                </Div>
                {/* In the corner, so the amount keeps the card's full width. */}
                {action ? <Div className={`absolute end-3 ${compact ? 'top-1.5' : 'top-3'}`}>{action}</Div> : null}
            </Div>
        </Div>
    );
};

export default StatCard;
