import type { ReactNode } from 'react';
import { twMerge } from 'tailwind-merge';

/**
 * Game glyphs for the student space. The shared icon set has no flame, trophy,
 * crown, coin or target, and these read at a glance on a phone.
 * All inherit `currentColor` and are decorative (the label next to them carries the meaning).
 */
export type EspaceGlyphName = 'flame' | 'trophy' | 'crown' | 'coin' | 'target' | 'stamp' | 'calendar';

const FILLED: Partial<Record<EspaceGlyphName, ReactNode>> = {
    flame: (
        <>
            <path d="M12.7 2.1c.5 3.1-1 5-2.7 6.9-1.7 1.9-3.5 3.8-3.5 6.8a5.5 5.5 0 0 0 11 0c0-2.3-1-4.2-2.3-5.7-.3 1.5-1 2.4-2 3 .6-3.7-.1-7.4-.5-11Z" />
            <path
                d="M12 13.2c-1.3 1.2-2.2 2.3-2.2 3.8a2.2 2.2 0 0 0 4.4 0c0-1.5-.9-2.6-2.2-3.8Z"
                fill="white"
                fillOpacity="0.55"
            />
        </>
    ),
    crown: <path d="M2.8 8.2 7.4 12 12 4.8l4.6 7.2 4.6-3.8-1.7 10.3a1 1 0 0 1-1 .8H5.5a1 1 0 0 1-1-.8L2.8 8.2Z" />,
    coin: (
        <>
            <circle cx="12" cy="12" r="9.5" />
            <path
                d="m12 7 1.5 3.1 3.4.5-2.5 2.4.6 3.4-3-1.6-3 1.6.6-3.4-2.5-2.4 3.4-.5L12 7Z"
                fill="white"
                fillOpacity="0.9"
            />
        </>
    ),
};

const STROKED: Partial<Record<EspaceGlyphName, ReactNode>> = {
    trophy: (
        <>
            <path d="M8 4h8v5a4 4 0 0 1-8 0V4Z" />
            <path d="M8 6H5.5a2.5 2.5 0 0 0 2.7 3.9M16 6h2.5a2.5 2.5 0 0 1-2.7 3.9" />
            <path d="M12 13v3.5M8.5 20h7M10 16.5h4l.6 3.5H9.4l.6-3.5Z" />
        </>
    ),
    target: (
        <>
            <circle cx="12" cy="12" r="9" />
            <circle cx="12" cy="12" r="5" />
            <circle cx="12" cy="12" r="1.2" fill="currentColor" />
        </>
    ),
    stamp: (
        <>
            <path d="M12 3.5a3 3 0 0 0-3 3c0 1.1.6 1.9 1.2 2.8.5.8.3 1.7-.6 2.2H7a2.5 2.5 0 0 0-2.5 2.5V16h15v-2a2.5 2.5 0 0 0-2.5-2.5h-2.6c-.9-.5-1.1-1.4-.6-2.2.6-.9 1.2-1.7 1.2-2.8a3 3 0 0 0-3-3Z" />
            <path d="M5 19.5h14" />
        </>
    ),
    calendar: (
        <>
            <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
            <path d="M3.5 10h17M8 3v4M16 3v4" />
            <path d="m9 15 2 2 4-4" />
        </>
    ),
};

export default function EspaceGlyph({
    name,
    className,
}: Readonly<{ name: EspaceGlyphName; className?: string }>) {
    const filled = FILLED[name];
    return (
        <svg
            aria-hidden
            viewBox="0 0 24 24"
            className={twMerge('size-5 shrink-0', className)}
            fill={filled ? 'currentColor' : 'none'}
            stroke={filled ? 'none' : 'currentColor'}
            strokeWidth={filled ? undefined : 1.7}
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            {filled ?? STROKED[name]}
        </svg>
    );
}
