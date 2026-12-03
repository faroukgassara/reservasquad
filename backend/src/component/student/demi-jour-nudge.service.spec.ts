import { describe, expect, it, jest } from '@jest/globals';
import { DemiJourNudgeService } from './demi-jour-nudge.service';

describe('DemiJourNudgeService.tick', () => {
  it('skips outside the Tunis 15:00 hour and only runs once per day', async () => {
    const sendToUser = jest.fn(async () => ({ devices: 1, sent: 1, removed: 0, failed: 0 }));
    const prisma = {
      subscription: {
        findMany: jest.fn(async () => [
          {
            id: 's1',
            productName: 'Abonnement Demi-Journée (JOUR)',
            duration: 1,
            unit: 'DAY',
            clientId: 'c1',
            client: { user: { id: 'u1', deletedAt: null } },
          },
        ]),
      },
    };
    const push = { getPublicKey: () => 'key', sendToUser };
    const service = new DemiJourNudgeService(prisma as never, push as never);

    // 10:00 Tunis = 09:00 UTC
    await expect(service.tick(new Date('2026-12-03T09:00:00.000Z'))).resolves.toEqual({
      sent: 0,
      skipped: true,
    });
    expect(sendToUser).not.toHaveBeenCalled();

    // 15:00 Tunis = 14:00 UTC
    await expect(service.tick(new Date('2026-12-03T14:00:00.000Z'))).resolves.toEqual({
      sent: 1,
      skipped: false,
    });
    expect(sendToUser).toHaveBeenCalledTimes(1);

    // Same hour again — already nudged today
    await expect(service.tick(new Date('2026-12-03T14:20:00.000Z'))).resolves.toEqual({
      sent: 0,
      skipped: true,
    });
    expect(sendToUser).toHaveBeenCalledTimes(1);
  });
});
