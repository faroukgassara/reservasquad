'use client';

import { useEffect, useId, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { tunisTodayKey } from '@/lib/opening-calendar-api';

/** First and last day of the theme, every year (MM-DD, Tunis date). */
const FIRST_DAY = '12-15';
const LAST_DAY = '01-03';

const noSubscription = () => () => undefined;
const isSeason = () => {
    const day = tunisTodayKey().slice(5);
    // The season runs over New Year, so it is the end of one year or the start of the next.
    return day >= FIRST_DAY || day <= LAST_DAY;
};

/** Read in the browser only, so the server and the first render agree. */
export const useYearEnd = () => useSyncExternalStore(noSubscription, isSeason, () => false);

/** One row of the string of lights. Each row blinks as a whole, which costs the phone almost nothing. */
function Bulbs({ bulbs, className }: Readonly<{ bulbs: { x: number; y: number; color: string }[]; className: string }>) {
    const id = useId();
    return (
        <svg className={`absolute inset-0 size-full ${className}`}>
            <defs>
                <pattern id={id} width="112" height="24" patternUnits="userSpaceOnUse">
                    {bulbs.map(({ x, y, color }) => (
                        <g key={x} fill={color}>
                            <circle cx={x} cy={y + 5} r="6" opacity="0.35" />
                            <ellipse cx={x} cy={y + 5} rx="2.8" ry="4" />
                        </g>
                    ))}
                </pattern>
            </defs>
            <rect width="100%" height="100%" fill={`url(#${id})`} />
        </svg>
    );
}

/** The string of lights under the header. It scrolls away with the page. */
export function EspaceYearEndLights() {
    const wire = useId();
    return (
        <div aria-hidden dir="ltr" className="pointer-events-none relative h-0">
            <div id="espace-year-end-lights" className="absolute inset-x-0 top-0 h-6 overflow-hidden">
                <svg className="absolute inset-0 size-full text-[#5a6691] dark:text-[#7d8ab8]">
                    <defs>
                        <pattern id={wire} width="112" height="24" patternUnits="userSpaceOnUse">
                            <path d="M0 0Q56 22 112 0" fill="none" stroke="currentColor" strokeWidth="1.5" />
                        </pattern>
                    </defs>
                    <rect width="100%" height="100%" fill={`url(#${wire})`} />
                </svg>
                <Bulbs
                    className="espace-year-end-blink"
                    bulbs={[
                        { x: 14, y: 5, color: '#e5383b' },
                        { x: 70, y: 10, color: '#b07cf0' },
                    ]}
                />
                <Bulbs
                    className="espace-year-end-blink [animation-delay:-1.6s]"
                    bulbs={[
                        { x: 42, y: 10, color: '#ffc53d' },
                        { x: 98, y: 5, color: '#5b8def' },
                    ]}
                />
            </div>
        </div>
    );
}

// Laid out from the index (no randomness) so render stays pure. The golden ratio spreads them without visible rows.
const FLAKES = Array.from({ length: 45 }, (_, index) => {
    const seconds = 11 + ((index * 7) % 12);
    return {
        left: (index * 61.8) % 100,
        size: 3 + ((index * 5) % 6),
        seconds,
        headStart: (((index * 37) % 45) / 45) * seconds,
        drift: (index % 2 ? -1 : 1) * (12 + ((index * 11) % 24)),
    };
});

/** Behind the cards: it must never cross the door QR. The shell is `isolate` for the negative layer. */
export function EspaceYearEndSnow() {
    return (
        <div aria-hidden id="espace-year-end-snow" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
            {FLAKES.map(({ left, size, seconds, headStart, drift }) => (
                <span
                    key={left}
                    className="espace-year-end-flake absolute -top-2 rounded-full bg-[#a9bdec] dark:bg-[#fff]/70"
                    style={
                        {
                            left: `${left}%`,
                            width: size,
                            height: size,
                            animationDuration: `${seconds}s`,
                            animationDelay: `-${headStart}s`,
                            '--drift': `${drift}px`,
                        } as CSSProperties
                    }
                />
            ))}
        </div>
    );
}

/** The logo with a party hat on its "b" and two sparkles. Drawn for a 110 × 26 logo and sized in % of it, since
    the logo shrinks on narrow phones. The image never mirrors, so neither do they. */
export function EspaceYearEndLogo({ children }: Readonly<{ children: ReactNode }>) {
    const yearEnd = useYearEnd();
    return (
        <span className="relative block w-fit">
            {children}
            {yearEnd ? (
                <svg
                    aria-hidden
                    viewBox="-8 -16 126 42"
                    className="espace-year-end-logo pointer-events-none absolute -left-[7.27%] -top-[61.5%] w-[114.5%] max-w-none"
                >
                    <g transform="rotate(-14 1.5 1)">
                        <path d="M1.5-13 7.5 1.5Q1.5 3.5-4.5 1.5Z" fill="#8b5cf6" />
                        <path d="M-.5-8.2 4.9-4.8 5.9-2.4-1.5-5.8ZM-2.7-2.9 6.7 1.4 1.5 2.5-3.7-.5Z" fill="#ffc53d" />
                        <circle cx="1.5" cy="-13" r="2.3" fill="#ff6b6e" />
                    </g>
                    <g fill="#f5b301">
                        <path className="espace-year-end-blink" d="M108-7Q108.6-2.6 113-2 108.6-1.4 108 3 107.4-1.4 103-2 107.4-2.6 108-7Z" />
                        <path
                            className="espace-year-end-blink [animation-delay:-1.6s]"
                            d="M98-8Q98.3-5.3 101-5 98.3-4.7 98-2 97.7-4.7 95-5 97.7-5.3 98-8Z"
                        />
                    </g>
                </svg>
            ) : null}
        </span>
    );
}

/** A firework: rays and their sparks around a point. */
function Firework({
    x,
    y,
    size,
    color,
    ray = 2,
    className,
}: Readonly<{ x: number; y: number; size: number; color: string; ray?: number; className?: string }>) {
    return (
        <g transform={`translate(${x} ${y}) scale(${size})`} fill={color} stroke={color} className={className}>
            {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
                <g key={angle} transform={`rotate(${angle})`}>
                    <path d="M0-6V-14" strokeWidth={ray} strokeLinecap="round" />
                    <circle cy="-19" r={ray * 0.8} stroke="none" />
                </g>
            ))}
        </g>
    );
}

