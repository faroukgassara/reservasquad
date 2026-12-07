import { describe, expect, it, jest } from '@jest/globals';
import { ConflictException } from '@nestjs/common';
import type { Response } from 'express';
import { PosOrderController } from './pos-order.controller';

describe('POST pos/orders when the sale was already recorded', () => {
  it('sends the till the code and the sale number, not just a sentence', async () => {
    const service = {
      create: jest.fn(async () => {
        throw new ConflictException({ code: 'SALE_ALREADY_RECORDED', orderNumber: 42, message: 'Already recorded' });
      }),
    };
    const json = jest.fn((_body: unknown) => undefined);
    const status = jest.fn((_code: number) => ({ json }));
    const controller = new (PosOrderController as unknown as new (s: unknown) => PosOrderController)(service);
    const body = {
      requestId: '3f0f5d0e-3f2a-4a53-9a52-1f1f8a3a2c11',
      lines: [{ productId: '3f0f5d0e-3f2a-4a53-9a52-1f1f8a3a2c12', quantity: 1, unitPrice: 5 }],
      payments: [{ method: 'CASH', amount: 5 }],
    };

    await controller.create({ status } as unknown as Response, { user: { id: 'u1' } } as never, body as never);

    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 409, code: 'SALE_ALREADY_RECORDED', orderNumber: 42 }),
    );
  });
});
