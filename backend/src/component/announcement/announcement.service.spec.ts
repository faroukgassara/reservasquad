import { ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { PushService } from '../push/push.service';
import { AnnouncementService } from './announcement.service';

const ROW = {
  id: 'a1',
  title: 'Buvette fermée',
  body: 'Réouverture demain',
  url: '/espace',
  audience: 'ALL',
  status: 'SCHEDULED',
  scheduledAt: new Date('2026-12-03T07:00:00Z'),
  sentAt: null,
  cancelledAt: null,
  targetClientIds: [] as string[],
  targetCount: 1,
  clientsReached: 0,
  devicesSent: 0,
  devicesFailed: 0,
  createdById: 'admin',
  createdAt: new Date('2026-12-02T10:00:00Z'),
  createdBy: { firstName: 'Ada', lastName: 'Admin', email: 'a@x.tn' },
};

function setup(options: { claimCount: number; existing?: boolean; reachableFails?: boolean }) {
  const sendToUser = jest.fn(async () => ({ devices: 1, sent: 1, removed: 0, failed: 0 }));
  const prisma = {
    announcement: {
      findMany: jest.fn(async () => [ROW]),
      updateMany: jest.fn(async () => ({ count: options.claimCount })),
      update: jest.fn(async () => ({ ...ROW, status: 'SENT' })),
      findUnique: jest.fn(async () => (options.existing === false ? null : { id: ROW.id })),
      findUniqueOrThrow: jest.fn(async () => ROW),
    },
    creditClient: {
      findMany: jest.fn(async () => {
        if (options.reachableFails) throw new Error('connection lost');
        return [
          { id: 'c1', firstName: 'Sami', lastName: 'B', phone: null, user: { id: 'u1', _count: { pushSubscriptions: 1 } } },
        ];
      }),
    },
  };
  const push = { getPublicKey: () => 'key', sendToUser, assertConfigured: () => undefined } as unknown as PushService;
  const audit = { log: jest.fn(async () => undefined) } as unknown as AuditService;
  return {
    service: new AnnouncementService(prisma as unknown as PrismaService, push, audit),
    sendToUser,
    prisma,
  };
}

describe('AnnouncementService.sendDue', () => {
  it('sends a due announcement it managed to claim', async () => {
    const { service, sendToUser } = setup({ claimCount: 1 });
    await expect(service.sendDue(new Date('2026-12-03T07:00:30Z'))).resolves.toBe(1);
    expect(sendToUser).toHaveBeenCalledTimes(1);
  });

  it('skips one already claimed by another run or cancelled meanwhile (never sent twice)', async () => {
    const { service, sendToUser } = setup({ claimCount: 0 });
    await expect(service.sendDue(new Date('2026-12-03T07:00:30Z'))).resolves.toBe(0);
    expect(sendToUser).not.toHaveBeenCalled();
  });
});

describe('AnnouncementService.sendDue failures', () => {
  it('puts a claimed announcement back to SCHEDULED when it fails before any push, so the next run retries', async () => {
    const { service, sendToUser, prisma } = setup({ claimCount: 1, reachableFails: true });
    await expect(service.sendDue(new Date('2026-12-03T07:00:30Z'))).resolves.toBe(0);
    expect(sendToUser).not.toHaveBeenCalled();
    expect(prisma.announcement.updateMany).toHaveBeenLastCalledWith({
      where: { id: 'a1', status: 'SENDING' },
      data: { status: 'SCHEDULED', sentAt: null },
    });
  });
});

describe('AnnouncementService.cancel', () => {
  it('refuses to cancel one that already started going out', async () => {
    const { service } = setup({ claimCount: 0 });
    await expect(service.cancel('admin', 'a1')).rejects.toThrow(ConflictException);
  });

  it('says not found for an unknown id', async () => {
    const { service } = setup({ claimCount: 0, existing: false });
    await expect(service.cancel('admin', 'zz')).rejects.toThrow(NotFoundException);
  });
});
