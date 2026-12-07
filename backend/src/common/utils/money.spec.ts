import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { toStudentCreditView } from 'src/component/student/student-credit';
import { CreateCreditDto, CreateCreditPaymentDto } from 'src/dto/credit/credit.dto';
import { sumMoney } from './money';

/** The dinar has three decimals: nothing may drop the third one. */
describe('money keeps three decimals', () => {
  const acceptsAmount = async (dto: new () => object, amount: number) => {
    const errors = await validate(plainToInstance(dto, { amount }) as object);
    return !errors.some((error) => error.property === 'amount');
  };

  it('accepts millimes on a debt and on a debt payment, and no more', async () => {
    for (const dto of [CreateCreditDto, CreateCreditPaymentDto]) {
      expect(await acceptsAmount(dto, 4.124)).toBe(true);
      expect(await acceptsAmount(dto, 4.1245)).toBe(false);
    }
  });

  it('shows a student the exact remainder of a debt', () => {
    const view = toStudentCreditView([
      {
        id: 'c1',
        date: new Date('2026-01-01'),
        description: 'Reste',
        product: null,
        quantity: null,
        amount: '4.124',
        payments: [{ id: 'p1', date: new Date('2026-01-02'), amount: '4.000' }],
      },
    ] as never);
    expect(view.credits[0]).toMatchObject({ amount: 4.124, paid: 4, remaining: 0.124 });
    expect(view.remaining).toBe(0.124);
  });

  it('adds amounts without floating point drift', () => {
    expect(sumMoney([0.1, 0.2])).toBe(0.3);
    expect(sumMoney(Array.from({ length: 1000 }, () => '0.001'))).toBe(1);
    expect(sumMoney([30.625, -30.625])).toBe(0);
  });
});
