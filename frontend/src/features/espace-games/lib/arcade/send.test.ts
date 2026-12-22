import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-error';
import { finishGame, type GameResult } from './api';
import { waitingGames, type WaitingGame } from './saved';
import { sendGame, sendWaitingGames } from './send';

vi.mock('./api', async (original) => ({
    ...(await original<typeof import('./api')>()),
    finishGame: vi.fn(),
}));

const finish = vi.mocked(finishGame);
const result = { score: 120 } as GameResult;
const offline = new TypeError('Failed to fetch');
const tower: WaitingGame = { userId: 'u1', runId: 'r1', taps: [800, 700] };
const another: WaitingGame = { userId: 'u1', runId: 'r2', taps: [650] };

/** Runs a request to its end without waiting for real between the tries. */
async function finished<T>(request: Promise<T>): Promise<T> {
    await vi.runAllTimersAsync();
    return request;
}

describe('sending finished games', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        finish.mockReset();
        waitingGames.set([]);
    });
    afterEach(() => void vi.useRealTimers());

    it('keeps the game on the phone until the server has counted it', async () => {
        finish.mockImplementation(async () => {
            expect(waitingGames.get()).toEqual([tower]);
            return result;
        });
        expect(await finished(sendGame(tower))).toBe(result);
        expect(finish).toHaveBeenCalledWith('r1', [800, 700]);
        expect(waitingGames.get()).toEqual([]);
    });

    it('sends it later when there is no network', async () => {
        finish.mockRejectedValue(offline);
        expect(await finished(sendGame(tower))).toBe('kept');
        expect(await finished(sendGame(another))).toBe('kept');
        expect(waitingGames.get()).toEqual([tower, another]);

        finish.mockResolvedValue(result);
        expect(await finished(sendWaitingGames('u1'))).toBe(true);
        expect(waitingGames.get()).toEqual([]);
    });

    it('drops a game the server refuses', async () => {
        finish.mockRejectedValue(new ApiError('This game does not add up', 400));
        expect(await finished(sendGame(tower))).toBe('refused');
        expect(waitingGames.get()).toEqual([]);
    });

    it('leaves the games of another student alone', async () => {
        const other = { ...tower, userId: 'u2', runId: 'r9' };
        waitingGames.set([other]);
        expect(await finished(sendWaitingGames('u1'))).toBe(false);
        expect(finish).not.toHaveBeenCalled();
        expect(waitingGames.get()).toEqual([other]);
    });

    it('asks again when the server does not answer at all', async () => {
        finish.mockReturnValueOnce(new Promise(() => {})).mockResolvedValue(result);
        expect(await finished(sendGame(tower))).toBe(result);
        expect(finish).toHaveBeenCalledTimes(2);
    });
});
