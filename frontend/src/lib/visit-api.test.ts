import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ask = vi.fn<typeof fetch>();
/** The API answers with a new number each time, to know which answer the page shows. */
const answer = (number: number) => Response.json({ data: { number } });

describe('what the public page asks the API', () => {
    let fetchVisitInfo: () => Promise<unknown>;

    beforeEach(async () => {
        vi.useFakeTimers({ now: new Date('2026-12-23T10:00:00Z') });
        vi.stubGlobal('fetch', ask);
        vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.example.com/');
        vi.resetModules();
        ({ fetchVisitInfo } = await import('./visit-api'));
    });
    afterEach(() => {
        ask.mockReset();
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
        vi.useRealTimers();
    });

    it('is never older than a minute, even for the first visitor of the day', async () => {
        ask.mockResolvedValueOnce(answer(1)).mockResolvedValueOnce(answer(2));
        expect(await fetchVisitInfo()).toEqual({ number: 1 });
        vi.advanceTimersByTime(8 * 3_600_000);
        expect(await fetchVisitInfo()).toEqual({ number: 2 });
        // The store of Next would give the old answer first, and ask for the new one after.
        expect(ask).toHaveBeenCalledWith('https://api.example.com/public/visit', expect.objectContaining({ cache: 'no-store' }));
    });

    it('is asked once for all the visitors of the same minute', async () => {
        ask.mockResolvedValueOnce(answer(1)).mockResolvedValueOnce(answer(2));
        const together = await Promise.all([fetchVisitInfo(), fetchVisitInfo(), fetchVisitInfo()]);
        vi.advanceTimersByTime(59_000);
        expect([...together, await fetchVisitInfo()]).toEqual(Array(4).fill({ number: 1 }));
        expect(ask).toHaveBeenCalledTimes(1);
    });

    it('does not remember a failure', async () => {
        ask.mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce(new Response('', { status: 500 })).mockResolvedValueOnce(answer(1));
        expect(await fetchVisitInfo()).toBeNull();
        expect(await fetchVisitInfo()).toBeNull();
        expect(await fetchVisitInfo()).toEqual({ number: 1 });
    });

    it('does not wait for ever', async () => {
        ask.mockResolvedValueOnce(answer(1));
        await fetchVisitInfo();
        expect(ask.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
    });
});
