import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from '@jest/globals';
import {
  ANNOUNCEMENT_BODY_MAX,
  ANNOUNCEMENT_TITLE_MAX,
  normalizeAnnouncement,
  parseScheduledFor,
  pickRecipients,
} from './announcement.rules';

describe('parseScheduledFor', () => {
  const now = new Date('2026-12-02T10:00:00.000Z'); // 11:00 in Tunis

  it('reads the time as Tunis wall clock (UTC+1)', () => {
    expect(parseScheduledFor('2026-12-03T08:00', now).toISOString()).toBe('2026-12-03T07:00:00.000Z');
  });

  it('accepts exactly 5 minutes ahead and refuses less', () => {
    expect(parseScheduledFor('2026-12-02T11:05', now).toISOString()).toBe('2026-12-02T10:05:00.000Z');
    expect(() => parseScheduledFor('2026-12-02T11:04', now)).toThrow(BadRequestException);
    expect(() => parseScheduledFor('2026-12-01T08:00', now)).toThrow(BadRequestException);
  });

  it('refuses more than 60 days ahead', () => {
    expect(parseScheduledFor('2027-01-31T11:00', now).toISOString()).toBe('2027-01-31T10:00:00.000Z');
    expect(() => parseScheduledFor('2027-02-01T11:01', now)).toThrow(BadRequestException);
  });

  it('refuses malformed or impossible values', () => {
    expect(() => parseScheduledFor('tomorrow', now)).toThrow(BadRequestException);
    expect(() => parseScheduledFor('2026-13-01T08:00', now)).toThrow(BadRequestException);
    expect(() => parseScheduledFor('2026-12-03T25:00', now)).toThrow(BadRequestException);
  });
});

const REACHABLE = [
  { clientId: 'c1', userId: 'u1' },
  { clientId: 'c2', userId: 'u2' },
];

describe('normalizeAnnouncement', () => {
  it('trims the texts, collapses spaces in the title and maps the page to its path', () => {
    expect(normalizeAnnouncement({ title: '  Wi-Fi   coupé ', body: ' Retour vers 11h ', page: 'HOME' })).toEqual({
      title: 'Wi-Fi coupé',
      body: 'Retour vers 11h',
      url: '/espace',
    });
    expect(normalizeAnnouncement({ title: 'A', body: 'B', page: 'SIGNALER' }).url).toBe('/espace/signaler');
  });

  it('refuses an empty or blank title or message', () => {
    expect(() => normalizeAnnouncement({ title: '   ', body: 'B', page: 'HOME' })).toThrow(BadRequestException);
    expect(() => normalizeAnnouncement({ title: 'A', body: '', page: 'HOME' })).toThrow(BadRequestException);
  });

  it('accepts the maximum lengths and refuses one character more', () => {
    const title = 't'.repeat(ANNOUNCEMENT_TITLE_MAX);
    const body = 'b'.repeat(ANNOUNCEMENT_BODY_MAX);
    expect(ANNOUNCEMENT_TITLE_MAX).toBe(60);
    expect(ANNOUNCEMENT_BODY_MAX).toBe(180);
    expect(normalizeAnnouncement({ title, body, page: 'HOME' }).title).toBe(title);
    expect(() => normalizeAnnouncement({ title: `${title}t`, body, page: 'HOME' })).toThrow(BadRequestException);
    expect(() => normalizeAnnouncement({ title, body: `${body}b`, page: 'HOME' })).toThrow(BadRequestException);
  });

  it('refuses a page outside the list', () => {
    expect(() => normalizeAnnouncement({ title: 'A', body: 'B', page: 'ADMIN' as never })).toThrow(BadRequestException);
  });
});

describe('pickRecipients', () => {
  it('ALL: every reachable client', () => {
    expect(pickRecipients(REACHABLE, 'ALL')).toEqual(REACHABLE);
  });

  it('SELECTED: only reachable ones, each once', () => {
    expect(pickRecipients(REACHABLE, 'SELECTED', ['c1', 'c1', 'ghost'])).toEqual([{ clientId: 'c1', userId: 'u1' }]);
  });

  it('SELECTED with nobody chosen is refused', () => {
    expect(() => pickRecipients(REACHABLE, 'SELECTED', [])).toThrow(BadRequestException);
    expect(() => pickRecipients(REACHABLE, 'SELECTED')).toThrow(BadRequestException);
  });
});
