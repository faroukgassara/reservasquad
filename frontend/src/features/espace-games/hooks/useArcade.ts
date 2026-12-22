'use client';

import { useEffect } from 'react';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import { fetchGames, fetchRankings, type GameResult } from '@/features/espace-games/lib/arcade/api';
import type { ArcadeGameId } from '@/features/espace-games/lib/arcade/games';
import { sendWaitingGames } from '@/features/espace-games/lib/arcade/send';

export const ARCADE_QUERY_KEY = ['arcade'];
const gamesQuery = {
    queryKey: [...ARCADE_QUERY_KEY, 'games'],
    queryFn: fetchGames,
};
const rankingsKey = (game: ArcadeGameId) => [...ARCADE_QUERY_KEY, 'rankings', game];

export function usePlayerId(): string {
    return useSession().data?.user.id ?? '';
}

/** The record, the points and the rank of the student in each ranked game. */
export function useArcadeStats() {
    return useQuery(gamesQuery).data?.games ?? [];
}

export function useRankings(game: ArcadeGameId) {
    return useQuery({
        queryKey: rankingsKey(game),
        queryFn: () => fetchRankings(game),
    });
}

/** A game has just been counted: the pages show it without asking the server again. */
export function showResult(queryClient: QueryClient, { stats, rankings }: GameResult) {
    queryClient.setQueryData<Awaited<ReturnType<typeof fetchGames>>>(
        gamesQuery.queryKey,
        (data) =>
            data && {
                ...data,
                games: data.games.map((game) => (game.game === stats.game ? stats : game)),
            },
    );
    queryClient.setQueryData(rankingsKey(stats.game), rankings);
}

/** Sends the games that ended without network, now and each time the network comes back. */
export function useWaitingGames() {
    const playerId = usePlayerId();
    const queryClient = useQueryClient();

    useEffect(() => {
        if (!playerId) return;
        const send = async () => {
            if (await sendWaitingGames(playerId)) void queryClient.invalidateQueries({ queryKey: ARCADE_QUERY_KEY });
        };
        void send();
        window.addEventListener('online', send);
        return () => window.removeEventListener('online', send);
    }, [playerId, queryClient]);
}
