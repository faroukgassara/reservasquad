'use client';

import { useEffect, useEffectEvent, useState } from 'react';
import { twMerge } from 'tailwind-merge';
import { useFormatPoints } from '@/components/Organisms/Espace/espacePoints';
import type { Ending } from '@/features/espace-games/hooks/useArcadePlay';
import { useTranslation } from '@/features/espace-games/hooks/useTranslation';
import {
    answerOral,
    helpOral,
    insist,
    type GameResult,
    type GameRun,
    type OralHelp,
    type OralReply,
    type OralView,
} from '@/features/espace-games/lib/arcade/api';
import { buzz } from '@/features/espace-games/lib/arcade/touch';
import type { MessageKey } from '@/features/espace-games/lib/i18n';
import { STAGE_COLUMN } from './ArcadeStage';
import { GameBar, Steps } from './GameBar';
import { Jury } from './Jury';
import styles from './arcade.module.css';

const LEVELS = 12;
/** What the clock shows. Given time comes before: the clock waits. */
const CLOCK_MS = 20_000;
/** The jury thinks at least this long before it answers. */
const SUSPENSE_MS = 620;
const RIGHT_MS = 1_250;
const WRONG_MS = 1_900;
const SLOW_MS = 2_500;
/** Ten seconds without network do not end an oral. */
const ANSWER_TRIES = 5;

const HELPS: readonly { help: OralHelp; label: MessageKey }[] = [
    { help: 'FIFTY', label: 'oralFifty' },
    { help: 'SKIP', label: 'oralSkip' },
    { help: 'TIME', label: 'oralTime' },
];

/** A question on screen: its clock runs on the time of this phone. */
interface Turn extends OralView {
    deadline: number;
    clockDelay: number;
}

function toTurn(view: OralView, receivedAt = performance.now()): Turn {
    const deadline = receivedAt + view.startsInMs + view.timeMs;
    return {
        ...view,
        deadline,
        clockDelay: deadline - CLOCK_MS - performance.now(),
    };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));

