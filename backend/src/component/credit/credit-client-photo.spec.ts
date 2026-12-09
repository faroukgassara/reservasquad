import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { CreditService } from './credit.service';

describe('admin sets a client photo', () => {
  let prisma: any;
  let service: CreditService;
  const store = jest.fn(async () => 'student-avatars/new.png');
  const client = (user: object | null) => ({ id: 'c1', firstName: 'Test', lastName: 'Client', user });

  beforeEach(() => {
    store.mockClear();
    prisma = {
      creditClient: { findFirst: jest.fn() },
      user: { update: jest.fn() },
    };
    const audit = { log: jest.fn() } as any;
    service = new CreditService(prisma, audit, { get: jest.fn().mockReturnValue({}) } as any);
  });

  it('puts the photo on the student account', async () => {
    prisma.creditClient.findFirst.mockResolvedValue(client({ id: 'u1', role: 'STUDENT', deletedAt: null }));
    await expect(service.setClientPhoto('c1', store, 'admin')).resolves.toEqual({
      imageUrl: 'student-avatars/new.png',
    });
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { imageUrl: 'student-avatars/new.png' },
    });
  });

  it.each([
    ['no account', null],
    ['a deleted account', { id: 'u1', role: 'STUDENT', deletedAt: new Date() }],
    ['a staff account', { id: 'u1', role: 'ADMIN', deletedAt: null }],
  ])('refuses a client with %s and stores no file', async (_label, user) => {
    prisma.creditClient.findFirst.mockResolvedValue(client(user));
    await expect(service.setClientPhoto('c1', store)).rejects.toThrow();
    expect(store).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });
});
