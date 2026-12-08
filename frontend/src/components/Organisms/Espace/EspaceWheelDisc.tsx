import type { Ref } from 'react';
import type { WheelPrizeKind, WheelState } from '@/lib/wheel-api';

/** The wheel keeps its paint in light and dark, like a physical object. */
const WIN_PAINT = [
    { fill: '#ffc53d', ink: '#3a2600' },
    { fill: '#7c4dde', ink: '#ffffff' },
    { fill: '#ef5a6f', ink: '#ffffff' },
    { fill: '#12a594', ink: '#ffffff' },
    { fill: '#4f63d8', ink: '#ffffff' },
];
const LOSE_PAINT = { fill: '#2c3670', ink: '#c9d0f5' };

const KIND_PATHS: Record<WheelPrizeKind, string> = {
    nothing: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8.5 16c.9-1 2.1-1.5 3.5-1.5s2.6.5 3.5 1.5M9 9.5h.01M15 9.5h.01',
    points: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8l1.2 2.6 2.8.3-2.1 1.9.6 2.8-2.5-1.4-2.5 1.4.6-2.8L8 10.9l2.8-.3z',
    buvette: 'M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5v2M12 3.5v2',
    pass: 'M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM14.5 7v10',
};

const CENTER = 110;
const RADIUS = 94;
const BULBS = 20;

const point = (degrees: number, radius: number): [string, string] => {
    const radians = ((degrees - 90) * Math.PI) / 180;
    return [(CENTER + radius * Math.cos(radians)).toFixed(3), (CENTER + radius * Math.sin(radians)).toFixed(3)];
};

const shorten = (label: string, max: number) => (label.length > max ? `${label.slice(0, max - 1)}…` : label);

interface IEspaceWheelDisc {
    slices: WheelState['slices'];
    /** The caller turns this layer directly, frame by frame. */
    rotorRef?: Ref<HTMLDivElement>;
    pointerRef?: Ref<HTMLDivElement>;
    /** Once stopped, every other slice steps back. */
    winnerKey?: string | null;
    spinning?: boolean;
    /** Small, wordless version for the home card. */
    compact?: boolean;
}

/** Equal slices, clockwise from the top, turning inside a fixed rim under a fixed pointer. */
export default function EspaceWheelDisc({
    slices,
    rotorRef,
    pointerRef,
    winnerKey,
    spinning = false,
    compact = false,
}: Readonly<IEspaceWheelDisc>) {
    const angle = 360 / slices.length;
    // Up to 8 slices the name sits across the slice, so it reads straight at the top.
    const across = slices.length <= 8;
    const chord = 2 * 70 * Math.sin((Math.min(angle, 120) * Math.PI) / 360);
    const maxLetters = across ? Math.min(14, Math.max(5, Math.floor(chord / 5.6))) : 11;
    // Losing slices stay quiet so the prizes stand out.
    const winningKeys = slices.filter((slice) => slice.kind !== 'nothing').map((slice) => slice.key);

    return (
        <div className="relative aspect-square w-full" aria-hidden="true">
            <svg viewBox="0 0 220 220" className="absolute inset-0 size-full">
                <circle cx={CENTER} cy={CENTER} r="109" fill="#e9a91b" />
                <circle cx={CENTER} cy={CENTER} r="106" fill="#141a45" />
            </svg>

            <div ref={rotorRef} className="absolute inset-0 will-change-transform">
                <svg viewBox="0 0 220 220" className="size-full">
                    {slices.map((slice, index) => {
                        const win = winningKeys.indexOf(slice.key);
                        const paint = win < 0 ? LOSE_PAINT : WIN_PAINT[win % WIN_PAINT.length];
                        const middle = (index + 0.5) * angle;
                        const faded = Boolean(winnerKey) && winnerKey !== slice.key;
                        return (
                            <g key={slice.key} style={{ opacity: faded ? 0.3 : 1, transition: 'opacity 250ms ease' }}>
                                <path
                                    d={`M ${CENTER} ${CENTER} L ${point(index * angle, RADIUS).join(' ')} A ${RADIUS} ${RADIUS} 0 ${angle > 180 ? 1 : 0} 1 ${point((index + 1) * angle, RADIUS).join(' ')} Z`}
                                    fill={paint.fill}
                                    stroke="#141a45"
                                    strokeWidth="1.5"
                                />
                                {compact ? null : (
                                    <g transform={`rotate(${middle} ${CENTER} ${CENTER})`} fill={paint.ink}>
                                        {across ? (
                                            <>
                                                <text x={CENTER} y="36" textAnchor="middle" fontSize="10" fontWeight="800">
                                                    {shorten(slice.label, maxLetters)}
                                                </text>
                                                <path
                                                    d={KIND_PATHS[slice.kind]}
                                                    transform={`translate(${CENTER - 12} 44)`}
                                                    fill="none"
                                                    stroke={paint.ink}
                                                    strokeWidth="1.8"
                                                    strokeLinecap="round"
                                                    strokeLinejoin="round"
                                                />
                                            </>
                                        ) : (
                                            <text
                                                x={CENTER}
                                                y="24"
                                                transform={`rotate(-90 ${CENTER} 24)`}
                                                textAnchor="end"
                                                dominantBaseline="middle"
                                                fontSize="8.5"
                                                fontWeight="800"
                                            >
                                                {shorten(slice.label, maxLetters)}
                                            </text>
                                        )}
                                    </g>
                                )}
                            </g>
                        );
                    })}
                </svg>
            </div>

            <svg viewBox="0 0 220 220" className="absolute inset-0 size-full">
                {Array.from({ length: BULBS }, (_, index) => {
                    const [x, y] = point((index * 360) / BULBS, 101.5);
                    return (
                        <circle
                            key={index}
                            cx={x}
                            cy={y}
                            r="2.6"
                            fill="#ffe7a3"
                            className={spinning ? 'espace-bulb' : undefined}
                            style={{ animationDelay: index % 2 ? '-200ms' : '0ms' }}
                        />
                    );
                })}
                <circle cx={CENTER} cy={CENTER} r="19" fill="#e9a91b" />
                <circle cx={CENTER} cy={CENTER} r="14" fill="#141a45" />
                <path
                    d="M110 101l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"
                    fill="#ffd56b"
                />
            </svg>

            {compact ? null : (
                <div
                    ref={pointerRef}
                    className="absolute -top-2 left-1/2 -ml-[18px] w-9"
                    style={{ transformOrigin: '50% 30%' }}
                >
                    <svg viewBox="0 0 36 46" className="w-full drop-shadow-md">
                        <path
                            d="M18 44L5.5 20a14 14 0 1 1 25 0z"
                            fill="#ffffff"
                            stroke="#141a45"
                            strokeWidth="2.5"
                            strokeLinejoin="round"
                        />
                        <circle cx="18" cy="14" r="5" fill="#ef5a6f" />
                    </svg>
                </div>
            )}
        </div>
    );
}
