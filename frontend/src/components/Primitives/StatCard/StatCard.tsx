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
}: IStatCard) => {
    return (
        <Div
            className={`relative rounded-2xl border border-gray-200 bg-white p-4 ${className}`}
        >
            <Div className="flex items-center gap-3.5">
                <Div className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${iconBg}`}>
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
                        <Skeleton className="mt-1.5 h-6 w-24" />
                    ) : (
                        <span title={value} className="mt-0.5 block truncate text-xl font-semibold text-gray-900 tabular-nums sm:text-2xl">
                            {value}
                        </span>
                    )}
                </Div>
                {/* In the corner, so the amount keeps the card's full width. */}
                {action ? <Div className="absolute end-3 top-3">{action}</Div> : null}
            </Div>
        </Div>
    );
};

export default StatCard;
