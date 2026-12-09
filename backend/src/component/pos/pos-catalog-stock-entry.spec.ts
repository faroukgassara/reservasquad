import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PosCatalogService } from './pos-catalog.service';

describe('PosCatalogService.deleteStockEntry', () => {
  let service: PosCatalogService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      posProduct: { findFirst: jest.fn(), update: jest.fn((args) => args) },
      posStockEntry: { findFirst: jest.fn(), delete: jest.fn((args) => args) },
      $transaction: jest.fn(async (ops: unknown[]) => ops),
    };
    service = new PosCatalogService(prisma, { upload: jest.fn() } as any, { record: jest.fn() } as any);
    jest.spyOn(service as any, 'getProductById').mockResolvedValue({ id: 'p1', name: 'Café', stockQty: 10 });
    jest.spyOn(service as any, 'log').mockResolvedValue(undefined);
  });

  it('removes the purchase and takes its quantity out of the stock', async () => {
    prisma.posStockEntry.findFirst.mockResolvedValue({ id: 'e1', quantity: 4 });
    await service.deleteStockEntry('p1', 'e1', 'admin');
    expect(prisma.posStockEntry.delete).toHaveBeenCalledWith({ where: { id: 'e1' } });
    expect(prisma.posProduct.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { stockQty: { decrement: 4 } },
    });
  });

  it('refuses when part of the purchase was already sold', async () => {
    prisma.posStockEntry.findFirst.mockResolvedValue({ id: 'e1', quantity: 12 });
    await expect(service.deleteStockEntry('p1', 'e1')).rejects.toThrow(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('says so when the purchase does not belong to the product', async () => {
    prisma.posStockEntry.findFirst.mockResolvedValue(null);
    await expect(service.deleteStockEntry('p1', 'nope')).rejects.toThrow(NotFoundException);
  });
});
