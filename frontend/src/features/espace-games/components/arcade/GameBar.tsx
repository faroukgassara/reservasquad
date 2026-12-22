import type { ReactNode } from 'react';
import { twMerge } from 'tailwind-merge';
import Icon from '@/components/Primitives/Icon/Icon';
import { ESize, IconComponentsEnum } from '@/Enum/Enum';
import { useTranslation } from '@/features/espace-games/hooks/useTranslation';
import type { ELabelColor } from '@/theme/labelColors';

// Takes the colour of the text around it: white in both themes.
const INHERIT = 'text-current' as ELabelColor;

/** The steps of a game: done, still to do, and the one being played. */
export function Steps({
    total,
    done,
    isRising = false,
}: Readonly<{
    total: number;
    done: number;
    /** Higher and higher, and the current one stands out. */ isRising?: boolean;
}>) {
    return (
        <span aria-hidden="true" className="mt-1.5 flex items-end gap-[3px]">
            {Array.from({ length: total }, (_, i) => (
                <span
                    key={i}
                    style={isRising ? { height: 5 + i * 1.8 } : undefined}
                    className={twMerge(
                        'h-1.5 flex-1 rounded-[3px] bg-[#fff]/30',
                        i < done && 'bg-[#f4bf3f]',
                        isRising && i === done && 'bg-[#ff6a5a]',
                    )}
                />
            ))}
        </span>
    );
}

/** The top of every game: the way out, where the student is, and one figure. */
export function GameBar({
    title,
    steps,
    label,
    value,
    onLeave,
}: Readonly<{
    title: string;
    steps: ReactNode;
    label: string;
    value: string;
    onLeave: () => void;
}>) {
    const { t } = useTranslation();
    return (
        <div className="relative z-10 flex flex-none items-center gap-3 px-3 py-2.5">
            <button
                type="button"
                onClick={onLeave}
                aria-label={t('arcadeLeave')}
                className="pointer-events-auto grid size-[46px] flex-none cursor-pointer place-items-center rounded-[14px] bg-[#0a1030]/35 focus-visible:outline-3 focus-visible:outline-[#f4bf3f]"
            >
                <Icon name={IconComponentsEnum.close} size={ESize.md} color={INHERIT} />
            </button>
            <div className="min-w-0 flex-1">
                <p className="truncate font-heading text-[17px] leading-tight font-extrabold">{title}</p>
                {steps}
            </div>
            <p className="flex-none text-end text-[13px] leading-tight">
                {label}
                <b className="block text-[17px] tabular-nums">{value}</b>
            </p>
        </div>
    );
}
