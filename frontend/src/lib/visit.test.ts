import { describe, expect, it } from 'vitest';
import {
    dayLine,
    hourText,
    listText,
    nearDay,
    openingStatus,
    priceText,
    profileOfSlug,
    rememberedSource,
    sameHoursEveryDay,
    skyAt,
    startingPrice,
    VISIT_PROFILES,
    visitDays,
    visitFormErrors,
    visitMoments,
    whatsappUrl,
    type PublicPass,
    type VisitHours,
} from './visit';

const at = (tunis: string) => new Date(`${tunis}:00+01:00`);
const day = (date: string, ...ranges: [string, string][]) => ({
    date,
    note: null,
    closed: ranges.length === 0,
    ranges: ranges.map(([opens, closes]) => ({ opens, closes })),
});
const week = (...ranges: [string, string][]): VisitHours => ({
    nextOpen: null,
    before: day('2026-12-21', ...ranges),
    days: ['22', '23', '24', '25', '26', '27', '28'].map((date) => day(`2026-12-${date}`, ...ranges)),
});

describe('open now or not', () => {
    const normal = week(['08:00', '00:00']);

    it('says until when it is open', () => {
        expect(openingStatus(normal, at('2026-12-22T08:00'))).toEqual({ kind: 'OPEN', until: '00:00' });
        expect(openingStatus(normal, at('2026-12-22T23:59'))).toEqual({ kind: 'OPEN', until: '00:00' });
    });

    it('says when it opens today, before the door and between two openings', () => {
        expect(openingStatus(normal, at('2026-12-22T06:30'))).toEqual({ kind: 'TODAY', at: '08:00' });
        const ramadan = week(['10:00', '16:00'], ['20:00', '02:00']);
        expect(openingStatus(ramadan, at('2026-12-22T17:00'))).toEqual({ kind: 'TODAY', at: '20:00' });
        expect(openingStatus(ramadan, at('2026-12-22T23:30'))).toEqual({ kind: 'OPEN', until: '02:00' });
    });

    it('stays open after midnight, until the evening before is over', () => {
        const ramadan = week(['10:00', '16:00'], ['20:00', '02:00']);
        expect(openingStatus(ramadan, at('2026-12-22T00:30'))).toEqual({ kind: 'OPEN', until: '02:00' });
        expect(openingStatus(ramadan, at('2026-12-22T02:00'))).toEqual({ kind: 'TODAY', at: '10:00' });
        // An answer kept past midnight: the evening before is then the first day of the list.
        expect(openingStatus(ramadan, at('2026-12-23T00:30'))).toEqual({ kind: 'OPEN', until: '02:00' });
        // Closed that evening: the door does not open at midnight.
        expect(openingStatus({ ...ramadan, before: day('2026-12-21') }, at('2026-12-22T00:30'))).toEqual({ kind: 'TODAY', at: '10:00' });
    });

    it('says which day it opens again', () => {
        const hours = week(['08:00', '18:00']);
        expect(openingStatus(hours, at('2026-12-22T19:00'))).toEqual({ kind: 'LATER', date: '2026-12-23', at: '08:00' });
        hours.days[1] = day('2026-12-23');
        expect(openingStatus(hours, at('2026-12-22T19:00'))).toEqual({ kind: 'LATER', date: '2026-12-24', at: '08:00' });
    });

    it('knows the reopening day after more than a week closed', () => {
        expect(openingStatus({ ...week(), nextOpen: '2027-01-10' }, at('2026-12-22T10:00'))).toEqual({ kind: 'LATER', date: '2027-01-10', at: null });
        expect(openingStatus(week(), at('2026-12-22T10:00'))).toBeNull();
        expect(openingStatus(null, at('2026-12-22T10:00'))).toBeNull();
    });

    it('reads yesterday’s page as today, when the answer was kept past midnight', () => {
        expect(openingStatus(normal, at('2026-12-23T09:00'))).toEqual({ kind: 'OPEN', until: '00:00' });
    });
});

