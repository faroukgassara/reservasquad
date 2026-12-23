import { beforeEach, describe, expect, it } from '@jest/globals';
import type { Request } from 'express';
import { bodyField, consumeAttempt, resetRateLimits } from './rate-limit.guard';

describe('rate limit counters', () => {
  beforeEach(() => resetRateLimits());

  it('allows up to the limit, then refuses within the window', () => {
    const now = 1_000_000;
    for (let i = 0; i < 3; i += 1) {
      expect(consumeAttempt('login:email:a@x.tn', 3, 60_000, now)).toBe(true);
    }
    expect(consumeAttempt('login:email:a@x.tn', 3, 60_000, now + 10)).toBe(false);
  });

  it('starts a fresh window once the previous one has passed', () => {
    const now = 1_000_000;
    for (let i = 0; i < 4; i += 1) consumeAttempt('k', 3, 60_000, now);
    expect(consumeAttempt('k', 3, 60_000, now + 60_000)).toBe(true);
  });

  it('keeps separate counters per key, so one account cannot lock out another', () => {
    const now = 1_000_000;
    for (let i = 0; i < 5; i += 1) consumeAttempt('login:email:a@x.tn', 3, 60_000, now);
    expect(consumeAttempt('login:email:b@x.tn', 3, 60_000, now)).toBe(true);
  });

  it('normalises body fields so spacing and case share a counter', () => {
    const key = bodyField('email');
    expect(key({ body: { email: ' A@X.tn ' } } as Request)).toBe('a@x.tn');
    expect(key({ body: {} } as Request)).toBeNull();
    expect(key({ body: { email: 42 } } as unknown as Request)).toBeNull();
  });

  it('keeps only the start of a very long value: a counter stays in memory for an hour', () => {
    expect(bodyField('phone')({ body: { phone: '2'.repeat(500_000) } } as Request)).toHaveLength(200);
  });
});
