import { describe, expect, it } from '@jest/globals';
import { toStudentCreditView, type StudentCreditSource } from './student-credit';

const credit = (overrides: Partial<StudentCreditSource>): StudentCreditSource => ({
  id: 'c',
  date: new Date('2026-11-01'),
  amount: '10.00',
  description: null,
  quantity: null,
  product: null,
  payments: [],
  ...overrides,
});

describe('toStudentCreditView', () => {
  it('totals what was owed, paid and is still due', () => {
    const view = toStudentCreditView([
      credit({ id: 'a', amount: '12.50', payments: [{ id: 'p1', date: new Date('2026-11-05'), amount: '5.00' }] }),
      credit({ id: 'b', amount: '3.20' }),
    ]);
    expect(view.totalCredit).toBe(15.7);
    expect(view.totalPaid).toBe(5);
    expect(view.remaining).toBe(10.7);
  });

  it('lists open debts first (oldest on top), then settled ones (newest first)', () => {
    const view = toStudentCreditView([
      credit({ id: 'settled-old', date: new Date('2026-09-01'), amount: '4', payments: [{ id: 'p', date: new Date('2026-09-02'), amount: '4' }] }),
      credit({ id: 'open-new', date: new Date('2026-11-20'), amount: '2' }),
      credit({ id: 'settled-new', date: new Date('2026-10-01'), amount: '1', payments: [{ id: 'q', date: new Date('2026-10-02'), amount: '1' }] }),
      credit({ id: 'open-old', date: new Date('2026-10-15'), amount: '6' }),
    ]);
    expect(view.credits.map((line) => line.id)).toEqual(['open-old', 'open-new', 'settled-new', 'settled-old']);
  });

  it('labels a line by its description, else the product name', () => {
    const view = toStudentCreditView([
      credit({ id: 'a', description: '  Café + croissant ', product: { name: 'Café' } }),
      credit({ id: 'b', description: '   ', product: { name: 'Pass journée' } }),
      credit({ id: 'c' }),
    ]);
    expect(Object.fromEntries(view.credits.map((line) => [line.id, line.label]))).toEqual({
      a: 'Café + croissant',
      b: 'Pass journée',
      c: null,
    });
  });

  it('is empty without credit', () => {
    expect(toStudentCreditView([])).toEqual({ totalCredit: 0, totalPaid: 0, remaining: 0, credits: [] });
  });
});
