import { describe, expect, it, jest } from '@jest/globals';
import { cancelRoomOrder, roomOrderLine, syncRoomPayment, updateRoomOrder } from './room-order';

const order = (over: Record<string, unknown> = {}) => ({
  id: 'o1', number: 42, clientId: 'c1', status: 'CONFIRMED', total: 30, amountPaid: 0, invoices: [] as unknown[], ...over,
});
const invoice = (over: Record<string, unknown> = {}) => ({
  type: 'INVOICE', status: 'DRAFT', year: null, sequence: null, deletedAt: null, ...over,
});
/** What the till writes when a whole document goes on the client's account. */
const debt = (over: Record<string, unknown> = {}) => ({ id: 'd1', amount: 30, description: 'Commande S00042', payments: [], ...over });

function fakeTx(found: ReturnType<typeof order>, booking: Record<string, unknown> = {}, debts: ReturnType<typeof debt>[] = []) {
  return {
    credit: {
      findMany: jest.fn(async ({ where }: { where: { description: { in: string[] } } }) =>
        debts.filter((row) => where.description.in.includes(row.description as string))),
      updateMany: jest.fn(async (_: unknown) => ({ count: debts.length })),
    },
    $queryRaw: jest.fn(async () => []),
    invoice: { findMany: jest.fn(async () => [] as unknown[]), updateMany: jest.fn(async () => ({ count: 0 })) },
    saleOrder: { findUnique: jest.fn(async () => found), update: jest.fn(async (_: unknown) => ({})) },
    saleOrderLine: { updateMany: jest.fn(async (_: unknown) => ({ count: 1 })) },
    reservation: {
      findMany: jest.fn(async (_: unknown) => [
        { id: 'r1', isPaid: false, status: 'CONFIRMED', deletedAt: null, ...booking, saleOrder: found },
      ]),
      update: jest.fn(async (_: unknown) => ({})),
      updateMany: jest.fn(async (_: unknown) => ({ count: 1 })),
    },
  };
}

describe('paying a room at the till', () => {
  it('marks the booking paid once the whole order is paid', async () => {
    const tx = fakeTx(order({ amountPaid: 30 }));
    await syncRoomPayment(tx as never, [{ saleOrderId: 'o1' }]);
    expect(tx.reservation.update).toHaveBeenCalledWith({ where: { id: 'r1' }, data: { isPaid: true, paidAt: expect.any(Date) } });
  });

  it('leaves a deposit as unpaid', async () => {
    const tx = fakeTx(order({ amountPaid: 10 }));
    await syncRoomPayment(tx as never, [{ saleOrderId: 'o1' }]);
    expect(tx.reservation.update).not.toHaveBeenCalled();
  });

  it('marks it unpaid again after a refund', async () => {
    const tx = fakeTx(order(), { isPaid: true });
    await syncRoomPayment(tx as never, [{ saleOrderId: 'o1' }]);
    expect(tx.reservation.update).toHaveBeenCalledWith({ where: { id: 'r1' }, data: { isPaid: false, paidAt: null } });
    expect(tx.saleOrder.update).not.toHaveBeenCalled();
  });

  it('closes the order of a cancelled booking once it is refunded', async () => {
    const tx = fakeTx(order(), { isPaid: true, status: 'CANCELLED' });
    await syncRoomPayment(tx as never, [{ saleOrderId: 'o1' }]);
    expect(tx.saleOrder.update).toHaveBeenCalledWith({ where: { id: 'o1' }, data: { status: 'CANCELLED' } });
  });

  it('follows the order behind an invoice', async () => {
    const tx = fakeTx(order({ amountPaid: 31 }));
    tx.invoice.findMany.mockResolvedValue([{ saleOrderId: 'o1' }]);
    await syncRoomPayment(tx as never, [{ invoiceId: 'i1' }]);
    expect(tx.reservation.update).toHaveBeenCalled();
  });

  it('asks nothing when the sale has no document', async () => {
    const tx = fakeTx(order());
    await syncRoomPayment(tx as never, [{}]);
    expect(tx.reservation.findMany).not.toHaveBeenCalled();
  });
});

describe('cancelling the order of a booking', () => {
  it('cancels an untouched order', async () => {
    const tx = fakeTx(order());
    await cancelRoomOrder(tx as never, 'o1');
    expect(tx.saleOrder.update).toHaveBeenCalledWith({ where: { id: 'o1' }, data: { status: 'CANCELLED' } });
  });
  it('leaves a paid order for the till to refund', async () => {
    const tx = fakeTx(order({ amountPaid: 30 }));
    await expect(cancelRoomOrder(tx as never, 'o1')).resolves.toEqual({ refundDue: true, credits: [] });
    expect(tx.saleOrder.update).not.toHaveBeenCalled();
  });
  it('refuses while a deposit is held', async () => {
    await expect(cancelRoomOrder(fakeTx(order({ amountPaid: 10 })) as never, 'o1')).rejects.toThrow('Refund the deposit');
  });
  it.each([0, 30])('refuses an order with a posted invoice (%s paid)', async (amountPaid) => {
    const invoiced = order({ amountPaid, invoices: [invoice({ status: 'POSTED', year: 2026, sequence: 7 })] });
    await expect(cancelRoomOrder(fakeTx(invoiced) as never, 'o1')).rejects.toThrow('posted invoice');
  });
});

