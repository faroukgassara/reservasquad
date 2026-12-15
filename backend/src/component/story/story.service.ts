import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { EStoryAction, EStoryReaction, EStoryReportReason, Prisma } from 'src/generated/prisma/client';
import { consumeAttempt } from 'src/common/guards/rate-limit.guard';
import { PrismaService } from 'src/prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';
import { storyReactionPush } from '../push/push.messages';
import { PushService } from '../push/push.service';
import { lockClientRow } from '../student/student-points.service';
import { StoryFiles } from './story-files';
import { studentClientId } from './story-student';
import { cleanCaption, cleanJpeg, hidesStory, publicName, STORIES_PER_DAY, STORY_LIFE_MS } from './story.rules';

const DAY_MS = 24 * 3_600_000;
/** Nobody meets more than this many bad stories in a day: past it, reports are a way to hide everyone. */
const REPORTS_PER_DAY = 10;
const ARCHIVE_PAGE = 24;
const CLOSED = 'Student stories are closed for now';

export interface StoryView {
  id: string;
  caption: string | null;
  action: EStoryAction | null;
  createdAt: Date;
  expiresAt: Date;
  seen: boolean;
  reaction: EStoryReaction | null;
  /** My own stories only. */
  views?: number;
  hidden?: boolean;
}

export interface StoryGroup {
  kind: 'centre' | 'me' | 'student';
  /** Stable name of the bubble: never the client's file number for others. */
  key: string;
  name: string | null;
  imageUrl: string | null;
  seen: boolean;
  stories: StoryView[];
}