describe('days to choose for a visit', () => {
    it('offers the next open days, today while there is still time to come', () => {
        const hours = week(['08:00', '00:00']);
        hours.days[2] = day('2026-12-24');
        expect(visitDays(hours, at('2026-12-22T10:00'))).toEqual(['2026-12-22', '2026-12-23', '2026-12-25', '2026-12-26', '2026-12-27']);
        expect(visitDays(hours, at('2026-12-22T23:30'))[0]).toBe('2026-12-23');
    });

    it('calls tomorrow only the day after today, not the next open day', () => {
        expect(nearDay('2026-12-26', '2026-12-26')).toBe('today');
        expect(nearDay('2026-12-27', '2026-12-26')).toBe('tomorrow');
        expect(nearDay('2027-01-01', '2026-12-31')).toBe('tomorrow');
        // Closed on the 27th: Monday the 28th keeps its name.
        expect(nearDay('2026-12-28', '2026-12-26')).toBeNull();
    });

    it('offers the next days when the hours are not known', () => {
        expect(visitDays(null, at('2026-12-30T10:00'))).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
    });
});

describe('how the page writes things', () => {
    it('writes hours the way each language says them', () => {
        expect(['08:00', '15:30', '00:00'].map((time) => hourText(time, 'fr'))).toEqual(['8\u00A0h', '15\u00A0h\u00A030', 'minuit']);
        expect(['08:00', '15:30', '00:00'].map((time) => hourText(time, 'en'))).toEqual(['8:00', '15:30', 'midnight']);
        expect(['08:00', '15:30', '00:00'].map((time) => hourText(time, 'ar'))).toEqual(['8:00', '15:30', 'منتصف الليل']);
        expect(listText(['18 places', '', null, '15 DT'], 'fr')).toBe('18 places, 15 DT');
        expect(listText(['18 مكانًا', '15 د.ت'], 'ar')).toBe('18 مكانًا، 15 د.ت');
    });

    it('writes round prices without zeros', () => {
        expect([28, 3.429, 1320].map((price) => priceText(price, 'fr'))).toEqual(['28\u00A0DT', '3,43\u00A0DT', '1\u00A0320\u00A0DT']);
        expect(priceText(3.5, 'en')).toBe('3.5\u00A0DT');
        expect(priceText(28, 'ar')).toBe('28\u00A0د.ت');
    });

    it('tells the light outside from the hour in Tunis', () => {
        expect(['03:00', '07:00', '12:00', '17:30', '20:00'].map((time) => skyAt(at(`2026-12-22T${time}`)))).toEqual([
            'night',
            'day',
            'day',
            'evening',
            'night',
        ]);
    });

    it('sums up the week in one line when every day is the same', () => {
        expect(sameHoursEveryDay(week(['08:00', '00:00']))).toEqual([{ opens: '08:00', closes: '00:00' }]);
        const hours = week(['08:00', '00:00']);
        hours.days[3] = day('2026-12-25');
        expect(sameHoursEveryDay(hours)).toBeNull();
        expect(sameHoursEveryDay(week())).toBeNull();
        expect(sameHoursEveryDay(null)).toBeNull();
    });

    it('opens WhatsApp with the message ready', () => {
        expect(whatsappUrl('Bonjour, je viens à 15 h & demie')).toBe(
            'https://wa.me/21690606616?text=Bonjour%2C%20je%20viens%20%C3%A0%2015%20h%20%26%20demie',
        );
    });
});

describe('where a visitor comes from', () => {
    const now = at('2026-12-22T10:00');
    const stored = (source: string, date: string) => JSON.stringify({ source, at: at(`${date}T10:00`).toISOString() });

    it('reads it from the link', () => {
        expect(rememberedSource({ search: '?src=Instagram&c=examens', referrer: '', stored: null, now })).toEqual({
            source: 'instagram',
            at: now.toISOString(),
        });
    });

    it('guesses it from the page they left', () => {
        const from = (referrer: string) => rememberedSource({ search: '', referrer, stored: null, now })?.source;
        expect(from('https://www.google.com/')).toBe('google');
        expect(from('https://www.google.tn/maps')).toBe('google');
        expect(from('https://l.instagram.com/?u=x')).toBe('instagram');
        expect(from('https://m.facebook.com/')).toBe('facebook');
        expect(from('https://bibliosquad.com/tarifs')).toBe('website');
        expect(from('https://notgoogle.com.example/')).toBeUndefined();
        expect(from('')).toBeUndefined();
    });

    it('keeps the first one for three months', () => {
        const link = { search: '?src=facebook', referrer: '', now };
        expect(rememberedSource({ ...link, stored: stored('instagram', '2026-11-01') })?.source).toBe('instagram');
        expect(rememberedSource({ ...link, stored: stored('instagram', '2026-08-01') })?.source).toBe('facebook');
        expect(rememberedSource({ ...link, stored: '{broken' })?.source).toBe('facebook');
        expect(rememberedSource({ ...link, search: '', stored: null })).toBeNull();
    });
});