describe('cancelling a booking put on the client account', () => {
  it('takes the debt off the account: nothing was collected, so nothing is refunded', async () => {
    const tx = fakeTx(order({ amountPaid: 30 }), { isPaid: true }, [debt()]);
    await expect(cancelRoomOrder(tx as never, 'o1')).resolves.toEqual({ refundDue: false, credits: [{ id: 'd1', amount: 30 }] });
    expect(tx.credit.updateMany).toHaveBeenCalledWith({ where: { id: { in: ['d1'] } }, data: { deletedAt: expect.any(Date) } });
    expect(tx.saleOrder.update).toHaveBeenCalledWith({ where: { id: 'o1' }, data: { status: 'CANCELLED', amountPaid: 0 } });
    expect(tx.reservation.updateMany).toHaveBeenCalledWith({ where: { saleOrderId: 'o1' }, data: { isPaid: false, paidAt: null } });
  });

  it('finds the debt when its invoice was put on the account instead', async () => {
    const invoiced = order({ amountPaid: 31, invoices: [invoice({ status: 'CANCELLED', year: 2026, sequence: 7 })] });
    const tx = fakeTx(invoiced, {}, [debt({ amount: 31, description: 'Facture FAC/2026/00007' })]);
    await expect(cancelRoomOrder(tx as never, 'o1')).resolves.toMatchObject({ refundDue: false, credits: [{ id: 'd1' }] });
  });

  it('refuses once the client repaid some of it', async () => {
    const tx = fakeTx(order({ amountPaid: 30 }), {}, [debt({ payments: [{ id: 'p1' }] })]);
    await expect(cancelRoomOrder(tx as never, 'o1')).rejects.toThrow('was repaid');
    expect(tx.credit.updateMany).not.toHaveBeenCalled();
  });

  it('still asks to refund the part collected at the till', async () => {
    const tx = fakeTx(order({ amountPaid: 30 }), {}, [debt({ amount: 20 })]);
    await expect(cancelRoomOrder(tx as never, 'o1')).rejects.toThrow('Refund the deposit');
  });
});

describe('moving a booking', () => {
  it('changes the amount while nothing is paid', async () => {
    const tx = fakeTx(order());
    await expect(updateRoomOrder(tx as never, 'o1', 'Salle 2', 45)).resolves.toEqual({ price: 45, isPaid: false });
    expect(tx.saleOrder.update).toHaveBeenCalledWith({ where: { id: 'o1' }, data: { untaxed: 45, total: 45 } });
  });
  it('keeps the amount once something is paid, and renames the line', async () => {
    const tx = fakeTx(order({ amountPaid: 30 }));
    await expect(updateRoomOrder(tx as never, 'o1', 'Salle 2', 45)).resolves.toEqual({ price: 30, isPaid: true });
    expect(tx.saleOrder.update).not.toHaveBeenCalled();
    expect(tx.saleOrderLine.updateMany).toHaveBeenCalledWith({ where: { saleOrderId: 'o1' }, data: { productName: 'Salle 2' } });
  });

  it('has nothing left to pay at 0 DT, and something again after that', async () => {
    await expect(updateRoomOrder(fakeTx(order()) as never, 'o1', 'Salle 1', 0)).resolves.toEqual({ price: 0, isPaid: true });
    await expect(updateRoomOrder(fakeTx(order({ total: 0 })) as never, 'o1', 'Salle 1', 30)).resolves.toEqual({ price: 30, isPaid: false });
  });

  it('takes no notice of a deleted invoice', async () => {
    const tx = fakeTx(order({ invoices: [invoice({ deletedAt: new Date() })] }));
    await expect(updateRoomOrder(tx as never, 'o1', 'Salle 1', 60)).resolves.toEqual({ price: 60, isPaid: false });
  });

  it('asks to cancel a live invoice before changing the price, never before moving at the same price', async () => {
    const invoiced = order({ invoices: [invoice()] });
    await expect(updateRoomOrder(fakeTx(invoiced) as never, 'o1', 'Salle 1', 60)).rejects.toThrow('Cancel the invoice');
    await expect(updateRoomOrder(fakeTx(invoiced) as never, 'o1', 'Salle 2', 30)).resolves.toEqual({ price: 30, isPaid: false });
  });

  it('refuses when the order was cancelled meanwhile', async () => {
    await expect(updateRoomOrder(fakeTx(order({ status: 'CANCELLED' })) as never, 'o1', 'Salle 1', 30)).rejects.toThrow('changed meanwhile');
  });
});

it('names the room, the day and the hours in Tunis time', () => {
  const name = roomOrderLine('Salle 1', new Date('2026-12-18T13:00:00Z'), new Date('2026-12-18T15:00:00Z'));
  expect(name).toBe('Salle 1, 18 déc., 14:00 à 16:00');
});