@Injectable()
export class StoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: StoryFiles,
    private readonly notifications: NotificationService,
    private readonly push: PushService,
  ) {}

  /** The bubbles: mine, the centre, then students: new ones first, the latest first. */
  async feed(userId: string) {
    const [me, open] = await Promise.all([this.clientOf(userId), this.studentsCanPost()]);
    const now = new Date();
    const [member, mutedCount, posted, rows] = await Promise.all([
      this.prisma.storyMember.findUnique({ where: { clientId: me } }),
      this.prisma.storyMute.count({ where: { clientId: me } }),
      this.postedToday(me, this.prisma),
      this.prisma.story.findMany({
        where: { OR: [this.visibleTo(me, open, now), { ...this.mine(me), expiresAt: { gt: now } }] },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          authorClientId: true,
          caption: true,
          action: true,
          createdAt: true,
          expiresAt: true,
          hiddenAt: true,
          author: { select: { firstName: true, lastName: true, user: { select: { imageUrl: true } } } },
          views: { where: { clientId: me }, select: { reaction: true } },
          _count: { select: { views: true } },
        },
      }),
    ]);

    const groups = new Map<string, StoryGroup>();
    for (const row of rows) {
      const kind = row.authorClientId === null ? 'centre' : row.authorClientId === me ? 'me' : 'student';
      const key = row.authorClientId ?? 'centre';
      let group = groups.get(key);
      if (!group) {
        group = {
          kind,
          // Others only get the first story's id: it names the bubble without giving the client's id.
          key: kind === 'student' ? row.id : kind,
          name: row.author ? publicName(row.author) : null,
          imageUrl: row.author?.user?.imageUrl || null,
          seen: true,
          stories: [],
        };
        groups.set(key, group);
      }
      const seen = kind === 'me' || row.views.length > 0;
      group.seen &&= seen;
      group.stories.push({
        id: row.id,
        caption: row.caption,
        action: row.action,
        createdAt: row.createdAt,
        expiresAt: row.expiresAt,
        seen,
        reaction: row.views[0]?.reaction ?? null,
        ...(kind === 'me' && { views: row._count.views, hidden: row.hiddenAt !== null }),
      });
    }

    const rank = { me: 0, centre: 1, student: 2 };
    const latest = (group: StoryGroup) => group.stories[group.stories.length - 1].createdAt.getTime();
    return {
      canPost: open && !member?.blockedAt,
      blocked: Boolean(member?.blockedAt),
      postsLeft: Math.max(0, STORIES_PER_DAY - posted),
      mutedCount,
      groups: [...groups.values()].sort(
        (a, b) => rank[a.kind] - rank[b.kind] || Number(a.seen) - Number(b.seen) || latest(b) - latest(a),
      ),
    };
  }

  /** All my stories, the latest first: the live ones, then those that ended. Nobody else sees this. */
  async archive(userId: string, page: number) {
    const me = await this.clientOf(userId);
    const where = this.mine(me);
    const now = new Date();
    const [rows, total] = await Promise.all([
      this.prisma.story.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * ARCHIVE_PAGE,
        take: ARCHIVE_PAGE,
        select: {
          id: true,
          caption: true,
          createdAt: true,
          expiresAt: true,
          hiddenAt: true,
          views: { where: { reaction: { not: null } }, select: { clientId: true } },
          _count: { select: { views: true } },
        },
      }),
      this.prisma.story.count({ where }),
    ]);
    return {
      data: rows.map((row) => ({
        id: row.id,
        caption: row.caption,
        createdAt: row.createdAt,
        live: row.expiresAt > now,
        hidden: row.hiddenAt !== null,
        views: row._count.views,
        reactions: row.views.length,
      })),
      meta: { total, page, perPage: ARCHIVE_PAGE },
    };
  }

  async post(userId: string, file: Buffer, dto: { caption?: string }) {
    const me = await this.clientOf(userId);
    const photo = cleanJpeg(file);
    const caption = cleanCaption(dto.caption);
    const fileName = await this.files.save(photo);
    try {
      return await this.prisma.$transaction(async (tx) => {
        // One at a time for a student, so stories sent together cannot pass the limit.
        await lockClientRow(tx, me);
        if (!(await this.studentsCanPost(tx))) throw new ForbiddenException(CLOSED);
        const member = await tx.storyMember.findUnique({ where: { clientId: me } });
        if (member?.blockedAt) throw new ForbiddenException('You can no longer post stories');
        if ((await this.postedToday(me, tx)) >= STORIES_PER_DAY) {
          throw new BadRequestException(`You can post ${STORIES_PER_DAY} stories a day`);
        }
        return tx.story.create({
          data: { authorClientId: me, fileName, caption, expiresAt: new Date(Date.now() + STORY_LIFE_MS) },
          select: { id: true },
        });
      });
    } catch (error: unknown) {
      await this.files.remove(fileName);
      throw error;
    }
  }

  async remove(userId: string, id: string): Promise<void> {
    const me = await this.clientOf(userId);
    const removed = await this.prisma.story.updateMany({
      where: { id, ...this.mine(me) },
      data: { removedAt: new Date() },
    });
    if (removed.count !== 1) throw new NotFoundException('Story not found');
  }

  async seen(userId: string, id: string): Promise<void> {
    const me = await this.clientOf(userId);
    const story = await this.openable(me, id);
    if (story.authorClientId === me) return;
    await this.prisma.storyView.createMany({ data: { storyId: id, clientId: me }, skipDuplicates: true });
  }

  async react(userId: string, id: string, reaction: EStoryReaction | null): Promise<void> {
    const me = await this.clientOf(userId);
    const story = await this.openable(me, id);
    if (story.authorClientId === me) throw new BadRequestException('This is your own story');
    await this.prisma.storyView.upsert({
      where: { storyId_clientId: { storyId: id, clientId: me } },
      create: { storyId: id, clientId: me, reaction },
      update: { reaction },
    });
    if (reaction && story.authorClientId) await this.tellAuthor(me, story.authorClientId, id, reaction);
  }

  private async tellAuthor(me: string, author: string, storyId: string, reaction: EStoryReaction): Promise<void> {
    // Once for each person and story: changing one's mind must not ring the author's phone again.
    if (!consumeAttempt(`story-reaction:${storyId}:${me}`, 1, STORY_LIFE_MS)) return;
    const [person, others] = await Promise.all([
      this.prisma.creditClient.findUniqueOrThrow({ where: { id: me }, select: { firstName: true, lastName: true } }),
      this.prisma.storyView.count({ where: { storyId, clientId: { not: me }, reaction: { not: null } } }),
    ]);
    this.push.notifyClient(author, storyReactionPush(storyId, publicName(person), reaction, others));
  }

  async viewers(userId: string, id: string) {
    const me = await this.clientOf(userId);
    const story = await this.prisma.story.findFirst({ where: { id, ...this.mine(me) }, select: { id: true } });
    if (!story) throw new NotFoundException('Story not found');
    const rows = await this.prisma.storyView.findMany({
      where: { storyId: id, client: { deletedAt: null } },
      orderBy: { seenAt: 'desc' },
      select: { reaction: true, client: { select: { firstName: true, lastName: true, user: { select: { imageUrl: true } } } } },
    });
    return rows.map(({ client, reaction }) => ({
      name: publicName(client),
      imageUrl: client.user?.imageUrl || null,
      reaction,
    }));
  }

  async report(userId: string, id: string, reason: EStoryReportReason): Promise<void> {
    const me = await this.clientOf(userId);
    const hidden = await this.prisma.$transaction(async (tx) => {
      await lockClientRow(tx, me);
      // Two reports at the same moment must each see the other.
      await tx.$queryRaw`SELECT "id" FROM "Story" WHERE "id" = ${id} FOR UPDATE`;
      const story = await this.openable(me, id, tx);
      if (!story.authorClientId || story.authorClientId === me) throw new NotFoundException('Story not found');
      const today = await tx.storyReport.count({ where: { clientId: me, createdAt: { gt: new Date(Date.now() - DAY_MS) } } });
      if (today >= REPORTS_PER_DAY) throw new BadRequestException('Too many reports today: talk to the reception');

      await tx.storyReport.create({ data: { storyId: id, clientId: me, reason } });
      const open = await tx.storyReport.findMany({ where: { storyId: id, handledAt: null }, select: { reason: true } });
      const hide = hidesStory(open.map((row) => row.reason));
      if (hide) await tx.story.update({ where: { id }, data: { hiddenAt: new Date() } });
      return hide;
    });
    await this.notifications.notifyAdmins({
      type: 'STUDENT_STORY_REPORTED',
      title: 'Story signalée',
      body: hidden ? 'Elle est masquée en attendant votre décision.' : 'Elle est encore visible. À vérifier.',
      data: { storyId: id, reason, hidden },
    });
  }

  /** "Hide this person's stories", from one of them. */
  async mute(userId: string, id: string): Promise<void> {
    const me = await this.clientOf(userId);
    const { authorClientId } = await this.openable(me, id);
    if (!authorClientId || authorClientId === me) throw new NotFoundException('Story not found');
    await this.prisma.storyMute.createMany({ data: { clientId: me, mutedClientId: authorClientId }, skipDuplicates: true });
  }

  async unmuteAll(userId: string): Promise<void> {
    await this.prisma.storyMute.deleteMany({ where: { clientId: await this.clientOf(userId) } });
  }

  async photo(userId: string, id: string): Promise<Buffer> {
    const story = await this.openable(await this.clientOf(userId), id);
    return this.files.read(story.fileName);
  }

  /** The student behind a story I can open, to write to them. */
  async authorToWriteTo(me: string, storyId: string): Promise<string> {
    const { authorClientId } = await this.openable(me, storyId);
    if (!authorClientId || authorClientId === me) throw new NotFoundException('Story not found');
    return authorClientId;
  }

  private async studentsCanPost(db: Prisma.TransactionClient | PrismaService = this.prisma): Promise<boolean> {
    const row = await db.storySettings.findUnique({ where: { id: 'default' } });
    return row?.studentsCanPost ?? true;
  }

  private postedToday(clientId: string, db: Prisma.TransactionClient | PrismaService) {
    return db.story.count({ where: { authorClientId: clientId, createdAt: { gt: new Date(Date.now() - DAY_MS) } } });
  }

  private mine(clientId: string): Prisma.StoryWhereInput {
    return { authorClientId: clientId, removedAt: null };
  }

  /** The one rule for what a student may see; every route goes through it. */
  private visibleTo(clientId: string, studentsOpen: boolean, now: Date): Prisma.StoryWhereInput {
    const centre = { authorClientId: null } satisfies Prisma.StoryWhereInput;
    return {
      expiresAt: { gt: now },
      removedAt: null,
      hiddenAt: null,
      reports: { none: { clientId } },
      OR: studentsOpen
        ? [
            centre,
            {
              authorClientId: { not: clientId },
              author: {
                is: {
                  deletedAt: null,
                  user: { is: { status: 'ACTIVE', deletedAt: null } },
                  storyMutedBy: { none: { clientId } },
                  studentBlocks: { none: { blockedClientId: clientId } },
                  studentBlockedBy: { none: { clientId } },
                },
              },
            },
          ]
        : [centre],
    };
  }

  private async openable(clientId: string, id: string, db: Prisma.TransactionClient | PrismaService = this.prisma) {
    const now = new Date();
    const open = await this.studentsCanPost(db);
    const story = await db.story.findFirst({
      where: { id, OR: [this.visibleTo(clientId, open, now), this.mine(clientId)] },
      select: { authorClientId: true, fileName: true },
    });
    if (!story) throw new NotFoundException('Story not found');
    return story;
  }

  private clientOf(userId: string): Promise<string> {
    return studentClientId(this.prisma, userId);
  }
}