/** Where each firework opens (% of the screen), its width (px), color and delay (s). With the 0.7s of
    `espace-year-end-burst` the whole show is over in 1 second. */
const SHOW = [
    [50, 30, 260, '#ffc53d', 0], [20, 22, 180, '#ff6b6e', 0.06], [80, 24, 200, '#8fb4ff', 0.12],
    [32, 52, 220, '#b07cf0', 0.18], [72, 56, 180, '#ffc53d', 0.24], [50, 18, 240, '#ff6b6e', 0.3],
] as const;

/** One short show over the page each time `burst` goes up. It never blocks a tap. */
function Fireworks({ burst }: Readonly<{ burst: number }>) {
    const [finished, setFinished] = useState(0);
    if (burst === finished) return null;
    return (
        <div key={burst} aria-hidden id="espace-year-end-show" className="pointer-events-none fixed inset-0 z-[70] overflow-hidden">
            {SHOW.map(([left, top, width, color, delay], index) => (
                <svg
                    key={delay}
                    viewBox="-22 -22 44 44"
                    className="espace-year-end-burst absolute"
                    style={{
                        left: `calc(${left}% - ${width / 2}px)`,
                        top: `calc(${top}% - ${width / 2}px)`,
                        width,
                        animationDelay: `${delay}s`,
                    }}
                    onAnimationEnd={index === SHOW.length - 1 ? () => setFinished(burst) : undefined}
                >
                    <Firework x={0} y={0} size={1} ray={0.9} color={color} />
                    <g transform="rotate(22.5)">
                        <Firework x={0} y={0} size={0.7} ray={0.9} color={color} />
                    </g>
                </svg>
            ))}
        </div>
    );
}

const DAY_MS = 86_400_000;
const TUNIS_OFFSET_MS = 3_600_000;

const clock = (ms: number) => {
    const seconds = Math.ceil(ms / 1000);
    return [seconds / 3600, (seconds / 60) % 60, seconds % 60]
        .map((part) => String(Math.floor(part)).padStart(2, '0'))
        .join(':');
};

/** The wish at the top of the home page, with the countdown to New Year in Tunis: in days, then by the second
    on the last day. Keep it short: it pushes the door QR down on a phone. Same colors in light and dark. */
