import { describe, expect, it } from '@jest/globals';
import { EFeedbackStatus } from 'src/generated/prisma/client';
import { cleanText, nextResolvedAt, senderForAdmin } from './feedback.rules';

describe('feedback rules', () => {
  const now = new Date('2026-12-02T10:00:00Z');
  const earlier = new Date('2026-12-01T08:00:00Z');

  describe('nextResolvedAt', () => {
    it('stamps the time when a report becomes resolved', () => {
      expect(nextResolvedAt({ status: EFeedbackStatus.NEW, resolvedAt: null }, EFeedbackStatus.RESOLVED, now)).toBe(now);
    });

    it('keeps the original time when an already resolved report is saved again', () => {
      expect(
        nextResolvedAt({ status: EFeedbackStatus.RESOLVED, resolvedAt: earlier }, EFeedbackStatus.RESOLVED, now),
      ).toBe(earlier);
    });

    it('clears it when a report is reopened', () => {
      expect(
        nextResolvedAt({ status: EFeedbackStatus.RESOLVED, resolvedAt: earlier }, EFeedbackStatus.IN_PROGRESS, now),
      ).toBeNull();
    });
  });

  describe('senderForAdmin', () => {
    const createdBy = { id: 'u1', firstName: 'Sana', lastName: 'Ben Ali', email: 'sana@example.test' };

    it('shows the sender of a named report', () => {
      expect(senderForAdmin({ anonymous: false, createdBy })).toEqual({
        name: 'Sana Ben Ali',
        email: 'sana@example.test',
      });
    });

    it('hides everything about the sender of an anonymous report', () => {
      expect(senderForAdmin({ anonymous: true, createdBy })).toBeNull();
    });
  });

  describe('cleanText', () => {
    it('trims and turns blank into null', () => {
      expect(cleanText('  Wi-Fi coupé  ')).toBe('Wi-Fi coupé');
      expect(cleanText('   ')).toBeNull();
      expect(cleanText(undefined)).toBeNull();
    });
  });
});
