import { describe, expect, it } from '@jest/globals';
import { PATH_METADATA } from '@nestjs/common/constants';
import * as popUps from '../in-app-message/in-app-message.controller';
import { MessageController } from './message.controller';

describe('MessageController', () => {
  // The pop-ups of the student space live at student/messages: sharing that address hides them.
  it('has an address of its own', () => {
    const path = (controller: object) => Reflect.getMetadata(PATH_METADATA, controller) as string;
    expect(Object.values(popUps).map(path)).not.toContain(path(MessageController));
  });
});
