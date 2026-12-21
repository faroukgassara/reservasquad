import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EFeedbackCategory, EFeedbackStatus, ENotificationType, Prisma } from 'src/generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { PaginationData } from 'src/common/pagination/types';
import { CreateFeedbackDto, FetchFeedbacksDto, UpdateFeedbackDto } from 'src/dto/feedback/feedback.dto';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notification/notification.service';
import { feedbackUpdatePush } from '../push/push.messages';
import { PushService } from '../push/push.service';
import {
  cleanText,
  FEEDBACK_CATEGORY_LABELS_FR,
  FEEDBACK_DUPLICATE_WINDOW_MS,
  FEEDBACK_HOURLY_LIMIT,
  FEEDBACK_LOCATION_LABELS_FR,
  FEEDBACK_MINE_LIMIT,
  nextResolvedAt,
  senderForAdmin,
  senderInNotice,
} from './feedback.rules';

const MINE_SELECT = {
  id: true,
  category: true,
  message: true,
  anonymous: true,
  status: true,
  staffReply: true,
  resolvedAt: true,
  createdAt: true,
  updatedAt: true,
  location: true,
} satisfies Prisma.FeedbackSelect;

const ADMIN_INCLUDE = {
  createdBy: { select: { id: true, firstName: true, lastName: true, email: true } },
  handledBy: { select: { firstName: true, lastName: true } },
} satisfies Prisma.FeedbackInclude;

type AdminFeedbackRow = Prisma.FeedbackGetPayload<{ include: typeof ADMIN_INCLUDE }>;

@Injectable()
export class FeedbackService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationService: NotificationService,
    private readonly auditService: AuditService,
    private readonly pushService: PushService,
  ) {}

  /** The student's own recent reports. */
  async listMine(userId: string) {
    const items = await this.prisma.feedback.findMany({
      where: { createdById: userId },
      orderBy: { createdAt: 'desc' },
      take: FEEDBACK_MINE_LIMIT,
      select: MINE_SELECT,
    });
    return { items };
  }

  async create(userId: string, dto: CreateFeedbackDto) {
    const message = cleanText(dto.message);
    if (dto.category === EFeedbackCategory.OTHER && !message) {
      throw new BadRequestException('Describe the problem');
    }

    const location = dto.location ?? null;
    const now = Date.now();
    const [recentCount, duplicate] = await Promise.all([
      this.prisma.feedback.count({
        where: { createdById: userId, createdAt: { gte: new Date(now - 60 * 60 * 1000) } },
      }),
      this.prisma.feedback.findFirst({
        where: {
          createdById: userId,
          category: dto.category,
          location,
          status: { not: EFeedbackStatus.RESOLVED },
          createdAt: { gte: new Date(now - FEEDBACK_DUPLICATE_WINDOW_MS) },
        },
        select: { id: true },
      }),
    ]);
    if (duplicate) throw new ConflictException('You already reported this problem');
    if (recentCount >= FEEDBACK_HOURLY_LIMIT) {
      throw new HttpException('Too many reports, try again later', HttpStatus.TOO_MANY_REQUESTS);
    }

    // "Confidential" in the app: the admin still sees the sender, the notifications don't.
    const anonymous = dto.anonymous === true;
    const feedback = await this.prisma.feedback.create({
      data: {
        category: dto.category,
        message,
        location,
        anonymous,
        createdById: userId,
      },
      select: MINE_SELECT,
    });

    const sender = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { firstName: true, lastName: true },
    });
    const clientName = senderInNotice({
      confidential: anonymous,
      name: sender ? `${sender.firstName} ${sender.lastName}`.trim() : null,
    });
    const label = FEEDBACK_CATEGORY_LABELS_FR[dto.category];
    const place = location ? FEEDBACK_LOCATION_LABELS_FR[location] : null;

    await this.notificationService.notifyAdmins({
      type: ENotificationType.STUDENT_FEEDBACK_SUBMITTED,
      title: `Réclamation — ${label}${place ? ` · ${place}` : ''}`,
      body: [clientName ?? (anonymous ? 'Confidentielle' : 'Étudiant'), message].filter(Boolean).join(' · ').slice(0, 300),
      data: {
        feedbackId: feedback.id,
        category: dto.category,
        location,
        clientName,
        anonymous,
        message: message ? message.slice(0, 200) : null,
      },
    });

    return feedback;
  }

  async listForAdmin(query: FetchFeedbacksDto, pagination: PaginationData) {
    const where: Prisma.FeedbackWhereInput = {
      ...(query.status && { status: query.status }),
      ...(query.category && { category: query.category }),
    };
    const [rows, total, byStatus] = await Promise.all([
      this.prisma.feedback.findMany({
        where,
        include: ADMIN_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: (pagination.page - 1) * pagination.perPage,
        take: pagination.perPage,
      }),
      this.prisma.feedback.count({ where }),
      this.prisma.feedback.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);

    const counts: Record<EFeedbackStatus, number> = { NEW: 0, IN_PROGRESS: 0, RESOLVED: 0 };
    for (const group of byStatus) counts[group.status] = group._count._all;

    return {
      data: rows.map((row) => this.toAdminView(row)),
      meta: { total, page: pagination.page, perPage: pagination.perPage, counts },
    };
  }

  async updateByAdmin(id: string, adminId: string, dto: UpdateFeedbackDto) {
    const current = await this.prisma.feedback.findUnique({
      where: { id },
      select: { id: true, status: true, resolvedAt: true, staffReply: true, category: true },
    });
    if (!current) throw new NotFoundException('Report not found');

    const status = dto.status ?? current.status;
    const staffReply = dto.staffReply !== undefined ? cleanText(dto.staffReply) : current.staffReply;

    const updated = await this.prisma.feedback.update({
      where: { id },
      data: {
        status,
        staffReply,
        resolvedAt: nextResolvedAt(current, status, new Date()),
        handledById: adminId,
      },
      include: ADMIN_INCLUDE,
    });

    const changes: string[] = [];
    if (status !== current.status) changes.push(`${current.status} → ${status}`);
    if (staffReply !== current.staffReply) changes.push(staffReply ? 'réponse modifiée' : 'réponse retirée');
    if (changes.length > 0) {
      await this.auditService.log({
        entityType: 'FEEDBACK',
        entityId: id,
        action: 'UPDATE',
        userId: adminId,
        summary: `Réclamation ${FEEDBACK_CATEGORY_LABELS_FR[current.category]} : ${changes.join(', ')}`,
      });
    }

    // Tell the student who sent it.
    const push = feedbackUpdatePush(updated, {
      status: status !== current.status,
      reply: staffReply !== current.staffReply,
    });
    if (push) this.pushService.notifyUser(updated.createdById, push);

    return this.toAdminView(updated);
  }

  private toAdminView(row: AdminFeedbackRow) {
    return {
      id: row.id,
      category: row.category,
      message: row.message,
      location: row.location,
      anonymous: row.anonymous,
      sender: senderForAdmin(row),
      status: row.status,
      staffReply: row.staffReply,
      handledBy: row.handledBy ? `${row.handledBy.firstName} ${row.handledBy.lastName}`.trim() : null,
      resolvedAt: row.resolvedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
