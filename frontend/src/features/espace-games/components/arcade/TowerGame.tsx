'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { twMerge } from 'tailwind-merge';
import { useFormatPoints } from '@/components/Organisms/Espace/espacePoints';
import type { Ending } from '@/features/espace-games/hooks/useArcadePlay';
import { useTranslation } from '@/features/espace-games/hooks/useTranslation';
import type { GameRun } from '@/features/espace-games/lib/arcade/api';
import { BOOK_TITLES, SCENE_NAMES } from '@/features/espace-games/lib/arcade/names';
import { buzz, hasTouch } from '@/features/espace-games/lib/arcade/touch';
import { playTower } from '@/features/espace-games/lib/arcade/tower-scene';
import { newTower, TOWER, type Landing, type Tower } from '@/features/espace-games/lib/arcade/tower.rules';
import { STAGE_COLUMN, holdSwipes, isOnButton } from './ArcadeStage';
import { GameBar, Steps } from './GameBar';
import styles from './arcade.module.css';

/** The server takes no more; nobody gets there. */
const MAX_TAPS = 2000;
const TAP_KEYS = [' ', 'Enter', 'ArrowDown'];

/** La tour de livres: one tap drops the moving book. */
export function TowerGame({
    run,
    best,
    onProgress,
    onDecided,
    onEnd,
    onLeave,
}: Readonly<{
    run: GameRun;
    best: number;
    onProgress: (taps: number[]) => void;
    onDecided: (taps: number[]) => void;
    onEnd: (ending: Ending) => void;
    onLeave: () => void;
}>) {
    const { locale, t } = useTranslation();
    const format = useFormatPoints();
    const calm = useReducedMotion() ?? false;
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [tower, setTower] = useState(newTower);
    const [isTouch] = useState(hasTouch);

    const sceneOf = (level: number) => SCENE_NAMES[locale][Math.min(level, SCENE_NAMES[locale].length) - 1];

    const land = useEffectEvent((next: Tower, landing: Landing, taps: readonly number[]) => {
        setTower(next);
        const played = taps.slice(0, MAX_TAPS);
        if (next.fallen) onDecided(played);
        else onProgress(played);
        if (next.fallen) buzz(60);
        else if (landing.perfect) buzz(12);
    });
    const end = useEffectEvent(({ books, level, score }: Tower) => {
        onEnd({
            title: t('towerEnd', { count: books }),
            subtitle: t('towerEndLevel', { level, scene: sceneOf(level) }),
            score,
        });
    });

    useEffect(() => {
        const canvas = canvasRef.current;
        const stage = canvas?.parentElement;
        if (!canvas || !stage) return;
        const scene = playTower(canvas, {
            seed: run.seed,
            calm,
            titles: BOOK_TITLES[locale],
            levelTitle: (level) => t('arcadeLevel', { level }),
            perfectWord: (streak) => (streak > 1 ? t('towerPerfectAgain', { count: streak }) : t('towerPerfect')),
            onLand: (...landing) => land(...landing),
            onEnd: (last) => end(last),
        });
        const onPointer = (event: PointerEvent) => {
            if (isOnButton(event)) return;
            event.preventDefault();
            scene.tap();
        };
        const onKey = (event: KeyboardEvent) => {
            if (event.repeat || !TAP_KEYS.includes(event.key) || isOnButton(event)) return;
            event.preventDefault();
            scene.tap();
        };
        stage.addEventListener('pointerdown', onPointer);
        window.addEventListener('keydown', onKey);
        return () => {
            scene.stop();
            stage.removeEventListener('pointerdown', onPointer);
            window.removeEventListener('keydown', onKey);
        };
    }, [run.seed, calm, locale, t]);

    const { books, level, score } = tower;
    return (
        <div ref={holdSwipes} className="absolute inset-0">
            <canvas ref={canvasRef} className="ds-heading absolute inset-0 size-full font-heading" />
            <div className={twMerge(STAGE_COLUMN, 'pointer-events-none')}>
                <GameBar
                    title={t('arcadeLevel', { level })}
                    steps={<Steps total={TOWER.booksPerLevel} done={books % TOWER.booksPerLevel} />}
                    label={t('arcadeBest')}
                    value={format(Math.max(best, score))}
                    onLeave={onLeave}
                />
                <output
                    key={books}
                    className={twMerge(
                        books > 0 && styles.hit,
                        'block text-center font-heading text-[clamp(56px,17vw,84px)] leading-none font-extrabold tabular-nums [text-shadow:0_3px_0_#0a103040,0_0_22px_#0a10304d]',
                    )}
                >
                    {format(score)}
                </output>
                {level > 1 ? (
                    <p
                        key={level}
                        className={twMerge(
                            styles.toast,
                            'absolute inset-x-0 top-[34%] mx-auto w-fit max-w-[88%] rounded-2xl bg-[#fff] px-6 py-3 text-center text-[#1d2a5c] shadow-xl',
                        )}
                    >
                        <b className="block font-heading text-2xl leading-tight font-extrabold">
                            {t('arcadeLevel', { level })}
                        </b>
                        {sceneOf(level)}
                    </p>
                ) : null}
                {books === 0 ? (
                    <p
                        className={twMerge(
                            styles.hint,
                            'absolute inset-x-4 bottom-[calc(1.6rem+env(safe-area-inset-bottom))] text-center text-[17px] font-semibold',
                        )}
                    >
                        <span className="inline-block rounded-2xl bg-[#0a1030]/70 px-5 py-3">
                            {t(isTouch ? 'towerHintTouch' : 'towerHintKeys')}
                        </span>
                    </p>
                ) : null}
            </div>
        </div>
    );
}
