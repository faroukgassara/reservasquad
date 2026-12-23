import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';

/**
 * Rate limits keyed on what is being attacked (an email, a phone, a CIN, an invite token),
 * not on the caller's IP. Every browser request reaches this API through the Next.js server,
 * and students share the library Wi-Fi, so per-IP limits would lock everyone out together.
 *
 * Counters live in this process's memory: enough for a single API instance. If the API is
 * ever scaled to several instances, move the counters to a shared store (e.g. Redis).
 */
export interface RateLimitRule {
  /** Groups counters, e.g. "login:email". */
  name: string;
  limit: number;
  windowMs: number;
  /** The value to count attempts against; rules whose key is empty are skipped. */
  key: (req: Request) => unknown;
}

const RATE_LIMIT_RULES = 'rateLimitRules';

export const RateLimit = (...rules: RateLimitRule[]) => SetMetadata(RATE_LIMIT_RULES, rules);

/** Longer than any email, phone or token. The guard runs before the body is checked, and keeps its keys in memory. */
const MAX_KEY_LENGTH = 200;

/** Reads a string field from the JSON body, normalised so "A@x.com " and "a@x.com" share a counter. */
export const bodyField =
  (field: string) =>
  (req: Request): string | null => {
    const value = (req.body as Record<string, unknown> | undefined)?.[field];
    if (typeof value !== 'string') return null;
    const normalised = value.replaceAll(/\s+/g, '').toLowerCase();
    return normalised.slice(0, MAX_KEY_LENGTH) || null;
  };

export const routeParam =
  (param: string) =>
  (req: Request): string | null =>
    typeof req.params?.[param] === 'string' ? req.params[param] : null;

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();
const SWEEP_THRESHOLD = 10_000;

function sweepExpired(now: number) {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

/** Counts one attempt; returns false when the key is over its limit for the current window. */
export function consumeAttempt(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  if (buckets.size > SWEEP_THRESHOLD) sweepExpired(now);
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  bucket.count += 1;
  return bucket.count <= limit;
}

/** Test helper: forget all counters. */
export function resetRateLimits() {
  buckets.clear();
}

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const rules = this.reflector.get<RateLimitRule[] | undefined>(RATE_LIMIT_RULES, context.getHandler());
    if (!rules?.length) return true;

    const req = context.switchToHttp().getRequest<Request>();
    for (const rule of rules) {
      const value = rule.key(req);
      if (value === null || value === undefined || value === '') continue;
      if (!consumeAttempt(`${rule.name}:${String(value)}`, rule.limit, rule.windowMs)) {
        throw new HttpException(
          'Too many attempts. Please wait a few minutes and try again.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }
    return true;
  }
}
