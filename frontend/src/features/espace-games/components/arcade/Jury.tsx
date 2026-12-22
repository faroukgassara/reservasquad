import type { ReactNode } from 'react';
import { useTranslation } from '@/features/espace-games/hooks/useTranslation';
import { JURY_SIGNS } from '@/features/espace-games/lib/arcade/names';
import styles from './arcade.module.css';

export type JuryMood = 'wait' | 'happy' | 'sad';

interface JurorProps {
    /** Middle of the seat. */
    x: number;
    skin: string;
    neck: string;
    suit: string;
    headSize?: number;
    clothes?: ReactNode;
    /** Hair behind the head, hair in front of it, and what goes over the face. */
    back?: ReactNode;
    front?: ReactNode;
    over?: ReactNode;
}

/** One member of the jury, with the three mouths and the sign to hold up. The mood of the jury shows the right ones. */
function Juror({ x, skin, neck, suit, headSize = 23, clothes, back, front, over }: Readonly<JurorProps>) {
    return (
        <g transform={`translate(${x} 0)`}>
            <g className={styles.sign}>
                <path d="M39 40v60" stroke="#c9cede" strokeWidth="5" />
                <rect x="21" y="16" width="36" height="28" rx="7" fill="#fff" />
                <path
                    d="m31 30 6 6 11-12"
                    fill="none"
                    stroke="#1f9d63"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
            </g>
            <path d="M-37 122c0-27 14-38 37-38s37 11 37 38z" fill={suit} />
            {clothes}
            {back}
            <path d="M-8 74H8v13l-8 8-8-8z" fill={neck} />
            <circle cy="57" r={headSize} fill={skin} />
            {front}
            <g className={styles.eyes} fill="#241c28">
                <ellipse cx="-8" cy="58" rx="2.7" ry="3.5" />
                <ellipse cx="8" cy="58" rx="2.7" ry="3.5" />
            </g>
            <g fill="none" stroke="#2a2030" strokeWidth="2.4" strokeLinecap="round">
                <path className={styles.browLeft} d="M-13 50q5-3 9 0" />
                <path className={styles.browRight} d="M4 50q5-3 9 0" />
            </g>
            <g fill="none" stroke="#7c2d2d" strokeWidth="2.6" strokeLinecap="round">
                <path className={styles.mouthWait} d="M-5 70H5" />
                <path className={styles.mouthHappy} d="M-8 67h16q-8 11-16 0z" fill="#7c2d2d" />
                <path className={styles.mouthSad} d="M-6 72q6-6 12 0" />
            </g>
            {over}
        </g>
    );
}

/** The three members behind their desk, drawn in a box of 360 × 158. */
function JuryBench() {
    const { locale } = useTranslation();
    return (
        <>
            {/* A frame of its own hides the signs behind the desk. */}
            <svg x="0" y="-420" width="360" height="532" viewBox="0 -420 360 532">
                <Juror
                    x={74}
                    skin="#e9b48d"
                    neck="#d79f77"
                    suit="#4b5a78"
                    clothes={
                        <>
                            <path d="M-11 86 0 97l11-11 4 36h-30z" fill="#fff" />
                            <path d="m-4 97 4-4 4 4-2 4 4 21h-12l4-21z" fill="#cf352f" />
                        </>
                    }
                    front={
                        <>
                            <path
                                d="M-23 60c-4-6-3-14 0-18 1 5 4 7 5 9zM23 60c4-6 3-14 0-18-1 5-4 7-5 9z"
                                fill="#dfe2ea"
                            />
                            <path d="M-19 45c4-13 34-13 38 0-12-6-26-6-38 0z" fill="#f3c6a4" />
                        </>
                    }
                    over={
                        <>
                            <path d="M-12 66c4-5 9-4 12-1 3-3 8-4 12 1-5 3-9 2-12 0-3 2-7 3-12 0z" fill="#dfe2ea" />
                            <g fill="none" stroke="#2a2f45" strokeWidth="2.2">
                                <circle cx="-8" cy="58" r="7" />
                                <circle cx="8" cy="58" r="7" />
                                <path d="M-1 57h2" />
                            </g>
                        </>
                    }
                />
                <Juror
                    x={180}
                    headSize={20}
                    skin="#f0c19c"
                    neck="#1f8c86"
                    suit="#7a2f52"
                    back={
                        <path
                            d="M0 25c-21 0-31 15-31 33 0 14-3 24-9 32 14 12 66 12 80 0-6-8-9-18-9-32 0-18-10-33-31-33z"
                            fill="#1f8c86"
                        />
                    }
                    front={<path d="M-21 53c1-19 41-19 42 0-11-9-31-9-42 0z" fill="#176f6a" />}
                />
                <Juror
                    x={286}
                    skin="#c98d63"
                    neck="#b27850"
                    suit="#2f7f5e"
                    back={
                        <g fill="#221a20">
                            <circle cx="-17" cy="40" r="11" />
                            <circle cx="17" cy="40" r="11" />
                            <circle cx="0" cy="33" r="15" />
                        </g>
                    }
                    front={
                        <g fill="#221a20">
                            <path d="M-24 52c0-22 48-22 48 0-6-9-12-10-18-9-10 3-22 1-30 9z" />
                            <path d="M-22 62c3 24 41 24 44 0-4 5-6 7-10 7-4-5-20-5-24 0-4 0-6-2-10-7z" />
                        </g>
                    }
                />
            </svg>
            <path d="M10 112h340l10 46H0z" fill="#a81d1b" />
            <path d="M10 112h340l2 9H8z" fill="#e04a3f" />
            <g fill="#fff">
                <path d="M43 126h62l3 19H40z" />
                <path d="M149 126h62l3 19h-68z" />
                <path d="M255 126h62l3 19h-68z" />
            </g>
            <g className="font-heading" fill="#1b2860" fontWeight="800" fontSize="11" textAnchor="middle">
                {JURY_SIGNS[locale].map((sign, i) => (
                    <text key={sign} x={74 + i * 106} y="139.5">
                        {sign}
                    </text>
                ))}
            </g>
        </>
    );
}

