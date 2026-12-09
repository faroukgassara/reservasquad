import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { PosInvoiceService } from './pos-invoice.service';
import { dateRange } from './pos.utils';

describe('dateRange', () => {
  it('is undefined with no bounds', () => expect(dateRange()).toBeUndefined());
  it('keeps only the bounds given, as whole days', () => {
    expect(dateRange('2026-03-05')).toEqual({ gte: new Date('2026-03-05T00:00:00.000Z') });
    expect(dateRange(undefined, '2026-03-09')).toEqual({ lte: new Date('2026-03-09T00:00:00.000Z') });
  });
});

describe('PosInvoiceService.list date range and sort', () => {
  let service: PosInvoiceService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      invoice: {
        fields: { total: 'total' },
        findMany: jest.fn(async () => []),
        count: jest.fn(async () => 0),
        groupBy: jest.fn(async () => []),
      },
    };
    service = new PosInvoiceService(prisma, { log: jest.fn() } as any);
  });

  const pagination = { page: 1, perPage: 10, skip: 0, take: 10 } as any;

  it('limits to the invoice date range and shares it with the totals', async () => {
    await service.list({ dateFrom: '2026-03-01', dateTo: '2026-03-31' } as any, pagination);
    const range = { gte: new Date('2026-03-01T00:00:00.000Z'), lte: new Date('2026-03-31T00:00:00.000Z') };
    expect(prisma.invoice.findMany.mock.calls[0][0].where.AND[1]).toEqual({ invoiceDate: range });
    expect(prisma.invoice.groupBy.mock.calls[0][0].where.AND[0].AND[1]).toEqual({ invoiceDate: range });
  });

  it('sorts by oldest and by amount on request, newest by default', async () => {
    await service.list({ sort: 'oldest' } as any, pagination);
    expect(prisma.invoice.findMany.mock.calls[0][0].orderBy[0]).toEqual({ invoiceDate: 'asc' });
    await service.list({ sort: 'amountDesc' } as any, pagination);
    expect(prisma.invoice.findMany.mock.calls[1][0].orderBy[0]).toEqual({ total: 'desc' });
    await service.list({} as any, pagination);
    expect(prisma.invoice.findMany.mock.calls[2][0].orderBy[0]).toEqual({ invoiceDate: 'desc' });
  });
});
