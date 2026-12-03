import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { EAnnouncementStatus, Prisma } from 'src/generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { PaginationData } from 'src/common/pagination/types';
import {
  AnnouncementAudienceDto,
  SendAnnouncementDto,
  TestAnnouncementDto,
} from 'src/dto/announcement/announcement.dto';
import { AuditService } from '../audit/audit.service';
import { PushService } from '../push/push.service';
import { normalizeAnnouncement, parseScheduledFor, pickRecipients, Recipient } from './announcement.rules';

/** Phones notified at the same time while sending. */
const SEND_CONCURRENCY = 10;
const SEARCH_LIMIT = 20;
/** Scheduled announcements handled per job run (the next run picks up the rest). */
const DUE_BATCH = 20;
const SCHEDULED_LIST_MAX = 100;

const TUNIS_TIME = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Africa/Tunis',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/** A client who can receive a push: active account with at least one phone that said yes. */
const REACHABLE_WHERE: Prisma.CreditClientWhereInput = {
  deletedAt: null,
  user: { is: { deletedAt: null, status: 'ACTIVE', pushSubscriptions: { some: {} } } },
};

const REACHABLE_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  phone: true,
  user: { select: { id: true, _count: { select: { pushSubscriptions: true } } } },
} satisfies Prisma.CreditClientSelect;

type ReachableRow = Prisma.CreditClientGetPayload<{ select: typeof REACHABLE_SELECT }>;

const HISTORY_INCLUDE = {
  createdBy: { select: { firstName: true, lastName: true, email: true } },
} satisfies Prisma.AnnouncementInclude;

type HistoryRow = Prisma.AnnouncementGetPayload<{ include: typeof HISTORY_INCLUDE }>;
type DeliverableRow = Pick<HistoryRow, 'id' | 'title' | 'body' | 'url' | 'createdById'>;

@Injectable()
export class AnnouncementService {
  private readonly logger = new Logger(AnnouncementService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly pushService: PushService,
    private readonly auditService: AuditService,
  ) {}

  /** History: announcements that went out (or are going out), newest first. */
  async list(pagination: PaginationData) {
    const where: Prisma.AnnouncementWhereInput = {
      status: { in: [EAnnouncementStatus.SENDING, EAnnouncementStatus.SENT] },
    };
    const [rows, total] = await Promise.all([
      this.prisma.announcement.findMany({
        where,
        include: HISTORY_INCLUDE,
        orderBy: [{ sentAt: 'desc' }, { createdAt: 'desc' }],
        skip: (pagination.page - 1) * pagination.perPage,
        take: pagination.perPage,
      }),
      this.prisma.announcement.count({ where }),
    ]);
    return {
      data: rows.map((row) => this.toView(row)),
      meta: { total, page: pagination.page, perPage: pagination.perPage },
    };
  }

  /** Planned announcements still waiting, soonest first. */
  async listScheduled() {
    const rows = await this.prisma.announcement.findMany({
      where: { status: EAnnouncementStatus.SCHEDULED },
      include: HISTORY_INCLUDE,
      orderBy: { scheduledAt: 'asc' },
      take: SCHEDULED_LIST_MAX,
    });
    return rows.map((row) => this.toView(row));
  }

  /** Reachable totals, plus the reachable clients matching a name or phone search (for the picker). */
  async audience(search?: string) {
    const all = await this.reachable();
    const tokens = (search ?? '').trim().split(/\s+/).filter(Boolean);
    const matches =
      tokens.length === 0
        ? all.slice(0, SEARCH_LIMIT)
        : await this.reachable(
            {
              AND: tokens.map((token) => ({
                OR: [
                  { firstName: { contains: token, mode: 'insensitive' as const } },
                  { lastName: { contains: token, mode: 'insensitive' as const } },
                  { phone: { contains: token } },
                ],
              })),
            },
            SEARCH_LIMIT,
          );
    return {
      totals: { clients: all.length, devices: sumDevices(all) },
      clients: matches.map((row) => ({
        id: row.id,
        name: `${row.firstName} ${row.lastName}`.trim(),
        phone: row.phone,
        devices: row.user?._count.pushSubscriptions ?? 0,
      })),
    };
  }

