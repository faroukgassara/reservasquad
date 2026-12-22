'use client';

import { useEffect, useRef } from 'react';
import { twMerge } from 'tailwind-merge';
import { useTranslation } from '@/features/espace-games/hooks/useTranslation';
import type { ArcadeGameId } from '@/features/espace-games/lib/arcade/games';
import { BOOK_TITLES } from '@/features/espace-games/lib/arcade/names';
import { drawTowerPoster } from '@/features/espace-games/lib/arcade/tower-art';
import { JuryStage } from './Jury';

/** Colours of the wall behind each game: the picture, the text under it, and the game itself. */
export const GROUNDS: Record<ArcadeGameId, { art: string; card: string; stage: string }> = {
    BOOK_TOWER: { art: '#c2423c', card: '#9d3336', stage: '#2f7fc6' },
    GRAND_ORAL: { art: '#131d4b', card: '#1b2860', stage: '#131d4b' },
};

function TowerArt() {
    const { locale } = useTranslation();
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const draw = () => drawTowerPoster(canvas, BOOK_TITLES[locale], getComputedStyle(canvas).fontFamily);
        const resize = new ResizeObserver(draw);
        resize.observe(canvas);
        // The titles on the books need the font of the app.
        void document.fonts.ready.then(draw);
        return () => resize.disconnect();
    }, [locale]);

    return <canvas ref={canvasRef} className="absolute inset-0 size-full font-heading" />;
}

/** The picture of a ranked game. It fills the block around it. */
export function ArcadeArt({ game, className }: Readonly<{ game: ArcadeGameId; className?: string }>) {
    return (
        <span
            aria-hidden="true"
            className={twMerge('relative block overflow-hidden', className)}
            style={{ background: GROUNDS[game].art }}
        >
            {game === 'BOOK_TOWER' ? <TowerArt /> : null}
            {game === 'GRAND_ORAL' ? <JuryStage /> : null}
        </span>
    );
}
