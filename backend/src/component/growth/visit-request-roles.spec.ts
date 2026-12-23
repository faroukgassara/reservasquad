import { describe, expect, it } from '@jest/globals';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from 'src/common/decorator/roles.decorator';
import { VisitRequestController } from './visit-request.controller';

describe('who answers the visit requests', () => {
  it('is the admin: the page is in the settings', () => {
    const { list, waiting, setStatus } = VisitRequestController.prototype;
    for (const handler of [list, waiting, setStatus]) {
      expect(new Reflector().getAllAndOverride(ROLES_KEY, [handler, VisitRequestController])).toEqual(['ADMIN']);
    }
  });
});
