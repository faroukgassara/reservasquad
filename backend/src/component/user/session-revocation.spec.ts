import { describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { AuthService } from '../auth/auth.service';
import { UserService } from './user.service';

const EXISTING = {
  id: 'u1',
  email: 'staff@x.tn',
  firstName: 'Sam',
  lastName: 'Staff',
  role: 'USER',
  status: 'ACTIVE',
  deletedAt: null,
  password: 'hash',
};

async function updateData(dto: Record<string, unknown>) {
  const update = jest.fn(async (_args: { data: Record<string, unknown> }) => EXISTING);
  const prisma = {
    user: {
      findFirst: jest.fn(async () => EXISTING),
      findUnique: jest.fn(async () => EXISTING),
      update,
    },
  };
  const service = new UserService(prisma as unknown as PrismaService, { get: () => ({}) } as never);
  await service.updateUser('u1', dto as never);
  return update.mock.calls[0][0].data;
}

describe('editing a user signs them out when their access changes', () => {
  const revoked = { increment: 1 };

  it('a new password ends their sessions', async () => {
    expect((await updateData({ password: 'a-new-password' })).tokenVersion).toEqual(revoked);
  });

  it('a different role ends their sessions', async () => {
    expect((await updateData({ role: 'ADMIN' })).tokenVersion).toEqual(revoked);
  });

  it('deactivation ends their sessions', async () => {
    expect((await updateData({ status: 'INACTIVE' })).tokenVersion).toEqual(revoked);
  });

  it('keeps them signed in for a name change, even when the form resends the same role', async () => {
    expect((await updateData({ firstName: 'Samir', role: 'USER', status: 'ACTIVE' })).tokenVersion).toBeUndefined();
  });
});

describe('resetting a forgotten password signs every device out', () => {
  it('bumps the token version together with the new password', async () => {
    const update = jest.fn(async (_args: { data: Record<string, unknown> }) => EXISTING);
    const tx = { passwordResetToken: { updateMany: jest.fn(async () => ({ count: 1 })) }, user: { update } };
    const prisma = {
      passwordResetToken: {
        findFirst: jest.fn(async () => ({ id: 't1', userId: 'u1', expiresAt: new Date(Date.now() + 60_000), user: EXISTING })),
      },
      $transaction: jest.fn(async (work: (client: typeof tx) => unknown) => work(tx)),
    };
    const common = {
      verifyResetPasswordToken: () => ({ sub: 'u1', email: EXISTING.email }),
      hashResetPasswordToken: () => 'hash',
    };
    const service = new AuthService(
      prisma as unknown as PrismaService,
      { get: () => ({}) } as never,
      {} as never,
      {} as never,
      common as never,
    );

    await service.resetPasswordWithToken('token', 'a-new-password');

    expect(update.mock.calls[0][0].data.tokenVersion).toEqual({ increment: 1 });
  });
});
