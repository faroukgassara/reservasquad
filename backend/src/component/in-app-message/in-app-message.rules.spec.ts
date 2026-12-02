import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from '@jest/globals';
import {
  cleanMessageBody,
  IN_APP_BODY_MAX,
  isAddressedTo,
  messageState,
  resolveMessageWindow,
} from './in-app-message.rules';

const NOW = new Date('2026-12-02T10:00:00.000Z'); // 11:00 in Tunis

describe('resolveMessageWindow', () => {
  it('publishing now: starts now, ends at the Tunis end time', () => {
    const w = resolveMessageWindow({ endsFor: '2026-12-16T11:00' }, NOW);
    expect(w.startsAt).toEqual(NOW);
    expect(w.endsAt.toISOString()).toBe('2026-12-16T10:00:00.000Z');
  });

  it('scheduled: start read as Tunis time, at least 5 minutes ahead', () => {
    const w = resolveMessageWindow({ startsFor: '2026-12-03T08:00', endsFor: '2026-12-10T08:00' }, NOW);
    expect(w.startsAt.toISOString()).toBe('2026-12-03T07:00:00.000Z');
    expect(() => resolveMessageWindow({ startsFor: '2026-12-02T11:04', endsFor: '2026-12-10T08:00' }, NOW)).toThrow(
      BadRequestException,
    );
  });

  it('the end must be at least 1 hour after the start and at most 180 days after it', () => {
    expect(() => resolveMessageWindow({ endsFor: '2026-12-02T11:59' }, NOW)).toThrow(BadRequestException);
    expect(resolveMessageWindow({ endsFor: '2026-12-02T12:00' }, NOW).endsAt.toISOString()).toBe(
      '2026-12-02T11:00:00.000Z',
    );
    expect(() => resolveMessageWindow({ endsFor: '2027-06-01T12:00' }, NOW)).toThrow(BadRequestException);
    expect(() =>
      resolveMessageWindow({ startsFor: '2026-12-10T08:00', endsFor: '2026-12-09T08:00' }, NOW),
    ).toThrow(BadRequestException);
  });

  it('refuses malformed values', () => {
    expect(() => resolveMessageWindow({ endsFor: 'next week' }, NOW)).toThrow(BadRequestException);
    expect(() => resolveMessageWindow({ endsFor: '2026-02-30T10:00' }, NOW)).toThrow(BadRequestException);
  });
});

describe('cleanMessageBody', () => {
  it('keeps formatting and strips scripts and event handlers', () => {
    const out = cleanMessageBody('<p><strong>Horaires</strong> <img src="https://x.tn/a.png" onerror="alert(1)"></p><script>alert(1)</script>');
    expect(out).toContain('<strong>Horaires</strong>');
    expect(out).toContain('<img src="https://x.tn/a.png"');
    expect(out).not.toMatch(/script|onerror/);
  });

  it('drops class attributes, so pasted app styles (fixed overlays, hidden…) cannot apply in the pop-up', () => {
    const out = cleanMessageBody('<div class="fixed inset-0 z-50"><p class="hidden">Texte</p></div>');
    expect(out).toContain('Texte');
    expect(out).not.toMatch(/class=/);
  });

  it('accepts an image on its own', () => {
    expect(cleanMessageBody('<p><img src="https://x.tn/a.png"></p>')).toContain('<img');
  });

  it('refuses empty content and content that is too long', () => {
    expect(() => cleanMessageBody('<p><br></p>  ')).toThrow(BadRequestException);
    expect(() => cleanMessageBody('<script>x</script>')).toThrow(BadRequestException);
    expect(() => cleanMessageBody(`<p>${'a'.repeat(IN_APP_BODY_MAX)}</p>`)).toThrow(BadRequestException);
  });
});

describe('messageState', () => {
  const row = { startsAt: new Date('2026-12-02T09:00:00Z'), endsAt: new Date('2026-12-03T09:00:00Z'), withdrawnAt: null };
  it('scheduled before the start, live in between, ended after the end or once withdrawn', () => {
    expect(messageState(row, new Date('2026-12-02T08:59:00Z'))).toBe('SCHEDULED');
    expect(messageState(row, NOW)).toBe('LIVE');
    expect(messageState(row, new Date('2026-12-03T09:00:00Z'))).toBe('ENDED');
    expect(messageState({ ...row, withdrawnAt: new Date('2026-12-02T09:30:00Z') }, NOW)).toBe('ENDED');
  });
});

describe('isAddressedTo', () => {
  it('ALL reaches everyone; SELECTED only the chosen clients', () => {
    expect(isAddressedTo({ audience: 'ALL', targetClientIds: [] }, 'c9')).toBe(true);
    expect(isAddressedTo({ audience: 'SELECTED', targetClientIds: ['c1', 'c2'] }, 'c2')).toBe(true);
    expect(isAddressedTo({ audience: 'SELECTED', targetClientIds: ['c1', 'c2'] }, 'c9')).toBe(false);
  });
});
