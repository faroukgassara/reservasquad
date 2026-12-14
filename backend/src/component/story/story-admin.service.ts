import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { EStoryAction, EStoryReportReason, Prisma } from 'src/generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { storyPush } from '../push/push.messages';
import { PushService } from '../push/push.service';
import { StoryFiles } from './story-files';
import { ARCHIVE_KEEP_MS, cleanCaption, cleanJpeg, STORY_KEEP_MS, STORY_LIFE_MS } from './story.rules';

export type StoryShow = 'live' | 'reported' | 'ended';

@Injectable()
export class StoryAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: StoryFiles,
    private readonly push: PushService,
    private readonly audit: AuditService,
  ) {}

  private where(show: StoryShow, now = new Date()): Prisma.StoryWhereInput {
    const reported = { reports: { some: { handledAt: null } } } satisfies Prisma.StoryWhereInput;
    if (show === 'reported') return reported;
    const live = { expiresAt: { gt: now }, removedAt: null } satisfies Prisma.StoryWhereInput;
    return show === 'live' ? live : { AND: [{ NOT: live }, this.forStaff(now)] };
  }

  /** A week after the end, an archived story belongs to its author alone (unless a report is still open). */
  private forStaff(now = new Date()): Prisma.StoryWhereInput {
    return {
      OR: [{ expiresAt: { gt: new Date(now.getTime() - STORY_KEEP_MS) } }, { reports: { some: { handledAt: null } } }],
    };
  }

  async summary() {
    const [settings, live, reported] = await Promise.all([
      this.prisma.storySettings.findUnique({ where: { id: 'default' } }),
      this.prisma.story.count({ where: this.where('live') }),
      this.prisma.story.count({ where: this.where('reported') }),
    ]);
    return { studentsCanPost: settings?.studentsCanPost ?? true, live, reported };
  }

  /** Reported ones first, then the latest. */
  async list(query: { show: StoryShow; page: number; perPage: number }) {
    const where = this.where(query.show);
    const open = { reports: { some: { handledAt: null } } } satisfies Prisma.StoryWhereInput;
    const [reported, total] = await Promise.all([
      this.prisma.story.count({ where: { AND: [where, open] } }),
      this.prisma.story.count({ where }),
    ]);
    const skip = (query.page - 1) * query.perPage;
    const page = (extra: Prisma.StoryWhereInput, from: number, take: number) =>
      take > 0
        ? this.prisma.story.findMany({
            where: { AND: [where, extra] },
            orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
            skip: from,
            take,
            include: {
              author: { select: { firstName: true, lastName: true, storyMember: true, user: { select: { id: true } } } },
              reports: { where: { handledAt: null }, select: { reason: true } },
              views: { where: { reaction: { not: null } }, select: { reaction: true } },
              _count: { select: { views: true } },
            },
          })
        : Promise.resolve([]);
    const first = await page(open, skip, Math.min(query.perPage, Math.max(0, reported - skip)));
    const rest = await page({ NOT: open }, Math.max(0, skip - reported), query.perPage - first.length);

    return {
      data: [...first, ...rest].map((row) => ({
        id: row.id,
        author: row.author ? `${row.author.firstName} ${row.author.lastName}`.trim() : null,
        authorClientId: row.authorClientId,
        authorUserId: row.author?.user?.id ?? null,
        authorBlocked: Boolean(row.author?.storyMember?.blockedAt),
        caption: row.caption,
        action: row.action,
        createdAt: row.createdAt,
        expiresAt: row.expiresAt,
        hidden: row.hiddenAt !== null,
        removed: row.removedAt === null ? null : row.removedById ? ('staff' as const) : ('author' as const),
        views: row._count.views,
        reactions: row.views.length,
        openReports: this.countReasons(row.reports),
      })),
      meta: { total, page: query.page, perPage: query.perPage },
    };
  }

  private countReasons(reports: { reason: EStoryReportReason }[]) {
    const counts = new Map<EStoryReportReason, number>();
    for (const { reason } of reports) counts.set(reason, (counts.get(reason) ?? 0) + 1);
    return [...counts].map(([reason, count]) => ({ reason, count }));
  }

  /** A story of the centre. */
  async post(actorId: string, file: Buffer, dto: { caption?: string; action?: EStoryAction; notify?: boolean }) {
    const photo = cleanJpeg(file);
    const caption = cleanCaption(dto.caption);
    const fileName = await this.files.save(photo);
    let story: { id: string };
    try {
      story = await this.prisma.story.create({
        data: { createdById: actorId, fileName, caption, action: dto.action ?? null, expiresAt: new Date(Date.now() + STORY_LIFE_MS) },
        select: { id: true },
      });
    } catch (error: unknown) {
      await this.files.remove(fileName);
      throw error;
    }
    if (dto.notify) void this.push.notifyAllStudents(storyPush(story.id, caption));
    await this.log(story.id, 'CREATE', 'Story du centre publiée', actorId);
    return story;
  }

  async remove(id: string, actorId?: string): Promise<void> {
    const removed = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.story.updateMany({
        where: { id, removedAt: null },
        data: { removedAt: new Date(), removedById: actorId ?? null },
      });
      await tx.storyReport.updateMany({ where: { storyId: id, handledAt: null }, data: { handledAt: new Date() } });
      return count;
    });
    if (removed === 0) {
      const exists = await this.prisma.story.findUnique({ where: { id }, select: { id: true } });
      if (!exists) throw new NotFoundException('Story not found');
      return; // Already gone: its reports are now closed, which is what was asked.
    }
    await this.log(id, 'DELETE', 'Story retirée', actorId);
  }

  /** Nothing wrong with it: shown again, and its reports are closed. */
  async restore(id: string, actorId?: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Story" WHERE "id" = ${id} FOR UPDATE`;
      const story = await tx.story.findUnique({ where: { id }, select: { removedAt: true } });
      if (!story) throw new NotFoundException('Story not found');
      if (story.removedAt) throw new BadRequestException('This story was removed');
      await tx.story.update({ where: { id }, data: { hiddenAt: null } });
      await tx.storyReport.updateMany({ where: { storyId: id, handledAt: null }, data: { handledAt: new Date() } });
    });
    await this.log(id, 'UPDATE', 'Signalement de story classé : la story reste visible', actorId);
  }

  async setBlocked(clientId: string, blocked: boolean, actorId?: string): Promise<void> {
    const client = await this.prisma.creditClient.findUnique({ where: { id: clientId }, select: { firstName: true, lastName: true } });
    if (!client) throw new NotFoundException('Student not found');
    const data = { blockedAt: blocked ? new Date() : null };
    await this.prisma.storyMember.upsert({ where: { clientId }, create: { clientId, ...data }, update: data });
    const name = `${client.firstName} ${client.lastName}`.trim();
    await this.log(clientId, 'UPDATE', blocked ? `${name} ne peut plus publier de stories` : `${name} peut de nouveau publier des stories`, actorId);
  }

  async updateSettings(dto: { studentsCanPost: boolean }, actorId?: string) {
    const data = { studentsCanPost: dto.studentsCanPost, updatedById: actorId ?? null };
    await this.prisma.storySettings.upsert({ where: { id: 'default' }, create: { id: 'default', ...data }, update: data });
    await this.log('default', 'UPDATE', dto.studentsCanPost ? 'Stories des étudiants ouvertes' : 'Stories des étudiants fermées', actorId);
    return this.summary();
  }

  async photo(id: string): Promise<Buffer> {
    const story = await this.prisma.story.findFirst({ where: { id, ...this.forStaff() }, select: { fileName: true } });
    if (!story) throw new NotFoundException('Story not found');
    return this.files.read(story.fileName);
  }

  /** Job: what nobody can see any more goes for good, photo first. */
  async purge(now = new Date()): Promise<number> {
    const old = await this.prisma.story.findMany({
      where: {
        OR: [
          { expiresAt: { lt: new Date(now.getTime() - ARCHIVE_KEEP_MS) } },
          {
            expiresAt: { lt: new Date(now.getTime() - STORY_KEEP_MS) },
            OR: [{ removedAt: { not: null } }, { authorClientId: null }],
          },
        ],
      },
      select: { id: true, fileName: true },
    });
    for (const story of old) await this.files.remove(story.fileName);
    await this.prisma.story.deleteMany({ where: { id: { in: old.map((story) => story.id) } } });
    const used = await this.prisma.story.findMany({ select: { fileName: true } });
    await this.files.removeOthers(new Set(used.map((story) => story.fileName)), now.getTime());
    return old.length;
  }

  private log(entityId: string, action: 'CREATE' | 'UPDATE' | 'DELETE', summary: string, userId?: string) {
    return this.audit.log({ entityType: 'STORY', entityId, action, summary, userId });
  }
}
