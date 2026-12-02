import { ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { InAppMessageService } from './in-app-message.service';

function setup(options: { creditClientId?: string | null; withdrawCount?: number; exists?: boolean }) {
  const prisma = {
    user: { findFirst: jest.fn(async () => (options.creditClientId === undefined ? null : { creditClientId: options.creditClientId })) },
    inAppMessage: {
      findMany: jest.fn(async (_args: unknown) => [] as unknown[]),
      updateMany: jest.fn(async () => ({ count: options.withdrawCount ?? 0 })),
      findUnique: jest.fn(async () => (options.exists === false ? null : { id: 'm1' })),
    },
  };
  const audit = { log: jest.fn(async () => undefined) } as unknown as AuditService;
  return { service: new InAppMessageService(prisma as unknown as PrismaService, audit), prisma };
}

describe('InAppMessageService.activeFor', () => {
  it('a user without a client record gets nothing (and the messages table is not even read)', async () => {
    const { service, prisma } = setup({ creditClientId: null });
    await expect(service.activeFor('u1')).resolves.toEqual([]);
    expect(prisma.inAppMessage.findMany).not.toHaveBeenCalled();
  });

  it('asks only for live messages for everyone or chosen for this very client', async () => {
    const { service, prisma } = setup({ creditClientId: 'c7' });
    await service.activeFor('u1');
    const args = prisma.inAppMessage.findMany.mock.calls[0][0] as unknown as {
      where: { withdrawnAt: null; OR: unknown[]; startsAt: unknown; endsAt: unknown };
    };
    expect(args.where.withdrawnAt).toBeNull();
    expect(args.where.startsAt).toBeDefined();
    expect(args.where.endsAt).toBeDefined();
    expect(args.where.OR).toEqual([{ audience: 'ALL' }, { audience: 'SELECTED', targetClientIds: { has: 'c7' } }]);
  });
});

describe('InAppMessageService.withdraw', () => {
  it('refuses a message that already ended or was removed', async () => {
    await expect(setup({ withdrawCount: 0 }).service.withdraw('admin', 'm1')).rejects.toThrow(ConflictException);
  });

  it('says not found for an unknown id', async () => {
    await expect(setup({ withdrawCount: 0, exists: false }).service.withdraw('admin', 'zz')).rejects.toThrow(
      NotFoundException,
    );
  });
});
