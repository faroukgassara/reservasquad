import { describe, expect, it } from '@jest/globals';
import { cleanCaption, cleanJpeg, hidesStory, publicName } from './story.rules';

const segment = (marker: number, body: Buffer) => {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([head, body]);
};
const SOI = Buffer.from([0xff, 0xd8]);
const EOI = Buffer.from([0xff, 0xd9]);
const size = (width: number, height: number) => {
  const body = Buffer.from([8, 0, 0, 0, 0, 1, 1, 0x11, 0]);
  body.writeUInt16BE(height, 1);
  body.writeUInt16BE(width, 3);
  return segment(0xc0, body);
};
const scan = Buffer.concat([segment(0xda, Buffer.from([1, 1, 0, 0, 63, 0])), Buffer.from([0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56])]);
const jpeg = (...extra: Buffer[]) => Buffer.concat([SOI, ...extra, size(1080, 1920), scan, EOI]);

describe('the photo of a story', () => {
  it('loses the place, the phone details and anything hidden after the picture', () => {
    const photo = Buffer.concat([
      jpeg(segment(0xe1, Buffer.from('Exif\0\0GPS 34.74 10.76')), segment(0xfe, Buffer.from('my phone')), segment(0xe2, Buffer.from('MPF\0more'))),
      Buffer.from('trailing video'),
    ]);

    const clean = cleanJpeg(photo);

    expect(clean).toEqual(jpeg());
  });

  it('keeps the colours of the picture', () => {
    const colours = segment(0xe2, Buffer.from('ICC_PROFILE\0\x01\x01data'));
    expect(cleanJpeg(jpeg(colours))).toEqual(jpeg(colours));
  });

  it.each([
    ['another type of file', Buffer.from('<html><script>alert(1)</script>')],
    ['an empty file', Buffer.alloc(0)],
    ['a cut file', jpeg().subarray(0, 30)],
    ['a picture far too large to open', Buffer.concat([SOI, size(30000, 30000), scan, EOI])],
    ['a file with no picture in it', Buffer.concat([SOI, EOI])],
  ])('refuses %s', (_name, file) => {
    expect(() => cleanJpeg(file)).toThrow('This photo cannot be used');
  });
});

describe('story rules', () => {
  it('hides a story at once for someone it shows, otherwise at two reports', () => {
    expect(hidesStory(['SHOWS_ME'])).toBe(true);
    expect(hidesStory(['RUDE'])).toBe(false);
    expect(hidesStory(['RUDE', 'OTHER'])).toBe(true);
    expect(hidesStory([])).toBe(false);
  });

  it('shows a first name and one initial', () => {
    expect(publicName({ firstName: ' Rania ', lastName: 'rezgui' })).toBe('Rania R.');
    expect(publicName({ firstName: 'Rania', lastName: '' })).toBe('Rania');
  });

  it('tidies the text', () => {
    expect(cleanCaption('  Bonne   journée \n\n\n à tous ')).toBe('Bonne journée\nà tous');
    expect(cleanCaption('   ')).toBeNull();
    expect(cleanCaption(undefined)).toBeNull();
  });
});
