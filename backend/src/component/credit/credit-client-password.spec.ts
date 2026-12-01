import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { CreditService } from './credit.service';

describe('CreditService.setClientPassword (admin)', () => {
  let prisma: any;
  let audit: any;
  let service: CreditService;

  const client = (overrides: Record<string, unknown> = {}) => ({
    id: 'client-1',
    firstName: 'Ahlem',
    lastName: 'Lahyeni',
    email: 'Ahlem@Example.tn',
    phone: '20 123 456',
    user: null,
    ...overrides,
  });

  beforeEach(() => {
    prisma = {
      creditClient: { findFirst: jest.fn() },
      user: {
        findUnique: jest.fn<any>().mockResolvedValue(null),
        update: jest.fn(),
        create: jest.fn(),
      },
    };
    audit = { log: jest.fn() };
    service = new CreditService(prisma, audit, { get: jest.fn().mockReturnValue({}) } as any);
  });

  it('replaces the password of an existing student account and signs it out everywhere', async () => {
    prisma.creditClient.findFirst.mockResolvedValue(
      client({ user: { id: 'u1', role: 'STUDENT', email: 'ahlem@example.tn', deletedAt: null } }),
    );

    const result = await service.setClientPassword('client-1', 'NewPass1!', 'admin-1');

    const update = prisma.user.update.mock.calls[0][0];
    expect(update.where).toEqual({ id: 'u1' });
    expect(update.data.tokenVersion).toEqual({ increment: 1 });
    expect(await bcrypt.compare('NewPass1!', update.data.password)).toBe(true);
    expect(result).toEqual({ created: false, email: 'ahlem@example.tn' });
    // Logged, without the password.
    expect(JSON.stringify(audit.log.mock.calls)).not.toContain('NewPass1!');
  });

  it('refuses to change the password of a staff account', async () => {
    prisma.creditClient.findFirst.mockResolvedValue(
      client({ user: { id: 'u-staff', role: 'ADMIN', email: 'boss@x.tn', deletedAt: null } }),
    );

    await expect(service.setClientPassword('client-1', 'NewPass1!', 'admin-1')).rejects.toThrow(
      BadRequestException,
    );
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('creates an active student account when the client has none', async () => {
    prisma.creditClient.findFirst.mockResolvedValue(client());

    const result = await service.setClientPassword('client-1', 'NewPass1!', 'admin-1');

    expect(prisma.user.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        email: 'ahlem@example.tn',
        phone: '20123456',
        role: 'STUDENT',
        status: 'ACTIVE',
        creditClientId: 'client-1',
      }),
    });
    expect(result).toEqual({ created: true, email: 'ahlem@example.tn' });
  });

  it('asks for an email first when the client has none', async () => {
    prisma.creditClient.findFirst.mockResolvedValue(client({ email: null }));

    await expect(service.setClientPassword('client-1', 'NewPass1!', 'admin-1')).rejects.toThrow(
      'Add an email address',
    );
    expect(prisma.user.create).not.toHaveBeenCalled();
  });
});