export function EspaceYearEndGreeting() {
    const t = useTranslations('espace.yearEnd');
    const yearEnd = useYearEnd();
    const [now, setNow] = useState(() => Date.now());
    const [burst, setBurst] = useState(0);

    const tunisNow = new Date(now + TUNIS_OFFSET_MS);
    const isDecember = tunisNow.getUTCMonth() === 11;
    const year = tunisNow.getUTCFullYear() + (isDecember ? 1 : 0);
    const left = Date.UTC(year, 0, 1) - TUNIS_OFFSET_MS - now;
    const lastDay = isDecember && left <= DAY_MS;

    useEffect(() => {
        if (!yearEnd || !isDecember) return;
        const timer = setInterval(() => setNow(Date.now()), lastDay ? 1000 : 60_000);
        return () => {
            clearInterval(timer);
        };
    }, [yearEnd, isDecember, lastDay]);

    // The page was open at midnight: celebrate on its own, once.
    const [wasDecember, setWasDecember] = useState(isDecember);
    if (wasDecember !== isDecember) {
        setWasDecember(isDecember);
        if (!isDecember) setBurst(burst + 1);
    }

    if (!yearEnd) return null;

    let detail = t('body');
    if (lastDay) detail = t('countdownClock', { year: String(year), time: clock(left) });
    else if (isDecember) detail = t('countdownDays', { year: String(year), count: Math.ceil(left / DAY_MS) });

    return (
        <>
            <section
                id="espace-year-end-greeting"
                className="relative mb-5 flex min-h-20 items-center overflow-hidden rounded-2xl bg-[#2a1b52] py-3 pe-32 ps-4 tablet:ps-5"
            >
                <div className="min-w-0">
                    <h2 className="text-base font-bold text-[#fff]">
                        {isDecember ? t('title') : t('newYearTitle', { year: String(year) })}
                    </h2>
                    <p className="mt-0.5 text-sm font-semibold text-[#ffd77a] tabular-nums">{detail}</p>
                    <p aria-hidden className="mt-0.5 text-xs text-[#d8cdf5]">
                        {t('tap')}
                    </p>
                </div>
                <svg aria-hidden viewBox="0 0 120 80" className="absolute end-1 top-1/2 h-20 w-30 -translate-y-1/2 rtl:-scale-x-100">
                    <Firework x={80} y={34} size={1.3} color="#ffc53d" />
                    <Firework x={35} y={25} size={0.8} color="#ff6b6e" className="espace-year-end-blink" />
                    <Firework x={42} y={62} size={0.6} color="#8fb4ff" className="espace-year-end-blink [animation-delay:-1.6s]" />
                </svg>
                <button
                    type="button"
                    aria-label={t('tap')}
                    onClick={() => setBurst(burst + 1)}
                    className="absolute inset-0 cursor-pointer rounded-2xl focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white"
                />
            </section>
            <Fireworks burst={burst} />
        </>
    );
}

/** Snow resting on the top edge of the pass. At most 14px deep: the door QR starts 24px down. */
export function EspaceYearEndSnowCap() {
    const id = useId();
    if (!useYearEnd()) return null;
    return (
        <svg aria-hidden className="espace-year-end-cap pointer-events-none absolute inset-x-0 top-0 h-3.5 w-full text-[#c9d9f7] dark:text-[#f4f8ff]">
            <defs>
                <pattern id={id} width="120" height="14" patternUnits="userSpaceOnUse">
                    <path d="M0 0H120V6Q112 12 104 8T88 8Q80 15 70 9T52 8Q44 13 36 7T20 9Q10 14 0 6Z" fill="currentColor" />
                </pattern>
            </defs>
            <rect width="100%" height="100%" fill={`url(#${id})`} />
        </svg>
    );
}

/** Two sparkles beside the open tab of the phone menu. */
export function EspaceYearEndTabSparkles() {
    if (!useYearEnd()) return null;
    return (
        <svg aria-hidden viewBox="0 0 48 24" className="pointer-events-none absolute top-2 h-6 w-12" fill="#f5b301">
            <path className="espace-year-end-blink" d="M42 1Q42.6 5.4 47 6 42.6 6.6 42 11 41.4 6.6 37 6 41.4 5.4 42 1Z" />
            <path className="espace-year-end-blink [animation-delay:-1.6s]" d="M5 10Q5.4 12.6 8 13 5.4 13.4 5 16 4.6 13.4 2 13 4.6 12.6 5 10Z" />
        </svg>
    );
}

/** Fireworks in the empty part of the computer menu. Left out on a short window, where the links need the room. */
export function EspaceYearEndRailScene() {
    if (!useYearEnd()) return null;
    return (
        <svg
            aria-hidden
            viewBox="0 0 200 130"
            className="espace-year-end-rail pointer-events-none w-full shrink-0 [@media(max-height:719px)]:hidden"
        >
            <Firework x={62} y={52} size={2} color="#ffc53d" />
            <Firework x={140} y={36} size={1.3} color="#ff8f91" className="espace-year-end-blink" />
            <Firework x={132} y={96} size={1.1} color="#a9c4ff" className="espace-year-end-blink [animation-delay:-1.6s]" />
            <Firework x={26} y={108} size={0.7} color="#cda9ff" className="espace-year-end-blink" />
        </svg>
    );
}
