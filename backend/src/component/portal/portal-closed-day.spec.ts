import { describe, expect, it, jest } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
import { sendCaughtError } from 'src/common/utils/caught-error.util';
import { PortalService } from './portal.service';

function portal(closed: { closed: boolean; note: string | null }) {
  const prisma: any = {
    user: {
      findUnique: jest.fn<any>().mockResolvedValue({ professor: { id: 'prof-1', deletedAt: null, specialPrice: null } }),
    },
    room: { findMany: jest.fn<any>().mockResolvedValue([]) },
    reservation: { findMany: jest.fn<any>().mockResolvedValue([]) },
  };
  const reservations = { createReservation: jest.fn() };
  const calendar = {
    closedOn: jest.fn<any>().mockResolvedValue(closed),
    closedDatesBetween: jest.fn<any>().mockResolvedValue([{ date: '2030-12-11', note: 'Aïd' }]),
  };
  const service = new PortalService(prisma, {} as any, reservations as any, {} as any, calendar as any);
  return { service, reservations, calendar };
}

describe('PortalService on closed days', () => {
  it('refuses a booking starting on a closed Tunis date', async () => {
    const { service, reservations, calendar } = portal({ closed: true, note: 'Aïd' });
    // 23:30 UTC is already the next day in Tunis (UTC+1).
    const attempt = service.book('user-1', {
      roomId: 'room-1',
      startAt: '2030-12-10T23:30:00Z',
      endAt: '2030-12-11T01:30:00Z',
    } as any);
    await expect(attempt).rejects.toBeInstanceOf(BadRequestException);
    await expect(attempt).rejects.toThrow(/Aïd/);
    expect(calendar.closedOn).toHaveBeenCalledWith('2030-12-11');
    expect(reservations.createReservation).not.toHaveBeenCalled();
  });

  it('a closed-day refusal carries a code the client can translate, and the response keeps it', async () => {
    const { service } = portal({ closed: true, note: 'Aïd' });
    const error = await service
      .book('user-1', { roomId: 'room-1', startAt: '2030-12-10T23:30:00Z', endAt: '2030-12-11T01:30:00Z' } as any)
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as BadRequestException).getResponse()).toMatchObject({
      code: 'CLOSED_DAY',
      details: { date: '2030-12-11', note: 'Aïd' },
    });

    const sent: { status?: number; body?: unknown } = {};
    const res: any = {
      status: (code: number) => {
        sent.status = code;
        return res;
      },
      json: (body: unknown) => {
        sent.body = body;
        return res;
      },
    };
    sendCaughtError(res, error);
    expect(sent.status).toBe(400);
    expect(sent.body).toMatchObject({ statusCode: 400, code: 'CLOSED_DAY', details: { date: '2030-12-11', note: 'Aïd' } });
  });

  it('schedule returns the closed dates of the range', async () => {
    const { service, calendar } = portal({ closed: false, note: null });
    const schedule = await service.schedule('user-1', { from: '2030-12-01T00:00:00Z', to: '2030-12-31T22:59:59Z' } as any);
    expect(schedule.closedDates).toEqual([{ date: '2030-12-11', note: 'Aïd' }]);
    expect(calendar.closedDatesBetween).toHaveBeenCalledWith('2030-12-01', '2030-12-31');
  });
});
