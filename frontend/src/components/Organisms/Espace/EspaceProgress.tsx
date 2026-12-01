'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion } from 'framer-motion';
import { twMerge } from 'tailwind-merge';
import { pointsDecimals, useFormatPoints } from '@/components/Organisms/Espace/espacePoints';

const EASE = [0.22, 1, 0.36, 1] as const;

function ratioOf(value: number, max: number) {
    if (max <= 0) return 0;
    return Math.min(1, Math.max(0, value / max));
}

/** Circular progress with a slot for the figure in the middle. */
export function ProgressRing({
    value,
    max,
    size = 96,
    stroke = 9,
    trackClassName = 'text-gray-100',
    barClassName = 'text-accent-500',
    children,
    className,
}: Readonly<{
    value: number;
    max: number;
    size?: number;
    stroke?: number;
    trackClassName?: string;
    barClassName?: string;
    children?: ReactNode;
    className?: string;
}>) {
    const radius = (size - stroke) / 2;
    const ratio = ratioOf(value, max);

    return (
        <span
            className={twMerge('relative inline-flex shrink-0 items-center justify-center', className)}
            style={{ width: size, height: size }}
        >
            <svg aria-hidden width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={stroke}
                    className={trackClassName}
                />
                {ratio > 0 ? (
                    <motion.circle
                        cx={size / 2}
                        cy={size / 2}
                        r={radius}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={stroke}
                        strokeLinecap="round"
                        className={barClassName}
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: ratio }}
                        transition={{ duration: 0.9, delay: 0.15, ease: EASE }}
                    />
                ) : null}
            </svg>
            <span className="absolute inset-0 flex flex-col items-center justify-center">{children}</span>
        </span>
    );
}

/** Thin horizontal progress bar; fills from the reading-start edge. */
export function ProgressBar({
    value,
    max,
    trackClassName = 'bg-gray-100',
    barClassName = 'bg-primary-500',
    className,
    label,
}: Readonly<{
    value: number;
    max: number;
    trackClassName?: string;
    barClassName?: string;
    className?: string;
    label?: string;
}>) {
    const ratio = ratioOf(value, max);
    return (
        <span
            role="progressbar"
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={max}
            aria-valuenow={Math.min(value, max)}
            className={twMerge('block h-2 w-full overflow-hidden rounded-full', trackClassName, className)}
        >
            <motion.span
                className={twMerge('block h-full rounded-full', barClassName)}
                initial={{ width: 0 }}
                animate={{ width: `${ratio * 100}%` }}
                transition={{ duration: 0.8, delay: 0.1, ease: EASE }}
            />
        </span>
    );
}

/** Rolls a figure up from zero the first time it shows, then follows changes. */
export function CountUp({ value, className }: Readonly<{ value: number; className?: string }>) {
    const reduceMotion = useReducedMotion();
    const formatPoints = useFormatPoints();
    // Roll at the precision of the target (1.7 rolls in tenths), so the last frame is the exact figure.
    const step = 10 ** pointsDecimals(value);
    const [rolled, setRolled] = useState(0);
    // A motion value keeps its position, so a changed figure continues instead of restarting at zero.
    const progress = useMotionValue(0);
    useMotionValueEvent(progress, 'change', (latest) => setRolled(Math.round(latest * step) / step));

    useEffect(() => {
        if (reduceMotion) return;
        const controls = animate(progress, value, { duration: 0.9, ease: EASE });
        return () => controls.stop();
    }, [progress, value, reduceMotion]);

    return (
        <span className={twMerge('tabular-nums', className)} aria-label={formatPoints(value)}>
            <span aria-hidden>{formatPoints(reduceMotion ? value : rolled)}</span>
        </span>
    );
}
