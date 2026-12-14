import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PrismaService } from 'src/prisma/prisma.service';
import { StoryAdminService } from './story-admin.service';
import { StoryFiles } from './story-files';
import { StoryService } from './story.service';

/**
 * Stories against a real database. Throwaway local database only (it empties tables):
 *
 *   TEST_DATABASE_URL=postgresql://user@127.0.0.1:5432/some_empty_test_db npx jest -w 1 int.spec
 */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
jest.setTimeout(30000);

const PHOTO = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, 4, 0, 4, 0, 1, 1, 0x11, 0]),
  Buffer.from([0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0, 0x12, 0x34, 0xff, 0xd9]),
]);

suite('stories', () => {
  let prisma: PrismaService;
  let stories: StoryService;
  let admin: StoryAdminService;
  let folder: string;
  const told: { type: string }[] = [];
  const pushed: { url?: string }[] = [];
  const toAuthor: { clientId: string; title: string; tag?: string }[] = [];
  let mia: { user: string; client: string };
  let sami: { user: string; client: string };
  let rania: { user: string; client: string };

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    folder = mkdtempSync(join(tmpdir(), 'stories-'));
    const files = new StoryFiles(folder);
    stories = new StoryService(prisma, files, { notifyAdmins: async (n: { type: string }) => void told.push(n) } as never, {
      notifyClient: (clientId: string, payload: { title: string; tag?: string }) => void toAuthor.push({ clientId, ...payload }),
    } as never);
    admin = new StoryAdminService(prisma, files, { notifyAllStudents: async (p: { url?: string }) => void pushed.push(p) } as never, { log: async () => undefined } as never);
  });

  afterAll(async () => {
    await prisma.$disconnect();
    rmSync(folder, { recursive: true, force: true });
  });

  const student = async (firstName: string, lastName: string) => {
    const client = await prisma.creditClient.create({ data: { firstName, lastName } });
    const user = await prisma.user.create({
      data: { firstName, lastName, email: `${randomUUID()}@story.test`, password: 'x', imageUrl: '', role: 'STUDENT', status: 'ACTIVE', creditClientId: client.id },
    });
    return { user: user.id, client: client.id };
  };

  beforeEach(async () => {
    told.length = pushed.length = toAuthor.length = 0;
    await prisma.$executeRawUnsafe('TRUNCATE "Story","StoryView","StoryReport","StoryMute","StoryMember","StorySettings" CASCADE');
    mia = await student('Mia', 'Mansour');
    sami = await student('Sami', 'Khelifi');
    rania = await student('Rania', 'Rezgui');
  });

  const post = async (who: { user: string }, caption?: string) =>
    (await stories.post(who.user, PHOTO, { caption })).id;
  const seenBy = async (who: { user: string }) =>
    (await stories.feed(who.user)).groups.flatMap((group) => group.stories.map((story) => story.id));
  const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000);

  it('shows a story to the others at once, with a first name and an initial only', async () => {
    const id = await post(mia, 'Bonne journée');

    const feed = await stories.feed(sami.user);

    expect(feed.groups).toEqual([
      expect.objectContaining({
        kind: 'student',
        name: 'Mia M.',
        seen: false,
        stories: [expect.objectContaining({ id, caption: 'Bonne journée', seen: false, reaction: null })],
      }),
    ]);
    expect(JSON.stringify(feed)).not.toContain('Mansour');
    expect(await stories.photo(sami.user, id)).toEqual(PHOTO);
  });

  it('posts straight away, with nothing to accept first', async () => {
    await stories.post(mia.user, PHOTO, {});
    expect(await seenBy(sami)).toHaveLength(1);
  });

  it('stops at five stories in a day, even when they are sent together', async () => {
    const results = await Promise.allSettled(Array.from({ length: 7 }, () => post(mia)));

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(5);
    expect((await stories.feed(mia.user)).postsLeft).toBe(0);
    const mine = await prisma.story.findMany({ where: { authorClientId: mia.client } });
    expect(mine).toHaveLength(5);
    // Deleting one does not give it back: the limit is on posting.
    await stories.remove(mia.user, mine[0].id);
    await expect(post(mia)).rejects.toThrow('5 stories a day');
  });

  it('ends after 24 hours, photo included', async () => {
    const id = await post(mia);
    await prisma.story.update({ where: { id }, data: { expiresAt: ago(0.01) } });

    expect(await seenBy(sami)).toEqual([]);
    await expect(stories.photo(sami.user, id)).rejects.toThrow('Story not found');
  });

  it('tells the author who reacted, once per person, however often they change their mind', async () => {
    const id = await post(mia);
    await stories.react(sami.user, id, 'FIRE');
    await stories.react(sami.user, id, 'CLAP');
    await stories.react(sami.user, id, null);
    await stories.react(sami.user, id, 'HEART');
    expect(toAuthor).toEqual([
      expect.objectContaining({ clientId: mia.client, title: 'Sami K. a réagi 🔥 à votre story', url: '/espace/stories', tag: `story-reaction-${id}` }),
    ]);

    await stories.react(rania.user, id, 'LAUGH');
    expect(toAuthor[1]).toMatchObject({ title: 'Rania R. et 1 autre ont réagi à votre story', replaceUnread: true });
  });

  it('tells nobody about a reaction to a story of the centre', async () => {
    const { id } = await admin.post('staff', PHOTO, {});
    await stories.react(sami.user, id, 'FIRE');
    expect(toAuthor).toEqual([]);
  });

  it('keeps ended stories in the archive of their author, for them alone', async () => {
    const old = await post(mia, 'Souvenir');
    await stories.react(sami.user, old, 'FIRE');
    await stories.seen(rania.user, old);
    await prisma.story.update({ where: { id: old }, data: { createdAt: ago(60 * 24), expiresAt: ago(59 * 24) } });
    const live = await post(mia);
    await post(sami);
    await admin.purge();

    const archive = await stories.archive(mia.user, 1);
    expect(archive.data).toEqual([
      expect.objectContaining({ id: live, live: true }),
      expect.objectContaining({ id: old, live: false, caption: 'Souvenir', views: 2, reactions: 1 }),
    ]);
    expect(archive.meta.total).toBe(2);
    expect(await stories.photo(mia.user, old)).toEqual(PHOTO);
    expect(await stories.viewers(mia.user, old)).toHaveLength(2);
    await expect(stories.photo(sami.user, old)).rejects.toThrow('Story not found');
    // Staff have a week to look at an ended story; after that it is the student's own.
    expect((await admin.list({ show: 'ended', page: 1, perPage: 10 })).data).toEqual([]);
    await expect(admin.photo(old)).rejects.toThrow('Story not found');
  });

  it('lets the author delete an archived story for good, and leaves out what staff removed', async () => {
    const old = await post(mia);
    const refused = await post(mia);
    await admin.remove(refused, 'staff');
    await prisma.story.updateMany({ data: { expiresAt: ago(30 * 24) } });
    expect((await stories.archive(mia.user, 1)).data.map((story) => story.id)).toEqual([old]);

    await stories.remove(mia.user, old);
    expect((await stories.archive(mia.user, 1)).data).toEqual([]);
    await expect(stories.photo(mia.user, old)).rejects.toThrow('Story not found');
    await admin.purge();
    expect(await prisma.story.count()).toBe(0);
  });

  it('can be deleted by its author only', async () => {
    const id = await post(mia);
    await expect(stories.remove(sami.user, id)).rejects.toThrow('Story not found');
    await stories.remove(mia.user, id);
    expect(await seenBy(sami)).toEqual([]);
    expect(await seenBy(mia)).toEqual([]);
  });

  it('counts who saw it and what they felt, for the author only', async () => {
    const id = await post(mia);
    await stories.seen(sami.user, id);
    await stories.react(sami.user, id, 'FIRE');
    await stories.react(sami.user, id, 'CLAP');
    await stories.seen(rania.user, id);
    await stories.seen(mia.user, id);

    expect(await stories.viewers(mia.user, id)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'Sami K.', reaction: 'CLAP' }),
        expect.objectContaining({ name: 'Rania R.', reaction: null }),
      ]),
    );
    expect(await stories.viewers(mia.user, id)).toHaveLength(2);
    await expect(stories.viewers(sami.user, id)).rejects.toThrow('Story not found');
    expect((await stories.feed(sami.user)).groups[0]).toMatchObject({ seen: true, stories: [{ seen: true, reaction: 'CLAP' }] });
    await stories.react(sami.user, id, null);
    expect((await stories.feed(sami.user)).groups[0].stories[0].reaction).toBeNull();
  });

  it('disappears for everyone when it shows the person who reports it, until staff put it back', async () => {
    const id = await post(mia);

    await stories.report(sami.user, id, 'SHOWS_ME');

    expect(await seenBy(rania)).toEqual([]);
    await expect(stories.photo(rania.user, id)).rejects.toThrow('Story not found');
    expect((await stories.feed(mia.user)).groups[0].stories[0]).toMatchObject({ id, hidden: true });
    expect(told).toEqual([expect.objectContaining({ type: 'STUDENT_STORY_REPORTED' })]);

    await admin.restore(id);

    expect(await seenBy(rania)).toEqual([id]);
    // The person who reported it does not see it again, and cannot hide it a second time.
    expect(await seenBy(sami)).toEqual([]);
    await expect(stories.report(sami.user, id, 'SHOWS_ME')).rejects.toThrow('Story not found');
    expect(await seenBy(rania)).toEqual([id]);
  });

  it('needs two students for another reason, even at the same moment', async () => {
    const id = await post(mia);
    await stories.report(sami.user, id, 'RUDE');
    expect(await seenBy(rania)).toEqual([id]);

    const other = await post(mia);
    await Promise.all([stories.report(sami.user, other, 'OTHER'), stories.report(rania.user, other, 'RUDE')]);
    expect((await prisma.story.findUniqueOrThrow({ where: { id: other } })).hiddenAt).not.toBeNull();
  });

  it('lets a student hide someone, and change their mind', async () => {
    const id = await post(mia);
    await admin.post('staff', PHOTO, { caption: 'Bienvenue' });
    await stories.mute(sami.user, id);
    expect((await stories.feed(sami.user)).groups.map((group) => group.kind)).toEqual(['centre']);
    expect((await stories.feed(sami.user)).mutedCount).toBe(1);
    await expect(stories.photo(sami.user, id)).rejects.toThrow('Story not found');
    expect(await seenBy(rania)).toHaveLength(2);
    await stories.unmuteAll(sami.user);
    expect(await seenBy(sami)).toContain(id);
  });

  it('puts the centre first, with its button, and tells everyone only when asked', async () => {
    await post(mia);
    await admin.post('staff', PHOTO, { caption: 'Salle libre', action: 'ROOMS' });
    expect(pushed).toEqual([]);
    const feed = await stories.feed(sami.user);
    expect(feed.groups.map((group) => group.kind)).toEqual(['centre', 'student']);
    expect(feed.groups[0].stories[0]).toMatchObject({ action: 'ROOMS' });
    await expect(stories.report(sami.user, feed.groups[0].stories[0].id, 'OTHER')).rejects.toThrow('Story not found');

    await admin.post('staff', PHOTO, { caption: 'Salle libre', notify: true });
    expect(pushed).toHaveLength(1);
  });

  it('can be closed to students: only the centre is left', async () => {
    const id = await post(mia);
    await admin.post('staff', PHOTO, {});
    await admin.updateSettings({ studentsCanPost: false });

    const feed = await stories.feed(sami.user);
    expect(feed).toMatchObject({ canPost: false, groups: [{ kind: 'centre' }] });
    await expect(stories.photo(sami.user, id)).rejects.toThrow('Story not found');
    await expect(post(sami)).rejects.toThrow('closed');
  });

  it('lets staff stop one student, who still watches', async () => {
    await post(mia);
    await admin.setBlocked(sami.client, true);
    await expect(post(sami)).rejects.toThrow('You can no longer post');
    expect(await stories.feed(sami.user)).toMatchObject({ canPost: false, blocked: true });
    expect(await seenBy(sami)).toHaveLength(1);
    await admin.setBlocked(sami.client, false);
    await post(sami);
  });

  it('hides the stories of a closed account', async () => {
    const id = await post(mia);
    await prisma.user.update({ where: { id: mia.user }, data: { status: 'INACTIVE' } });
    expect(await seenBy(sami)).toEqual([]);
    await expect(stories.photo(sami.user, id)).rejects.toThrow('Story not found');
  });

  it('gives staff the reported ones first, and removes for good what they remove', async () => {
    const reported = await post(mia);
    await post(rania);
    await stories.report(sami.user, reported, 'RUDE');

    const list = await admin.list({ show: 'live', page: 1, perPage: 10 });
    expect(list.data[0]).toMatchObject({ id: reported, author: 'Mia Mansour', openReports: [{ reason: 'RUDE', count: 1 }] });
    expect((await admin.summary()).reported).toBe(1);

    await admin.remove(reported, 'staff');
    expect(await seenBy(rania)).not.toContain(reported);
    expect((await admin.summary()).reported).toBe(0);
    await expect(admin.restore(reported)).rejects.toThrow('was removed');
  });

  it('keeps an archived story a year, and those of the centre a week', async () => {
    const lastYear = await post(mia);
    const kept = await post(mia);
    const centre = (await admin.post('staff', PHOTO, {})).id;
    await prisma.story.update({ where: { id: lastYear }, data: { expiresAt: ago(366 * 24) } });
    await prisma.story.update({ where: { id: kept }, data: { expiresAt: ago(364 * 24) } });
    await prisma.story.update({ where: { id: centre }, data: { expiresAt: ago(8 * 24) } });
    await admin.purge();
    expect((await prisma.story.findMany()).map((story) => story.id)).toEqual([kept]);
  });

  it('deletes the photo of a removed story a week after the end, and files nobody owns any more', async () => {
    const old = await post(mia);
    await stories.remove(mia.user, old);
    const recent = await post(mia);
    await prisma.story.update({ where: { id: old }, data: { expiresAt: ago(7 * 24 + 1) } });
    await prisma.story.update({ where: { id: recent }, data: { expiresAt: ago(24) } });
    const before = readdirSync(folder).length;

    await admin.purge();

    expect(await prisma.story.findUnique({ where: { id: old } })).toBeNull();
    expect(await prisma.story.findUnique({ where: { id: recent } })).not.toBeNull();
    expect(readdirSync(folder)).toHaveLength(before - 1);
  });
});