describe('pages for one public', () => {
    it('finds the public of an address, and nothing for an unknown one', () => {
        expect(VISIT_PROFILES.map((profile) => profileOfSlug(profile.slug))).toEqual(VISIT_PROFILES.map((profile) => profile.key));
        expect(profileOfSlug('etudiants')).toBe('students');
        expect(profileOfSlug('autre')).toBeNull();
    });
});

describe('prices of one day', () => {
    const pass = (kind: PublicPass['kind'], price: number, from?: string, to?: string): PublicPass => ({
        id: `${kind}-${price}`,
        name: kind,
        price,
        kind,
        duration: null,
        unit: null,
        perDay: null,
        hours: from && to ? { from, to } : null,
    });
    const morning = pass('MORNING', 5, '08:00', '15:00');
    const evening = pass('EVENING', 5, '15:00', '00:00');
    const whole = pass('DAY', 8, '08:00', '00:00');

    it('places each pass on the hours of the day', () => {
        expect(dayLine([morning, evening, whole, pass('LONG', 28)])).toEqual([
            { pass: morning, start: 0, length: 43.75 },
            { pass: evening, start: 43.75, length: 56.25 },
            { pass: whole, start: 0, length: 100 },
        ]);
    });

    it('has no line without a pass that has hours', () => {
        expect(dayLine([pass('LONG', 28), pass('OTHER', 6)])).toEqual([]);
    });

    it('announces the lowest price, whatever the pass', () => {
        expect(startingPrice([whole, morning, pass('LONG', 28)])).toBe(5);
        expect(startingPrice([])).toBeNull();
    });
});

describe('the request form', () => {
    it('offers only the moments still possible today', () => {
        const now = at('2026-12-22T16:50');
        expect(visitMoments(null, '2026-12-22', now)).toEqual(['AFTERNOON', 'EVENING']);
        expect(visitMoments(null, '2026-12-22', at('2026-12-22T19:00'))).toEqual(['EVENING']);
        expect(visitMoments(null, '2026-12-23', now)).toEqual(['MORNING', 'AFTERNOON', 'EVENING']);
        expect(visitMoments(null, null, now)).toEqual(['MORNING', 'AFTERNOON', 'EVENING']);
    });

    it('leaves out the moments when the door is closed', () => {
        const hours = week(['08:00', '00:00']);
        const now = at('2026-12-22T09:00');
        hours.days[1] = day('2026-12-23', ['08:00', '17:00']);
        hours.days[2] = day('2026-12-24', ['14:00', '18:30']);
        hours.days[3] = day('2026-12-25', ['10:00', '16:00'], ['20:00', '02:00']);
        expect(visitMoments(hours, '2026-12-23', now)).toEqual(['MORNING', 'AFTERNOON']);
        // Half an hour of evening is not a visit.
        expect(visitMoments(hours, '2026-12-24', now)).toEqual(['AFTERNOON']);
        expect(visitMoments(hours, '2026-12-25', now)).toEqual(['MORNING', 'AFTERNOON', 'EVENING']);
        // The first open day after a long closure is not in the week: nothing is known about its hours.
        expect(visitMoments(hours, '2027-01-10', now)).toEqual(['MORNING', 'AFTERNOON', 'EVENING']);
    });

    it('checks the name and the phone before sending', () => {
        const check = (name: string, phone: string) => visitFormErrors({ name, phone });
        expect(check('Amel', '20 123 456')).toEqual({ name: false, phone: false });
        expect(check('Amel', '+216 20 123 456')).toEqual({ name: false, phone: false });
        expect(check('Amel', '٢٠ ١٢٣ ٤٥٦')).toEqual({ name: false, phone: false });
        expect(check(' A ', '20 123 45')).toEqual({ name: true, phone: true });
        expect(check('', 'vingt 20123456')).toEqual({ name: true, phone: true });
    });
});
