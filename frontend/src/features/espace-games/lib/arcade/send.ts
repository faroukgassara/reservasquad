import { finishGame, insist, isRefusal, type GameResult } from './api';
import { waitingGames, type WaitingGame } from './saved';

/** What became of a finished game: counted, kept on the phone for later, or refused by the server. */
export type Sent = GameResult | 'kept' | 'refused';

const others = (runId: string) => waitingGames.get().filter((game) => game.runId !== runId);

/** Has the server count a finished game. The phone keeps the game until the server has answered. */
export async function sendGame(game: WaitingGame, tries?: number): Promise<Sent> {
    const { runId, taps } = game;
    waitingGames.set([...others(runId), game]);
    try {
        const result = await insist(() => finishGame(runId, taps), tries);
        waitingGames.set(others(runId));
        return result;
    } catch (error) {
        if (!isRefusal(error)) return 'kept';
        waitingGames.set(others(runId));
        return 'refused';
    }
}

/** Sends the games that ended without network. Tells whether the server has counted one. */
export async function sendWaitingGames(userId: string): Promise<boolean> {
    let counted = false;
    for (const game of waitingGames.get().filter((waiting) => waiting.userId === userId)) {
        const sent = await sendGame(game, 1);
        if (typeof sent === 'object') counted = true;
    }
    return counted;
}