  /** How many clients and phones the audience would reach right now. */
  async reach(dto: AnnouncementAudienceDto) {
    if (dto.audience === 'SELECTED' && !dto.clientIds?.length) return { clients: 0, devices: 0 };
    const all = await this.reachable();
    const chosen = new Set(pickRecipients(toRecipients(all), dto.audience, dto.clientIds).map((r) => r.clientId));
    const rows = all.filter((row) => chosen.has(row.id));
    return { clients: rows.length, devices: sumDevices(rows) };
  }

  /** Same text to the admin's own phones, to check it before everyone gets it. */
  async test(adminId: string, dto: TestAnnouncementDto) {
    this.pushService.assertConfigured();
    const text = normalizeAnnouncement(dto);
    return this.pushService.sendToUser(adminId, { ...text, tag: 'announcement-test' });
  }

  /** Sends now, or plans it when `scheduledFor` is given. */
  async send(adminId: string, dto: SendAnnouncementDto) {
    if (dto.scheduledFor) return this.schedule(adminId, dto, dto.scheduledFor);

    this.pushService.assertConfigured();
    const text = normalizeAnnouncement(dto);
    const recipients = pickRecipients(toRecipients(await this.reachable()), dto.audience, dto.clientIds);
    if (recipients.length === 0) throw new BadRequestException('None of these clients can receive notifications');

    // Saved first so its id is in the tag (a resend replaces instead of stacking on phones).
    const row = await this.prisma.announcement.create({
      data: {
        ...text,
        audience: dto.audience,
        status: EAnnouncementStatus.SENDING,
        sentAt: new Date(),
        targetCount: recipients.length,
        createdById: adminId,
      },
    });
    return this.deliverTo(row, recipients);
  }

  private async schedule(adminId: string, dto: SendAnnouncementDto, scheduledFor: string) {
    this.pushService.assertConfigured();
    const text = normalizeAnnouncement(dto);
    const scheduledAt = parseScheduledFor(scheduledFor, new Date());
    const clientIds = dto.audience === 'SELECTED' ? [...new Set(dto.clientIds ?? [])] : [];
    if (dto.audience === 'SELECTED' && clientIds.length === 0) {
      throw new BadRequestException('Choose at least one client');
    }
    const { clients } = await this.reach({ audience: dto.audience, clientIds });

    const row = await this.prisma.announcement.create({
      data: {
        ...text,
        audience: dto.audience,
        status: EAnnouncementStatus.SCHEDULED,
        scheduledAt,
        targetClientIds: clientIds,
        // Estimate at planning time; recipients are worked out again when it goes out.
        targetCount: clients,
        createdById: adminId,
      },
      include: HISTORY_INCLUDE,
    });
    await this.auditService.log({
      entityType: 'ANNOUNCEMENT',
      entityId: row.id,
      action: 'CREATE',
      userId: adminId,
      summary: `Notification « ${row.title} » programmée pour le ${TUNIS_TIME.format(scheduledAt)}`,
    });
    return this.toView(row);
  }

  /** Cancels a planned announcement that hasn't started going out. */
  async cancel(adminId: string, id: string) {
    const cancelled = await this.prisma.announcement.updateMany({
      where: { id, status: EAnnouncementStatus.SCHEDULED },
      data: { status: EAnnouncementStatus.CANCELLED, cancelledAt: new Date(), targetClientIds: [] },
    });
    if (cancelled.count === 0) {
      const exists = await this.prisma.announcement.findUnique({ where: { id }, select: { id: true } });
      if (!exists) throw new NotFoundException('Announcement not found');
      throw new ConflictException('This announcement is already being sent or was cancelled');
    }
    const row = await this.prisma.announcement.findUniqueOrThrow({ where: { id }, include: HISTORY_INCLUDE });
    await this.auditService.log({
      entityType: 'ANNOUNCEMENT',
      entityId: id,
      action: 'UPDATE',
      userId: adminId,
      summary: `Notification programmée « ${row.title} » annulée`,
    });
    return this.toView(row);
  }

