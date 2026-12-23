import { describe, expect, it } from '@jest/globals';
import { cleanSource, internationalPhone, isAllowedVisitDate, whatsappNumber } from './visit-request.rules';

describe('phone number of a request', () => {
  it('writes every Tunisian number the same way', () => {
    for (const typed of ['20 123 456', '20.123.456', '+216 20 123 456', '0021620123456', '216 20123456', ' 20-123-456 ']) {
      expect(internationalPhone(typed)).toBe('+21620123456');
    }
    expect(internationalPhone('74 123 456')).toBe('+21674123456');
  });

  it('reads the digits of an Arabic keyboard', () => {
    expect(internationalPhone('٢٠ ١٢٣ ٤٥٦')).toBe('+21620123456');
  });

  it('keeps a foreign number that has its country code', () => {
    expect(internationalPhone('+33 6 12 34 56 78')).toBe('+33612345678');
    expect(internationalPhone('+33 (0)6 12 34 56 78')).toBe('+33612345678');
    expect(internationalPhone('0033612345678')).toBe('+33612345678');
  });

  it('refuses what nobody can call', () => {
    for (const typed of ['', '123', '20 123 45', '20 123 4567', '10 123 456', 'abcdefgh', '+216 20 123', '0612345678', '+1']) {
      expect(internationalPhone(typed)).toBeNull();
    }
  });
});

describe('the number WhatsApp opens', () => {
  it('is any mobile number, from here or from abroad', () => {
    for (const mobile of ['20123456', '41123456', '55123456', '98123456']) {
      expect(whatsappNumber(`+216${mobile}`)).toBe(`216${mobile}`);
    }
    expect(whatsappNumber('+33612345678')).toBe('33612345678');
  });

  it('is never a Tunisian landline', () => {
    expect(whatsappNumber('+21674123456')).toBeNull();
    expect(whatsappNumber('+21631123456')).toBeNull();
  });
});

describe('where a visitor comes from', () => {
  it('keeps the known sources and calls the rest other', () => {
    expect(cleanSource('instagram')).toBe('instagram');
    expect(cleanSource(' Instagram ')).toBe('instagram');
    expect(cleanSource('<script>')).toBe('other');
    expect(cleanSource('')).toBeNull();
    expect(cleanSource(undefined)).toBeNull();
  });
});

describe('the day of the visit', () => {
  it('goes from today to three months ahead, in Tunis', () => {
    const now = new Date('2026-12-22T23:30:00Z'); // already the 23rd in Tunis
    expect(isAllowedVisitDate('2026-12-22', now)).toBe(false);
    expect(isAllowedVisitDate('2026-12-23', now)).toBe(true);
    expect(isAllowedVisitDate('2027-03-20', now)).toBe(true);
    expect(isAllowedVisitDate('2027-04-20', now)).toBe(false);
    expect(isAllowedVisitDate('2026-13-45', now)).toBe(false);
    expect(isAllowedVisitDate('2027-02-30', now)).toBe(false);
  });
});
