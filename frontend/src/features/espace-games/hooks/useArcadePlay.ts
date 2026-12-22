'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { insist, startGame, type GameResult, type GameRun } from '@/features/espace-games/lib/arcade/api';
import type { ArcadeGameId } from '@/features/espace-games/lib/arcade/games';
import type { WaitingGame } from '@/features/espace-games/lib/arcade/saved';
import { sendGame, type Sent } from '@/features/espace-games/lib/arcade/send';
import { ARCADE_QUERY_KEY, showResult, usePlayerId } from './useArcade';

export interface Ending {
    title: string;
    subtitle: string;
    score: number;
}

/** What became of the points: on their way, sent, or an oral cut off by the network. */
export type Outcome = Sent | 'sending' | 'cut';

interface Play {
    /** While another game starts, the last one stays on screen. */
    phase: 'starting' | 'failed' | 'playing' | 'over';
    run: GameRun | null;
    ending: Ending | null;
    outcome: Outcome;
}

const NEW_PLAY: Play = {
    phase: 'starting',
    run: null,
    ending: null,
    outcome: 'sending',
};

/** One ranked game on the full screen: starts it, has its points counted, and closes it. */
export function useArcadePlay(game: ArcadeGameId) {
    const playerId = usePlayerId();
    const queryClient = useQueryClient();
    const [play, setPlay] = useState<Play | null>(null);
    /** The tower as it stands, to count if the student leaves it. */
    const standing = useRef<WaitingGame | null>(null);

    const isOpen = play !== null;
    const runId = play?.run?.runId ?? '';

    /** Only for the game on screen: a late answer never touches the next one. */
    const update = (change: Partial<Play>) =>
        setPlay((now) => (now?.run?.runId === runId ? { ...now, ...change } : now));

    const send = async (played: WaitingGame) => {
        const sent = await sendGame(played);
        if (typeof sent === 'object') showResult(queryClient, sent);
        return sent;
    };

    const start = async () => {
        setPlay((now) => ({ ...NEW_PLAY, run: now?.run ?? null }));
        const begin = (change: Partial<Play>) =>
            setPlay((now) => (now?.phase === 'starting' ? { ...now, ...change } : now));
        try {
            begin({ phase: 'playing', run: await insist(() => startGame(game), 2) });
        } catch {
            begin({ phase: 'failed' });
        }
    };

    const close = useEffectEvent(async () => {
        const left = standing.current;
        standing.current = null;
        setPlay(null);
        if (left) await send(left);
        void queryClient.invalidateQueries({ queryKey: ARCADE_QUERY_KEY });
    });

    // The game has its own step in the history: the back button of the phone closes it, like the cross.
    useEffect(() => {
        if (!isOpen) return;
        const onBack = () => void close();
        window.addEventListener('popstate', onBack);
        return () => window.removeEventListener('popstate', onBack);
    }, [isOpen]);

    return {
        play,
        open() {
            window.history.pushState(null, '');
            void start();
        },
        restart: () => void start(),
        leave: () => window.history.back(),

        onProgress(taps: number[]) {
            standing.current = { userId: playerId, runId, taps };
        },
        /** The tower has fallen: its points are counted while the last scene plays. */
        async onDecided(taps: number[]) {
            standing.current = null;
            update({ outcome: await send({ userId: playerId, runId, taps }) });
        },
        /** An oral: the server counts each answer as it comes. */
        onCounted(outcome: GameResult | 'cut') {
            if (outcome !== 'cut') showResult(queryClient, outcome);
            update({ outcome });
        },
        onEnd: (ending: Ending) => update({ phase: 'over', ending }),
    };
}
