import { describe, expect, it, jest } from '@jest/globals';
import { PosSubscriptionService } from './pos-subscription.service';

/** A reminder counts as sent only when the mail server accepted it. */
function setup(mailResult: unknown) {
  const subscription = {
    id: 'sub-1',
    number: 7,
    remindedAt: null,
    cardToken: 'token',
    productName: 'Mensuel',
    startDate: new Date('2026-11-01'),
    endDate: new Date('2026-12-08'),
    client: { firstName: 'Test', lastName: 'Client', email: 'student@local.test' },
  };
  const update = jest.fn(async () => subscription);
  const log = jest.fn(async () => undefined);
  const prisma = {
    subscription: { findFirst: async () => subscription, findUnique: async () => subscription, findMany: async () => [subscription], update },
  };
  const service = new PosSubscriptionService(
    prisma as never,
    { log } as never,
    { renderTemplate: async () => '<p></p>' } as never,
    { sendMail: async () => mailResult, getBiblioSquadLogoAttachment: () => ({}) } as never,
    { get: () => ({}) } as never,
    {} as never,
    {} as never,
    {} as never,
  );
  return { service, update, log };
}

describe('subscription expiry reminders', () => {
  it('a manual reminder that is not accepted reports it and marks nothing', async () => {
    const { service, update, log } = setup(null);

    await expect(service.sendManualReminder('sub-1')).rejects.toThrow('n’a pas pu être envoyé');

    expect(update).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });

  it('the daily job counts it as failed and leaves it to be tried again', async () => {
    const { service, update } = setup(null);

    const summary = await service.processAutomaticExpirationReminders();

    expect(summary).toMatchObject({ sentCount: 0, failedCount: 1 });
    expect(update).not.toHaveBeenCalled();
  });

  it('an accepted reminder is marked once', async () => {
    const { service, update } = setup({ messageId: '1' });

    const summary = await service.processAutomaticExpirationReminders();

    expect(summary).toMatchObject({ sentCount: 1, failedCount: 0 });
    expect(update).toHaveBeenCalledTimes(1);
  });
});
