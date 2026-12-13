import { describe, expect, it, jest } from '@jest/globals';
import { PassEndingService } from './pass-ending.service';

const day = (key: string) => new Date(`${key}T00:00:00.000Z`);
// 10:00 in Tunis.
const NOW = new Date('2026-12-13T09:00:00.000Z');

function setup(overrides: Record<string, unknown> = {}) {
  const row: Record<string, any> = {
    id: 's1',
    productName: '30 jours',
    endDate: day('2026-12-16'),
    activatedAt: new Date('2026-11-17T10:00:00.000Z'),
    endingSoonNotifiedAt: null,
    lastDayNotifiedAt: null,
    client: { user: { id: 'u1', deletedAt: null } },
    ...overrides,
  };
  const findMany = jest.fn(async (_args: any) => [row]);
  const updateMany = jest.fn(async ({ where, data }: any) => {
    const column = Object.keys(data)[0];
    if (where[column] !== null || row[column] !== null) return { count: 0 };
    row[column] = data[column];
    return { count: 1 };
  });
  const notifyUser = jest.fn<any>();
  const service = new PassEndingService({ subscription: { findMany, updateMany } } as never, { notifyUser } as never);
  return { service, notifyUser, findMany, updateMany };
}

describe('pass ending reminders', () => {
  it('tells the student 3 days before, once', async () => {
    const { service, notifyUser } = setup();
    expect(await service.remind(NOW)).toBe(1);
    expect(await service.remind(NOW)).toBe(0);
    expect(notifyUser).toHaveBeenCalledTimes(1);
    expect(notifyUser).toHaveBeenCalledWith('u1', expect.objectContaining({ inboxType: 'STUDENT_PASS_ENDING', url: '/espace/enter' }));
  });

  it('tells them again on the last day', async () => {
    const { service, notifyUser } = setup({ endDate: day('2026-12-13'), endingSoonNotifiedAt: day('2026-12-10') });
    expect(await service.remind(NOW)).toBe(1);
    expect(notifyUser.mock.calls[0][1]).toMatchObject({ title: 'Dernier jour de votre pass' });
  });

  it('only looks at longer passes ending today or in 3 days, with nothing paid after them', async () => {
    const { service, findMany } = setup();
    await service.remind(NOW);
    const where = findMany.mock.calls[0][0].where;
    expect(where.NOT).toEqual({ duration: 1, unit: 'DAY' });
    expect(where.OR.map((o: any) => o.endDate)).toEqual([day('2026-12-16'), day('2026-12-13')]);
    for (const option of where.OR) {
      expect(option.client.subscriptions.none).toMatchObject({ status: 'ACTIVE', deletedAt: null, endDate: { gt: option.endDate } });
    }
  });

  it('says nothing about a pass paid today', async () => {
    const { service, notifyUser } = setup({ activatedAt: new Date('2026-12-13T08:00:00.000Z') });
    expect(await service.remind(NOW)).toBe(0);
    expect(notifyUser).not.toHaveBeenCalled();
  });
});
