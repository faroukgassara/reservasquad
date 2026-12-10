import { describe, expect, it, jest } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
import { StudentService } from './student.service';
import { StudentPointsService } from './student-points.service';

/** A student service whose opening calendar says the place is closed today for Aïd. */
function closedService() {
  const prisma: any = {
    subscription: { create: jest.fn(), findFirst: jest.fn(), findMany: jest.fn<any>().mockResolvedValue([]) },
    user: { findFirst: jest.fn() },
  };
  const calendar = { closedOn: jest.fn<any>().mockResolvedValue({ closed: true, note: 'Aïd' }) };
  const service = new StudentService(
    prisma,
    new StudentPointsService(prisma),
    {} as any,
    {} as any,
    {} as any,
    { get: jest.fn().mockReturnValue({}) } as any,
    calendar as any,
  );
  return { prisma, calendar, service };
}

describe('StudentService on a closed day', () => {
  it('applyPass refuses a closed day before writing anything', async () => {
    const { prisma, service } = closedService();
    const attempt = service.applyPass('user-1', { productId: 'pass-1' } as any);
    await expect(attempt).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.applyPass('user-1', { productId: 'pass-1' } as any)).rejects.toThrow(/Aïd/);
    expect(prisma.subscription.create).not.toHaveBeenCalled();
  });

  it('enter reports closedToday and offers no pass', async () => {
    const { service } = closedService();
    jest.spyOn(service, 'me').mockResolvedValue({
      preview: false,
      profile: { firstName: 'Sana', lastName: 'B', clientId: 'client-1' },
      subscription: null,
    } as any);
    jest.spyOn(service as any, 'findTodayEspaceApplication').mockResolvedValue(null);
    jest.spyOn(service, 'listPasses').mockResolvedValue([{ id: 'pass-1' }] as any);
    const state = await service.enter('user-1');
    expect(state.closedToday).toEqual({ note: 'Aïd' });
    expect(state.canApply).toBe(false);
    expect(state.passes).toEqual([]);
  });

  it('redeemReward refuses a free pass on a closed day', async () => {
    const { service } = closedService();
    jest.spyOn(service as any, 'resolveClient').mockResolvedValue({
      creditClient: { id: 'client-1', firstName: 'Sana', lastName: 'B' },
    });
    await expect(service.redeemReward('user-1', { kind: 'pass', productId: 'pass-1' } as any)).rejects.toThrow(/Aïd/);
  });
});
