import { describe, expect, it } from '@jest/globals';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from 'src/common/guards/roles.guard';
import { CreditBackofficeController } from '../credit/credit-backoffice.controller';
import { PosPresenceController } from '../pos/pos-presence.controller';
import { PosSubscriptionController } from '../pos/pos-subscription.controller';
import { StudentAdminController } from './student-admin.controller';

type Controller = new (...args: never[]) => object;

const guard = new RolesGuard(new Reflector());

/** Runs the real RolesGuard on a route, as a request from that role would. */
function allowed(controller: Controller, method: string, role: string): boolean {
  const handler = (controller.prototype as Record<string, unknown>)[method];
  if (typeof handler !== 'function') throw new Error(`${controller.name}.${method} does not exist`);
  const context = {
    getHandler: () => handler,
    getClass: () => controller,
    switchToHttp: () => ({ getRequest: () => ({ user: { role } }) }),
  } as unknown as ExecutionContext;
  try {
    return guard.canActivate(context);
  } catch (error) {
    if (error instanceof ForbiddenException) return false;
    throw error;
  }
}

/** Everything the reception needs to let a student in with a QR code. */
const QR_ROUTES: [Controller, string][] = [
  [CreditBackofficeController, 'listClients'],
  [CreditBackofficeController, 'createClient'],
  [CreditBackofficeController, 'getEspaceQr'],
  [PosSubscriptionController, 'claimPass'],
  [PosSubscriptionController, 'checkInCard'],
  [PosPresenceController, 'today'],
];

const ADMIN_ROUTES: [Controller, string][] = [
  [CreditBackofficeController, 'setClientPassword'],
  [CreditBackofficeController, 'setClientPhoto'],
  [CreditBackofficeController, 'deleteClient'],
  [PosSubscriptionController, 'remove'],
  ...Object.getOwnPropertyNames(StudentAdminController.prototype)
    .filter((name) => name !== 'constructor')
    .map((name): [Controller, string] => [StudentAdminController, name]),
];

describe('student space QR: who can use it', () => {
  it.each(QR_ROUTES)('%p.%s is open to staff and admins only', (controller, method) => {
    expect(allowed(controller, method, 'ADMIN')).toBe(true);
    expect(allowed(controller, method, 'USER')).toBe(true);
    expect(allowed(controller, method, 'STUDENT')).toBe(false);
    expect(allowed(controller, method, 'PROFESSOR')).toBe(false);
  });

  it.each(ADMIN_ROUTES)('%p.%s stays admin-only', (controller, method) => {
    expect(allowed(controller, method, 'ADMIN')).toBe(true);
    for (const role of ['USER', 'STUDENT', 'PROFESSOR']) expect(allowed(controller, method, role)).toBe(false);
  });
});