  /**
   * Job: sends the planned announcements whose time has come. Each one is claimed with a
   * conditional update first, so overlapping runs (or several servers) never send it twice.
   */
  async sendDue(now: Date = new Date()): Promise<number> {
    if (!this.pushService.getPublicKey()) return 0;
    const due = await this.prisma.announcement.findMany({
      where: { status: EAnnouncementStatus.SCHEDULED, scheduledAt: { lte: now } },
      orderBy: { scheduledAt: 'asc' },
      take: DUE_BATCH,
    });

    let sent = 0;
    for (const row of due) {
      const claimed = await this.prisma.announcement.updateMany({
        where: { id: row.id, status: EAnnouncementStatus.SCHEDULED },
        data: { status: EAnnouncementStatus.SENDING, sentAt: new Date() },
      });
      if (claimed.count !== 1) continue; // cancelled or taken by another run meanwhile

      let recipients: Recipient[];
      try {
        const reachable = toRecipients(await this.reachable());
        recipients =
          row.audience === 'SELECTED' && row.targetClientIds.length === 0
            ? []
            : pickRecipients(reachable, row.audience, row.targetClientIds);
      } catch (error: unknown) {
        // Nothing was pushed yet: hand it back so the next run tries again (never stuck in SENDING).
        this.logger.error(`Scheduled announcement ${row.id} postponed: ${errorMessage(error)}`);
        await this.prisma.announcement
          .updateMany({
            where: { id: row.id, status: EAnnouncementStatus.SENDING },
            data: { status: EAnnouncementStatus.SCHEDULED, sentAt: null },
          })
          .catch((releaseError: unknown) =>
            this.logger.error(`Could not release announcement ${row.id}: ${errorMessage(releaseError)}`),
          );
        continue;
      }

      try {
        await this.deliverTo(row, recipients);
        sent += 1;
      } catch (error: unknown) {
        // Pushes already went out (per-phone errors never throw): don't retry, that would send twice.
        this.logger.error(`Scheduled announcement ${row.id} sent but not recorded: ${errorMessage(error)}`);
      }
    }
    return sent;
  }

  /** Pushes to the recipients, then saves the counts on the row (now SENT) and logs it. */
  private async deliverTo(row: DeliverableRow, recipients: Recipient[]) {
    const payload = {
      title: row.title,
      body: row.body,
      url: row.url,
      tag: `announcement-${row.id}`,
      inboxType: 'STUDENT_ANNOUNCEMENT' as const,
    };

    let clientsReached = 0;
    let devicesSent = 0;
    let devicesFailed = 0;
    for (let i = 0; i < recipients.length; i += SEND_CONCURRENCY) {
      const batch = recipients.slice(i, i + SEND_CONCURRENCY);
      const results = await Promise.all(
        batch.map((recipient) =>
          // One user failing as a whole (database hiccup) must not stop the others.
          this.pushService.sendToUser(recipient.userId, payload).catch(() => ({ sent: 0, failed: 1 })),
        ),
      );
      for (const result of results) {
        if (result.sent > 0) clientsReached += 1;
        devicesSent += result.sent;
        devicesFailed += result.failed;
      }
    }

    const saved = await this.prisma.announcement.update({
      where: { id: row.id },
      data: {
        status: EAnnouncementStatus.SENT,
        targetCount: recipients.length,
        clientsReached,
        devicesSent,
        devicesFailed,
        targetClientIds: [],
      },
      include: HISTORY_INCLUDE,
    });
    await this.auditService.log({
      entityType: 'ANNOUNCEMENT',
      entityId: saved.id,
      action: 'CREATE',
      userId: row.createdById,
      summary: `Notification « ${saved.title} » envoyée à ${clientsReached} client(s)`,
    });
    return this.toView(saved);
  }

  private reachable(where?: Prisma.CreditClientWhereInput, take?: number): Promise<ReachableRow[]> {
    return this.prisma.creditClient.findMany({
      where: where ? { AND: [REACHABLE_WHERE, where] } : REACHABLE_WHERE,
      select: REACHABLE_SELECT,
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
      ...(take && { take }),
    });
  }

  private toView(row: HistoryRow) {
    const sender = `${row.createdBy.firstName} ${row.createdBy.lastName}`.trim() || row.createdBy.email;
    return {
      id: row.id,
      title: row.title,
      body: row.body,
      url: row.url,
      audience: row.audience,
      status: row.status,
      scheduledAt: row.scheduledAt,
      sentAt: row.sentAt,
      targetCount: row.targetCount,
      clientsReached: row.clientsReached,
      devicesSent: row.devicesSent,
      devicesFailed: row.devicesFailed,
      createdBy: sender,
      createdAt: row.createdAt,
    };
  }
}

function toRecipients(rows: ReachableRow[]): Recipient[] {
  return rows.flatMap((row) => (row.user ? [{ clientId: row.id, userId: row.user.id }] : []));
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function sumDevices(rows: ReachableRow[]): number {
  return rows.reduce((sum, row) => sum + (row.user?._count.pushSubscriptions ?? 0), 0);
}
