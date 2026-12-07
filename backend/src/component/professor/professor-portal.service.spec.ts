import { describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { ProfessorPortalService, portalAccessWhere } from './professor-portal.service';

describe('portalAccessWhere', () => {
  it('active, invited and no account are three separate groups', () => {
    expect(portalAccessWhere('ACTIVE')).toEqual({ user: { is: { deletedAt: null, status: 'ACTIVE' } } });
    expect(portalAccessWhere('INVITED')).toEqual({ user: { is: { deletedAt: null, status: { not: 'ACTIVE' } } } });
    // A removed account counts as no account.
    expect(portalAccessWhere('NONE')).toEqual({
      OR: [{ user: { is: null } }, { user: { is: { deletedAt: { not: null } } } }],
    });
    expect(portalAccessWhere(undefined)).toEqual({});
  });
});

describe('ProfessorPortalService.accounts', () => {
  it('returns each teacher with their portal status and the bookings they made themselves', async () => {
    const prisma = {
      professor: {
        findMany: jest.fn(async (_args: unknown) => [
          { id: 'p1', firstName: 'Amel', lastName: 'B', email: 'a@x.tn', phone: null, specialty: 'Maths', user: { id: 'u1', status: 'ACTIVE', deletedAt: null } },
          { id: 'p2', firstName: 'Nour', lastName: 'C', email: null, phone: '1', specialty: null, user: null },
        ]),
        count: jest.fn(async () => 2),
      },
      reservation: {
        groupBy: jest.fn(async () => [{ createdById: 'u1', _count: { _all: 4 } }]),
      },
    };
    const service = new ProfessorPortalService(prisma as unknown as PrismaService);

    const result = await service.accounts({ page: 1, perPage: 10 } as never, {});

    expect(result.meta.total).toBe(2);
    expect(result.data.map((row) => [row.id, row.portalAccess, row.portalBookings])).toEqual([
      ['p1', 'ACTIVE', 4],
      ['p2', 'NONE', 0],
    ]);
  });
});

describe('ProfessorPortalService.account', () => {
  const professor = { id: 'p1', firstName: 'Amel', lastName: 'B', email: 'a@x.tn', phone: null, specialty: null };

  function setup(found: unknown) {
    const prisma = {
      professor: { findFirst: jest.fn(async (_args: unknown) => found) },
      reservation: {
        count: jest.fn(async (_args: unknown) => 3),
        findMany: jest.fn(async (_args: unknown) => [
          { id: 'r1', title: null, startAt: new Date('2026-12-10T09:00:00Z'), endAt: new Date('2026-12-10T11:00:00Z'), status: 'CONFIRMED', price: '25.00', isPaid: false, room: { name: 'Salle 1' } },
        ]),
      },
    };
    return { service: new ProfessorPortalService(prisma as unknown as PrismaService), prisma };
  }

  it('lists only the bookings made by this teacher’s own account', async () => {
    const { service, prisma } = setup({ ...professor, user: { id: 'u1', status: 'ACTIVE', deletedAt: null, createdAt: new Date() } });
    const result = await service.account('p1');
    expect(result.portalAccess).toBe('ACTIVE');
    expect(result.recentBookings).toEqual([
      expect.objectContaining({ id: 'r1', roomName: 'Salle 1', price: 25 }),
    ]);
    const args = prisma.reservation.findMany.mock.calls[0][0] as { where: { createdById: string } };
    expect(args.where.createdById).toBe('u1');
  });

  it('a teacher without an account has no portal bookings (and reservations are not read)', async () => {
    const { service, prisma } = setup({ ...professor, user: null });
    const result = await service.account('p1');
    expect(result).toMatchObject({ portalAccess: 'NONE', bookings: { total: 0, upcoming: 0, thisMonth: 0 }, recentBookings: [] });
    expect(prisma.reservation.findMany).not.toHaveBeenCalled();
  });

  it('an unknown teacher is not found', async () => {
    await expect(setup(null).service.account('zz')).rejects.toThrow('Professor not found');
  });
});
