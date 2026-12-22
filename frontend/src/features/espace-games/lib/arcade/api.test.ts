import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-error';
import { insist } from './api';

describe('asking again when the network fails', () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());

    it('gives the answer once the network is back', async () => {
        const request = vi.fn<() => Promise<string>>();
        request
            .mockRejectedValueOnce(new TypeError('Failed to fetch'))
            .mockRejectedValueOnce(new ApiError('down', 502));
        request.mockResolvedValue('ok');
        const answer = insist(request);
        await vi.runAllTimersAsync();
        expect(await answer).toBe('ok');
        expect(request).toHaveBeenCalledTimes(3);
    });

    it('does not insist when the server says no, and gives up after a few tries', async () => {
        const refused = vi.fn().mockRejectedValue(new ApiError('no', 409));
        await expect(insist(refused)).rejects.toThrow('no');
        expect(refused).toHaveBeenCalledTimes(1);

        const down = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
        const failed = expect(insist(down)).rejects.toThrow('Failed to fetch');
        await vi.runAllTimersAsync();
        await failed;
        expect(down).toHaveBeenCalledTimes(4);
    });

    it('asks again when the server does not answer at all', async () => {
        const request = vi.fn<() => Promise<string>>();
        request.mockReturnValueOnce(new Promise(() => {}));
        request.mockResolvedValue('ok');
        const answer = insist(request);
        await vi.runAllTimersAsync();
        expect(await answer).toBe('ok');
    });

    it('leaves the network more and more time to come back: ten seconds in five tries', async () => {
        const backAt = Date.now() + 10_000;
        const request = vi.fn(async () => {
            if (Date.now() < backAt) throw new TypeError('Failed to fetch');
            return 'ok';
        });
        const answer = expect(insist(request, 5)).resolves.toBe('ok');
        await vi.runAllTimersAsync();
        await answer;
    });
});
