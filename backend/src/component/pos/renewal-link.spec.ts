import { describe, expect, it, jest } from '@jest/globals';
import { linkAppRenewals } from './renewal-link';

const day = (key: string) => new Date(`${key}T00:00:00.000Z`);
type Row = Record<string, any>;
const pass = (id: string, start: string, end: string, over: Row = {}): Row => ({
  id, clientId: 'c1', status: 'ACTIVE', duration: 30, unit: 'DAY', note: null, renewedFromId: null, deletedAt: null,
  startDate: day(start), endDate: day(end), ...over,
});

/** The customer's passes, with the few filters this rule uses. */
function fakeTx(rows: Row[]) {
  const isDayPass = (row: Row) => row.duration === 1 && row.unit === 'DAY';
  const kept = (row: Row, where: Row) => !where.NOT || !isDayPass(row);
  return {
    subscription: {
      findMany: jest.fn(async ({ where }: Row) =>
        rows.filter((row) => where.id.in.includes(row.id) && row.note === where.note && row.renewedFromId === null && kept(row, where))),
      findFirst: jest.fn(async ({ where }: Row) =>
        rows.find((row) =>
          row.id !== where.id.not && row.clientId === where.clientId && row.status === where.status && !row.deletedAt &&
          row.endDate.getTime() === where.endDate.getTime() && !rows.some((other) => other.renewedFromId === row.id) && kept(row, where)) ?? null),
      update: jest.fn(async ({ where, data }: Row) => Object.assign(rows.find((row) => row.id === where.id)!, data)),
    },
  };
}

async function link(rows: Row[], ids = ['new']) {
  await linkAppRenewals(fakeTx(rows) as never, ids);
  return rows.find((row) => row.id === 'new')!.renewedFromId;
}

const asked = { note: 'ESPACE_ENTER' };

describe('a renewal bought in the app', () => {
  const current = pass('now', '2026-11-18', '2026-12-17');

  it('is linked to the pass it follows, so the till sees it as renewed', async () => {
    expect(await link([{ ...current }, pass('new', '2026-12-18', '2027-01-16', asked)])).toBe('now');
  });

  it.each([
    ['starts later than the day after', [pass('new', '2026-12-20', '2027-01-18', asked)]],
    ['was made by staff', [pass('new', '2026-12-18', '2027-01-16')]],
    ['is a day pass', [pass('new', '2026-12-18', '2026-12-18', { ...asked, duration: 1 })]],
    ['belongs to somebody else', [pass('new', '2026-12-18', '2027-01-16', { ...asked, clientId: 'c2' })]],
    ['comes after a pass staff already renewed', [pass('till', '2026-12-18', '2027-01-16', { renewedFromId: 'now' }), pass('new', '2026-12-18', '2027-01-16', asked)]],
  ])('is not linked when it %s', async (_, others) => {
    expect(await link([{ ...current }, ...others])).toBeNull();
  });

  it('never follows a day pass', async () => {
    const dayPass = pass('day', '2026-12-17', '2026-12-17', { duration: 1 });
    expect(await link([dayPass, pass('new', '2026-12-18', '2027-01-16', asked)])).toBeNull();
  });

  it('asks nothing when the sale activated no pass', async () => {
    const tx = fakeTx([]);
    await linkAppRenewals(tx as never, []);
    expect(tx.subscription.findMany).not.toHaveBeenCalled();
  });
});
