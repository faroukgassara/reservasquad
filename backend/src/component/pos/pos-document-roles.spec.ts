import { describe, expect, it } from '@jest/globals';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from 'src/common/decorator/roles.decorator';
import { PosInvoiceController } from './pos-invoice.controller';
import { PosSaleOrderController } from './pos-sale-order.controller';

/** The roles the RolesGuard applies: the method's own @Roles, else the controller's. */
function rolesFor(controller: new (...args: never[]) => object, method: string): string[] {
  const handler = (controller.prototype as Record<string, unknown>)[method] as () => void;
  return new Reflector().getAllAndOverride<string[]>(ROLES_KEY, [handler, controller]) ?? [];
}

describe('POS documents: what cashiers (USER) can do at the register', () => {
  it('cashiers can list payable sale orders, open one, hand over a reward order, and cancel an order', () => {
    for (const method of ['list', 'getOne', 'handOver', 'cancel']) {
      expect(rolesFor(PosSaleOrderController, method)).toEqual(expect.arrayContaining(['ADMIN', 'USER']));
    }
  });

  it('cashiers can list payable invoices', () => {
    expect(rolesFor(PosInvoiceController, 'list')).toEqual(expect.arrayContaining(['ADMIN', 'USER']));
  });

  it('everything else on sale orders and invoices stays admin-only', () => {
    const saleOrderAdmin = ['create', 'listDeleted', 'update', 'send', 'confirm', 'createInvoice', 'remove', 'restore', 'hardDelete'];
    const invoiceAdmin = ['create', 'deletePayment', 'listDeleted', 'getOne', 'update', 'post', 'resetToDraft', 'cancel', 'creditNote', 'restore', 'hardRemove', 'remove'];
    for (const method of saleOrderAdmin) expect(rolesFor(PosSaleOrderController, method)).toEqual(['ADMIN']);
    for (const method of invoiceAdmin) expect(rolesFor(PosInvoiceController, method)).toEqual(['ADMIN']);
  });
});
