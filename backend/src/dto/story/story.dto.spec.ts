import { describe, expect, it } from '@jest/globals';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { PostCentreStoryDto, PostStoryDto } from './story.dto';

// Fields sent beside a photo arrive as text, and unticked boxes do not arrive at all.
describe('fields sent with a story photo', () => {
  it.each([
    [{}, undefined],
    [{ notify: 'true' }, true],
    [{ notify: 'false' }, false],
    [{ notify: 'yes' }, false],
  ])('reads %j', (body, expected) => {
    const dto = plainToInstance(PostCentreStoryDto, body);
    expect(validateSync(dto)).toEqual([]);
    expect(dto.notify).toBe(expected);
  });

  it('does not notify anyone unless asked', () => {
    const dto = plainToInstance(PostCentreStoryDto, { caption: 'Salle libre', action: 'ROOMS' });
    expect(validateSync(dto)).toEqual([]);
    expect(dto.notify).toBeFalsy();
  });

  it('refuses a text that is too long', () => {
    expect(validateSync(plainToInstance(PostStoryDto, { caption: 'a'.repeat(121) }))).toHaveLength(1);
  });
});
