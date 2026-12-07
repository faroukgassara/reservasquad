import { describe, expect, it, jest } from '@jest/globals';
import type { PrismaClient } from 'src/generated/prisma/client';
import { seedInvoices } from './invoices.seeder';
import { seedPosHistory } from './posHistory.seeder';
import { seedSubscriptions } from './subscriptions.seeder';

/**
 * A database that already holds records. Any call other than counting rows is a failure:
 * the import must stop before it reads, writes or deletes anything.
 */
function databaseWithData(counts: Record<string, number>) {
  const touched: string[] = [];
  const prisma = new Proxy(
    {},
    {
      get: (_target, model: string) =>
        new Proxy(
          {},
          {
            get: (_t, method: string) =>
              jest.fn(async () => {
                if (method === 'count') return counts[model] ?? 0;
                touched.push(`${model}.${method}`);
                throw new Error(`unexpected ${model}.${method}`);
              }),
          },
        ),
    },
  );
  return { prisma: prisma as unknown as PrismaClient, touched };
}

describe('historical imports never run over existing data', () => {
  it.each([
    ['sales history (orders exist)', seedPosHistory, { posOrder: 12 }],
    ['sales history (only a till session exists)', seedPosHistory, { posSession: 1 }],
    ['subscriptions', seedSubscriptions, { subscription: 3 }],
    ['invoices', seedInvoices, { invoice: 1 }],
  ])('%s: refuses without touching anything', async (_label, seed, counts) => {
    const { prisma, touched } = databaseWithData(counts as Record<string, number>);
    await expect(seed(prisma)).rejects.toThrow('Import refused');
    expect(touched).toEqual([]);
  });
});