/** Le grand oral: the server keeps the answers and the clock, the phone shows them. */
export function OralGame({
    run,
    onCounted,
    onEnd,
    onLeave,
}: Readonly<{
    run: GameRun & { oral: OralView };
    onCounted: (outcome: GameResult | 'cut') => void;
    onEnd: (ending: Ending) => void;
    onLeave: () => void;
}>) {
    const { locale, t } = useTranslation();
    const format = useFormatPoints();
    const [turn, setTurn] = useState(() => toTurn(run.oral));
    const [phase, setPhase] = useState<'asking' | 'helping' | 'answered'>('asking');
    const [picked, setPicked] = useState<number | null>(null);
    const [reply, setReply] = useState<OralReply | null>(null);
    const [score, setScore] = useState(0);
    const [isSlow, setIsSlow] = useState(false);

    /** `null` when the time has run out. */
    const choose = async (choice: number | null) => {
        if (phase !== 'asking') return;
        setPhase('answered');
        setPicked(choice);
        const pickedAt = performance.now();
        const slow = setTimeout(() => setIsSlow(true), SLOW_MS);
        const ending = (title: MessageKey, passed: number, total: number): Ending => ({
            title: t(title),
            subtitle: t('oralEnd', { count: passed, total: LEVELS }),
            score: total,
        });

        let next: OralReply;
        try {
            next = await insist(() => answerOral(run.runId, turn.step, choice), ANSWER_TRIES);
        } catch {
            onCounted('cut');
            onEnd(ending('oralCut', turn.level - 1, score));
            return;
        } finally {
            clearTimeout(slow);
            setIsSlow(false);
        }
        const receivedAt = performance.now();
        if (next.result) onCounted(next.result);
        if (choice !== null) await wait(pickedAt + SUSPENSE_MS - receivedAt);

        setReply(next);
        setScore(next.score);
        buzz(next.right ? 12 : 60);
        await wait(next.right ? RIGHT_MS : WRONG_MS);

        if (next.next) {
            setTurn(toTurn(next.next, receivedAt));
            setReply(null);
            setPicked(null);
            setPhase('asking');
        } else {
            const title = next.right ? 'oralWon' : next.late ? 'oralLate' : 'oralLost';
            onEnd(ending(title, next.right ? turn.level : turn.level - 1, next.score));
        }
    };

    const ask = async (help: OralHelp) => {
        if (phase !== 'asking') return;
        // No answer meanwhile: the help is for this question.
        setPhase('helping');
        try {
            setTurn(toTurn(await insist(() => helpOral(run.runId, help), 2)));
        } catch {
            // The help is still there for another try.
        }
        setPhase('asking');
    };

    const runOut = useEffectEvent(() => void choose(null));
    useEffect(() => {
        if (phase !== 'asking') return;
        const timer = setTimeout(() => runOut(), Math.max(0, turn.deadline - performance.now()));
        return () => clearTimeout(timer);
    }, [phase, turn.deadline]);

    const press = useEffectEvent((key: string) => {
        const place = ['1', '2', '3', '4'].indexOf(key);
        if (place >= 0 && !turn.hidden.includes(place)) void choose(place);
    });
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => press(event.key);
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    const { question, answers } = turn[locale];
    const mood = !reply ? 'wait' : reply.right ? 'happy' : 'sad';
    const look = (place: number) => {
        if (reply?.answer === place) return 'bg-[#1f9d63]';
        if (picked === place) return reply ? 'bg-[#cf3a2d]' : 'bg-[#f4bf3f] text-[#1a2350]';
        return turn.hidden.includes(place) ? 'opacity-25' : 'cursor-pointer active:scale-[.97] disabled:cursor-default';
    };

    return (
        <div className={twMerge(styles.oral, 'absolute inset-0 touch-pan-y overflow-x-hidden overflow-y-auto')}>
            <div className={twMerge(STAGE_COLUMN, styles.oralColumn, 'h-auto min-h-full')}>
                <GameBar
                    title={t('arcadeLevelOf', { level: turn.level, total: LEVELS })}
                    steps={<Steps total={LEVELS} done={turn.level - 1} isRising />}
                    label={t('arcadePoints')}
                    value={format(score)}
                    onLeave={onLeave}
                />
                <div className="mt-auto [&>svg]:block [&>svg]:max-h-(--jury) [&>svg]:w-full">
                    <Jury mood={mood} />
                </div>
                <div className="relative mb-auto flex-none px-3.5 pt-3.5 pb-4">
                    <span aria-hidden="true" className="block h-2 overflow-hidden rounded-full bg-[#fff]/20">
                        <span
                            key={turn.deadline}
                            className={twMerge(styles.clock, 'block h-full rounded-full')}
                            style={{
                                animationDuration: `${CLOCK_MS}ms`,
                                animationDelay: `${turn.clockDelay}ms`,
                                animationPlayState: phase === 'answered' ? 'paused' : 'running',
                            }}
                        />
                    </span>
                    <h2
                        aria-live="polite"
                        className="my-(--space) grid min-h-(--question) place-items-center rounded-[20px] bg-[#fff] px-4.5 py-4 text-center font-heading text-[clamp(19px,5.4vw,23px)] leading-tight font-extrabold text-balance text-[#1a2350]"
                    >
                        {question}
                    </h2>
                    <div className="grid grid-cols-2 gap-2.5">
                        {answers.map((answer, place) => (
                            <button
                                key={`${turn.step}-${place}`}
                                type="button"
                                disabled={phase !== 'asking' || turn.hidden.includes(place)}
                                onClick={() => void choose(place)}
                                className={twMerge(
                                    'min-h-(--answer) rounded-[18px] bg-[#2c3b86] px-3 py-2.5 text-[17px] leading-tight font-semibold transition-[background-color,opacity,transform] duration-150 focus-visible:outline-3 focus-visible:outline-[#f4bf3f]',
                                    look(place),
                                )}
                            >
                                <span dir="auto">{answer}</span>
                            </button>
                        ))}
                    </div>
                    <div className="mt-(--space) grid min-h-12 grid-cols-3 gap-2.5">
                        {isSlow ? (
                            <p role="status" className="col-span-3 self-center text-center text-[15px]">
                                {t('oralSlow')}
                            </p>
                        ) : (
                            HELPS.map(({ help, label }) => (
                                <button
                                    key={help}
                                    type="button"
                                    disabled={phase !== 'asking' || turn.used.includes(help)}
                                    onClick={() => void ask(help)}
                                    className={twMerge(
                                        'cursor-pointer rounded-[14px] border-2 border-[#7f8ede] text-[15px] font-semibold focus-visible:outline-3 focus-visible:outline-[#f4bf3f] disabled:cursor-default',
                                        turn.used.includes(help) && 'border-[#fff]/15 text-[#fff]/40 line-through',
                                    )}
                                >
                                    {t(label)}
                                </button>
                            ))
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
