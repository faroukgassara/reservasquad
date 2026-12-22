import { createPersistentStore } from '../storage';

/** A tower that ended without network: the server has not counted it yet. */
export interface WaitingGame {
    userId: string;
    runId: string;
    /** For each book, the milliseconds before the tap. */
    taps: number[];
}

export function parseWaitingGames(value: unknown): WaitingGame[] {
    if (!Array.isArray(value)) return [];
    return value.filter((item: unknown): item is WaitingGame => {
        if (typeof item !== 'object' || item === null) return false;
        const { userId, runId, taps } = item as Record<string, unknown>;
        return (
            typeof userId === 'string' &&
            typeof runId === 'string' &&
            Array.isArray(taps) &&
            taps.every((tap) => typeof tap === 'number')
        );
    });
}

export const waitingGames = createPersistentStore<WaitingGame[]>('bs-arcade-waiting', [], parseWaitingGames);
