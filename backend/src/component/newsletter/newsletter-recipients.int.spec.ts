import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { NewsletterService } from './newsletter.service';

/** How many people a newsletter goes to. Throwaway local database only (it empties tables); no e-mail leaves. */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
jest.setTimeout(30000);

suite('the recipients of a newsletter', () => {
  let prisma: PrismaService;
  let newsletters: NewsletterService;
  const sent: string[] = [];

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    newsletters = new NewsletterService(
      prisma,
      { log: async () => undefined } as never,
      { renderTemplate: async () => '<p>Hello</p>' } as never,
      { sendMail: async ({ to }: { to: string }) => sent.push(to), getBiblioSquadLogoAttachment: () => ({}) } as never,
      { get: () => ({}) } as never,
    );
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });
  beforeEach(async () => {
    sent.length = 0;
    await prisma.$executeRawUnsafe('TRUNCATE "NewsletterRecipient","Newsletter","CreditClient","Professor" CASCADE');
  });

  const people = (emails: string[]) => emails.map((email) => ({ firstName: 'Test', lastName: 'Person', email }));
  /** Sends a newsletter and waits for its last e-mail. */
  const send = async (audience: 'ALL_CLIENTS' | 'ALL_PROFESSORS') => {
    const { id } = await newsletters.create({ subject: 'News', body: 'Hello', category: 'UPDATE', audience } as never);
    await newsletters.send(id);
    for (;;) {
      const newsletter = await prisma.newsletter.findUniqueOrThrow({ where: { id } });
      if (newsletter.status !== 'SENDING') return newsletter;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  };

  it('counts an e-mail shared by two clients once, so the progress reaches the end', async () => {
    await prisma.creditClient.createMany({ data: people(['family@news.test', 'family@news.test', 'other@news.test']) });

    expect(await newsletters.getAudienceCount('ALL_CLIENTS')).toEqual({ count: 2 });
    expect(await send('ALL_CLIENTS')).toMatchObject({ status: 'SENT', recipientsCount: 2, sentCount: 2, failedCount: 0 });
    expect(sent.sort()).toEqual(['family@news.test', 'other@news.test']);
  });
});
