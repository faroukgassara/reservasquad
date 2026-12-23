import { describe, expect, it } from '@jest/globals';
import { companyPack, describePass, sortPasses, type PassProduct } from './public-visit.rules';

const product = (name: string, price: number, duration: number | null = null, unit: string | null = null): PassProduct => ({
  id: name,
  name,
  price,
  subscriptionDuration: duration,
  subscriptionUnit: unit as PassProduct['subscriptionUnit'],
});

describe('public price list', () => {
  it('tells half days and days apart, with the hours they open', () => {
    expect(describePass(product('Abonnement Demi-Journée (JOUR)', 5))).toMatchObject({
      kind: 'MORNING',
      price: 5,
      hours: { from: '08:00', to: '15:00' },
      perDay: null,
    });
    expect(describePass(product('Abonnement Demi-Journée (Nuit)', 5))).toMatchObject({
      kind: 'EVENING',
      // It starts when the morning ends, as on the posters. The door lets people in an hour earlier.
      hours: { from: '15:00', to: '00:00' },
    });
    expect(describePass(product('Abonnement Journée Complet', 8))).toMatchObject({
      kind: 'DAY',
      hours: { from: '08:00', to: '00:00' },
    });
  });

  it('gives longer passes the price of one day', () => {
    expect(describePass(product('Abonnement 7 J journée complet', 28, 7, 'DAY'))).toMatchObject({
      kind: 'LONG',
      duration: 7,
      unit: 'DAY',
      perDay: 4,
      hours: null,
    });
    expect(describePass(product('Abonnement 14 J journée complet', 48, 14, 'DAY')).perDay).toBe(3.429);
    expect(describePass(product('Abonnement 6 Mois journée complet', 488, 6, 'MONTH')).perDay).toBe(2.711);
  });

  it('never promises whole days for a pass of half days', () => {
    expect(describePass(product('Abonnement 7 J Demi-journée', 24, 7, 'DAY'))).toMatchObject({ kind: 'OTHER', name: '7 J Demi-journée' });
  });

  it('keeps the name of a pass whose length is not known', () => {
    expect(describePass(product('Abonnement 7 J Demi-journée', 24, 1, 'DAY'))).toMatchObject({
      kind: 'OTHER',
      name: '7 J Demi-journée',
      duration: null,
      perDay: null,
    });
    expect(describePass(product('Abonnement Découverte', 12))).toMatchObject({ kind: 'OTHER', name: 'Découverte' });
  });

  it('shows the shortest first, whatever the order they come in', () => {
    const passes = [
      product('Abonnement 6 Mois journée complet', 488, 6, 'MONTH'),
      product('Abonnement Découverte', 12),
      product('Abonnement 30 J journée complet', 88, 30, 'DAY'),
      product('Abonnement Journée Complet', 8),
      product('Abonnement Demi-Journée (Nuit)', 5),
      product('Abonnement 7 J journée complet', 28, 7, 'DAY'),
      product('Abonnement Demi-Journée (JOUR)', 5),
    ].map(describePass);
    expect(sortPasses(passes).map((pass) => [pass.kind, pass.duration])).toEqual([
      ['MORNING', null],
      ['EVENING', null],
      ['DAY', null],
      ['LONG', 7],
      ['LONG', 30],
      ['LONG', 6],
      ['OTHER', null],
    ]);
  });

  it('gives company packs their price a month', () => {
    expect(companyPack(product('Pack Bronze', 540, 1, 'YEAR'))).toEqual({ id: 'Pack Bronze', name: 'Bronze', price: 540, perMonth: 45 });
    expect(companyPack(product('Pack Gold', 330, 3, 'MONTH'))).toMatchObject({ name: 'Gold', perMonth: 110 });
  });
});
