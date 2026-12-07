import { Injectable, NotFoundException } from '@nestjs/common';
import { EReservationStatus, ERole, EStatus, Prisma } from 'src/generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { PaginationData } from 'src/common/pagination/types';
import { tunisMonthRange } from '../student/tunis-time';

export type PortalAccess = 'NONE' | 'INVITED' | 'ACTIVE';

const RECENT_BOOKINGS = 20;

/** Which teachers fall in each portal group. A removed account counts as no account. */
export function portalAccessWhere(access?: PortalAccess): Prisma.ProfessorWhereInput {
  if (access === 'ACTIVE') return { user: { is: { deletedAt: null, status: EStatus.ACTIVE } } };
  if (access === 'INVITED') return { user: { is: { deletedAt: null, status: { not: EStatus.ACTIVE } } } };
  if (access === 'NONE') return { OR: [{ user: { is: null } }, { user: { is: { deletedAt: { not: null } } } }] };
  return {};
}

function accessOf(user: { status: EStatus; deletedAt: Date | null } | null): PortalAccess {
  if (!user || user.deletedAt) return 'NONE';
  return user.status === EStatus.ACTIVE ? 'ACTIVE' : 'INVITED';
}

/** Teacher space (admin): the teachers' portal accounts and what they book from the portal. */
@Injectable()
export class ProfessorPortalService {
  constructor(private readonly prisma: PrismaService) {}

  async summary() {
    const live: Prisma.ProfessorWhereInput = { deletedAt: null };
    const month = tunisMonthRange();
    const count = (access?: PortalAccess) =>
      this.prisma.professor.count({ where: { AND: [live, portalAccessWhere(access)] } });

    const [teachers, active, invited, withoutAccount, bookingsThisMonth] = await Promise.all([
      count(),
      count('ACTIVE'),
      count('INVITED'),
      count('NONE'),
      this.prisma.reservation.count({
        where: {
          deletedAt: null,
          status: EReservationStatus.CONFIRMED,
          createdAt: { gte: month.start, lt: month.end },
          createdBy: { is: { role: ERole.PROFESSOR } },
        },
      }),
    ]);
    return { teachers, active, invited, withoutAccount, bookingsThisMonth };
  }

  /** One teacher's portal account and the bookings they made from it. */
  async account(id: string) {
    const professor = await this.prisma.professor.findFirst({
      where: { id, deletedAt: null },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        specialty: true,
        user: { select: { id: true, status: true, deletedAt: true, createdAt: true } },
      },
    });
    if (!professor) throw new NotFoundException('Professor not found');

    const { user, ...profile } = professor;
    const portalAccess = accessOf(user);
    const account = { ...profile, portalAccess, accountCreatedAt: portalAccess === 'NONE' ? null : user!.createdAt };
    if (portalAccess === 'NONE') {
      return { ...account, bookings: { total: 0, upcoming: 0, thisMonth: 0 }, recentBookings: [] };
    }

    const own: Prisma.ReservationWhereInput = { createdById: user!.id, deletedAt: null };
    const confirmed: Prisma.ReservationWhereInput = { ...own, status: EReservationStatus.CONFIRMED };
    const month = tunisMonthRange();
    const [total, upcoming, thisMonth, recent] = await Promise.all([
      this.prisma.reservation.count({ where: confirmed }),
      this.prisma.reservation.count({ where: { ...confirmed, startAt: { gte: new Date() } } }),
      this.prisma.reservation.count({ where: { ...confirmed, createdAt: { gte: month.start, lt: month.end } } }),
      this.prisma.reservation.findMany({
        where: own,
        select: {
          id: true,
          title: true,
          startAt: true,
          endAt: true,
          status: true,
          price: true,
          isPaid: true,
          room: { select: { name: true } },
        },
        orderBy: { startAt: 'desc' },
        take: RECENT_BOOKINGS,
      }),
    ]);

    return {
      ...account,
      bookings: { total, upcoming, thisMonth },
      recentBookings: recent.map(({ room, price, ...booking }) => ({
        ...booking,
        roomName: room.name,
        price: Number(price),
      })),
    };
  }

  async accounts(pagination: PaginationData, filters: { access?: PortalAccess; search?: string }) {
    const tokens = (filters.search ?? '').trim().split(/\s+/).filter(Boolean);
    const where: Prisma.ProfessorWhereInput = {
      AND: [
        { deletedAt: null },
        portalAccessWhere(filters.access),
        ...tokens.map((token) => ({
          OR: [
            { firstName: { contains: token, mode: 'insensitive' as const } },
            { lastName: { contains: token, mode: 'insensitive' as const } },
            { email: { contains: token, mode: 'insensitive' as const } },
            { specialty: { contains: token, mode: 'insensitive' as const } },
            { phone: { contains: token } },
          ],
        })),
      ],
    };

    const [rows, total] = await Promise.all([
      this.prisma.professor.findMany({
        where,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true,
          specialty: true,
          user: { select: { id: true, status: true, deletedAt: true } },
        },
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
        skip: (pagination.page - 1) * pagination.perPage,
        take: pagination.perPage,
      }),
      this.prisma.professor.count({ where }),
    ]);

    // Bookings each teacher made themselves (reservations created by their portal account).
    const userIds = rows.flatMap((row) => (row.user ? [row.user.id] : []));
    const booked = userIds.length
      ? await this.prisma.reservation.groupBy({
          by: ['createdById'],
          where: { createdById: { in: userIds }, deletedAt: null, status: EReservationStatus.CONFIRMED },
          _count: { _all: true },
        })
      : [];
    const byUser = new Map(booked.map((group) => [group.createdById, group._count._all]));

    return {
      data: rows.map(({ user, ...professor }) => ({
        ...professor,
        portalAccess: accessOf(user),
        portalBookings: (user && byUser.get(user.id)) || 0,
      })),
      meta: { total, page: pagination.page, perPage: pagination.perPage },
    };
  }
}