/** The jury of the grand oral, under two spotlights. */
export function Jury({ mood }: Readonly<{ mood: JuryMood }>) {
    return (
        <svg
            data-mood={mood}
            viewBox="0 0 360 158"
            preserveAspectRatio="xMidYMax meet"
            aria-hidden="true"
            className={styles.jury}
        >
            <g fill="#fff" opacity=".07">
                <path d="M66-420h14l66 578H2z" />
                <path d="M280-420h14l64 578H214z" />
            </g>
            <JuryBench />
        </svg>
    );
}

const Curtain = () => (
    <>
        <path d="M0 0h66c5 96-9 176-66 236z" fill="#b3231f" />
        <path d="M16 0h13c3 92-4 168-8 214z" fill="#7d1512" />
        <path d="M42 0h12c3 92-4 168-7 214z" fill="#7d1512" />
    </>
);

/** The picture on the card of the game: the jury on a stage. */
export function JuryStage() {
    return (
        <svg
            viewBox="0 0 360 367"
            preserveAspectRatio="xMidYMax slice"
            aria-hidden="true"
            className="absolute inset-0 size-full"
        >
            <circle cx="180" cy="262" r="168" fill="#26357f" />
            <circle cx="180" cy="262" r="112" fill="#33459c" />
            <g fill="#fff" opacity=".1">
                <path d="M96 0h20l66 330H12z" />
                <path d="M244 0h20l84 330H178z" />
            </g>
            <g transform="translate(180 190) scale(.72)">
                <path
                    d="M-46-50h92a18 18 0 0 1 18 18V8a18 18 0 0 1-18 18H14L0 42-14 26h-32A18 18 0 0 1-64 8v-40a18 18 0 0 1 18-18z"
                    fill="#fff"
                />
                <path
                    d="M-15-22c0-20 30-20 30-1 0 13-15 12-15 25"
                    fill="none"
                    stroke="#e04a3f"
                    strokeWidth="9"
                    strokeLinecap="round"
                />
                <circle cy="16" r="5.5" fill="#e04a3f" />
            </g>
            <Curtain />
            <g transform="matrix(-1 0 0 1 360 0)">
                <Curtain />
            </g>
            <path
                d="M0 0h360v30c-10 24-50 24-60 0-10 24-50 24-60 0-10 24-50 24-60 0-10 24-50 24-60 0-10 24-50 24-60 0-10 24-50 24-60 0z"
                fill="#d8372c"
            />
            <path d="M0 0h360v9H0z" fill="#f2bd3a" />
            <g data-mood="happy" transform="translate(0 209)" className={styles.jury}>
                <JuryBench />
            </g>
        </svg>
    );
}
