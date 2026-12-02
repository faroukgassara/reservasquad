import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { PaginationData } from 'src/common/pagination/types';
import { CreateInAppMessageDto } from 'src/dto/in-app-message/in-app-message.dto';
import { AuditService } from '../audit/audit.service';
import { cleanMessageBody, IN_APP_TITLE_MAX, messageState, resolveMessageWindow } from './in-app-message.rules';

export type MessageTab = 'LIVE' | 'SCHEDULED' | 'ENDED';

const SEARCH_LIMIT = 20;
const ACTIVE_LIMIT = 10;

const TUNIS_TIME = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Africa/Tunis',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/** Clients who can see messages: an active student-space account. */
const STUDENT_CLIENT_WHERE: Prisma.CreditClientWhereInput = {
  deletedAt: null,
  user: { is: { deletedAt: null, status: 'ACTIVE', role: 'STUDENT' } },
};

const ADMIN_INCLUDE = {
  createdBy: { select: { firstName: true, lastName: true, email: true } },
} satisfies Prisma.InAppMessageInclude;

type AdminRow = Prisma.InAppMessageGetPayload<{ include: typeof ADMIN_INCLUDE }>;

function tabWhere(tab: MessageTab, now: Date): Prisma.InAppMessageWhereInput {
  if (tab === 'LIVE') return { withdrawnAt: null, startsAt: { lte: now }, endsAt: { gt: now } };
  if (tab === 'SCHEDULED') return { withdrawnAt: null, startsAt: { gt: now } };
  return { OR: [{ withdrawnAt: { not: null } }, { endsAt: { lte: now } }] };
}

function tabOrder(tab: MessageTab): Prisma.InAppMessageOrderByWithRelationInput[] {
  if (tab === 'SCHEDULED') return [{ startsAt: 'asc' }];
  if (tab === 'LIVE') return [{ startsAt: 'desc' }];
  return [{ endsAt: 'desc' }];
}

@Injectable()
export class InAppMessageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async list(tab: MessageTab, pagination: PaginationData) {
    const now = new Date();
    const where = tabWhere(tab, now);
    const [rows, total, live, scheduled, ended] = await Promise.all([
      this.prisma.inAppMessage.findMany({
        where,
        include: ADMIN_INCLUDE,
        orderBy: tabOrder(tab),
        skip: (pagination.page - 1) * pagination.perPage,
        take: pagination.perPage,
      }),
      this.prisma.inAppMessage.count({ where }),
      this.prisma.inAppMessage.count({ where: tabWhere('LIVE', now) }),
      this.prisma.inAppMessage.count({ where: tabWhere('SCHEDULED', now) }),
      this.prisma.inAppMessage.count({ where: tabWhere('ENDED', now) }),
    ]);
    return {
      data: rows.map((row) => this.toAdminView(row, now)),
      meta: {
        total,
        page: pagination.page,
        perPage: pagination.perPage,
        counts: { LIVE: live, SCHEDULED: scheduled, ENDED: ended },
      },
    };
  }

  /** Students who can be chosen, matching a name or phone search, plus the total. */
  async audience(search?: string) {
    const tokens = (search ?? '').trim().split(/\s+/).filter(Boolean);
    const where: Prisma.CreditClientWhereInput = tokens.length
      ? {
          AND: [
            STUDENT_CLIENT_WHERE,
            ...tokens.map((token) => ({
              OR: [
                { firstName: { contains: token, mode: 'insensitive' as const } },
                { lastName: { contains: token, mode: 'insensitive' as const } },
                { phone: { contains: token } },
              ],
            })),
          ],
        }
      : STUDENT_CLIENT_WHERE;
    const [total, rows] = await Promise.all([
      this.prisma.creditClient.count({ where: STUDENT_CLIENT_WHERE }),
      this.prisma.creditClient.findMany({
        where,
        select: { id: true, firstName: true, lastName: true, phone: true },
        orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
        take: SEARCH_LIMIT,
      }),
    ]);
    return {
      totals: { clients: total },
      clients: rows.map((row) => ({ id: row.id, name: `${row.firstName} ${row.lastName}`.trim(), phone: row.phone })),
    };
  }

  async create(adminId: string, dto: CreateInAppMessageDto) {
    const now = new Date();
    const title = dto.title.replace(/\s+/g, ' ').trim();
    if (!title) throw new BadRequestException('Title is required');
    if (title.length > IN_APP_TITLE_MAX) {
      throw new BadRequestException(`Title is limited to ${IN_APP_TITLE_MAX} characters`);
    }
    const body = cleanMessageBody(dto.body);
    const { startsAt, endsAt } = resolveMessageWindow({ startsFor: dto.startsFor, endsFor: dto.endsFor }, now);

    let targetClientIds: string[] = [];
    if (dto.audience === 'SELECTED') {
      const chosen = [...new Set(dto.clientIds ?? [])];
      if (chosen.length === 0) throw new BadRequestException('Choose at least one client');
      // Keep only real student accounts: an id that isn't one would never see the message anyway.
      const valid = await this.prisma.creditClient.findMany({
        where: { AND: [STUDENT_CLIENT_WHERE, { id: { in: chosen } }] },
        select: { id: true },
      });
      targetClientIds = valid.map((row) => row.id);
      if (targetClientIds.length === 0) throw new BadRequestException('None of these clients has a student account');
    }

    const row = await this.prisma.inAppMessage.create({
      data: { title, body, audience: dto.audience, targetClientIds, startsAt, endsAt, createdById: adminId },
      include: ADMIN_INCLUDE,
    });
    const when = dto.startsFor ? `programmée du ${TUNIS_TIME.format(startsAt)}` : 'publiée';
    await this.auditService.log({
      entityType: 'IN_APP_MESSAGE',
      entityId: row.id,
      action: 'CREATE',
      userId: adminId,
      summary: `Annonce « ${title} » ${when} jusqu’au ${TUNIS_TIME.format(endsAt)}`,
    });
    return this.toAdminView(row, now);
  }

  /** Stops a scheduled or live message at once. */
  async withdraw(adminId: string, id: string) {
    const now = new Date();
    const updated = await this.prisma.inAppMessage.updateMany({
      where: { id, withdrawnAt: null, endsAt: { gt: now } },
      data: { withdrawnAt: now },
    });
    if (updated.count === 0) {
      const exists = await this.prisma.inAppMessage.findUnique({ where: { id }, select: { id: true } });
      if (!exists) throw new NotFoundException('Message not found');
      throw new ConflictException('This message has already ended');
    }
    const row = await this.prisma.inAppMessage.findUniqueOrThrow({ where: { id }, include: ADMIN_INCLUDE });
    await this.auditService.log({
      entityType: 'IN_APP_MESSAGE',
      entityId: id,
      action: 'UPDATE',
      userId: adminId,
      summary: `Annonce « ${row.title} » retirée`,
    });
    return this.toAdminView(row, now);
  }

  /** Live messages addressed to this student, newest first. */
  async activeFor(userId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { creditClientId: true },
    });
    const clientId = user?.creditClientId;
    if (!clientId) return [];
    const now = new Date();
    const rows = await this.prisma.inAppMessage.findMany({
      where: {
        ...tabWhere('LIVE', now),
        OR: [{ audience: 'ALL' }, { audience: 'SELECTED', targetClientIds: { has: clientId } }],
      },
      select: { id: true, title: true, body: true, startsAt: true },
      orderBy: { startsAt: 'desc' },
      take: ACTIVE_LIMIT,
    });
    return rows;
  }

  private toAdminView(row: AdminRow, now: Date) {
    const sender = `${row.createdBy.firstName} ${row.createdBy.lastName}`.trim() || row.createdBy.email;
    return {
      id: row.id,
      title: row.title,
      body: row.body,
      audience: row.audience,
      targetCount: row.targetClientIds.length,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      withdrawnAt: row.withdrawnAt,
      state: messageState(row, now),
      createdBy: sender,
      createdAt: row.createdAt,
    };
  }
}
