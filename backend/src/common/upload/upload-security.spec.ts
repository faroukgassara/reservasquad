import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import * as express from 'express';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Response } from 'express';
import { FileUploadService } from '../common-services/file-upload.service';
import { assertSafeUpload, validateImgOnly, validateNewsletterMedia } from '../validators/file.validator';
import { setUploadHeaders } from './upload-headers';

const bytes = (...values: number[]) => Buffer.from(values);
const PNG = Buffer.concat([bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a), Buffer.alloc(8)]);
const JPG = Buffer.concat([bytes(0xff, 0xd8, 0xff, 0xe0), Buffer.alloc(8)]);
const GIF = Buffer.from('GIF89a______');
const WEBP = Buffer.from('RIFF\0\0\0\0WEBPVP8 ');
const PDF = Buffer.from('%PDF-1.7\n');
const ZIP = Buffer.concat([bytes(0x50, 0x4b, 0x03, 0x04), Buffer.alloc(8)]);
const OLE = Buffer.concat([bytes(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1), Buffer.alloc(8)]);
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
const HTML = Buffer.from('<!doctype html><script>alert(1)</script>');

const file = (originalname: string, buffer: Buffer, mimetype = 'application/octet-stream') =>
  ({ originalname, buffer, mimetype, size: buffer.length }) as Express.Multer.File;

type Filter = NonNullable<typeof validateImgOnly.fileFilter>;
function filterResult(filter: Filter, originalname: string, mimetype: string) {
  const callback = jest.fn<(error: Error | null, accept: boolean) => void>();
  filter({} as never, { originalname, mimetype } as Express.Multer.File, callback);
  return callback.mock.calls[0];
}

describe('assertSafeUpload: the contents must be what the name says', () => {
  it.each([
    ['photo.png', PNG],
    ['photo.JPG', JPG],
    ['photo.jpeg', JPG],
    ['anim.gif', GIF],
    ['banner.webp', WEBP],
    ['doc.pdf', PDF],
    ['sheet.xlsx', ZIP],
    ['letter.docx', ZIP],
    ['archive.zip', ZIP],
    ['old.doc', OLE],
    ['notes.txt', Buffer.from('Bonjour')],
  ])('accepts a real %s', (name, buffer) => {
    expect(() => assertSafeUpload(file(name, buffer))).not.toThrow();
  });

  it.each([
    ['an SVG', 'logo.svg', SVG],
    ['an HTML page', 'page.html', HTML],
    ['a script renamed .png', 'avatar.png', SVG],
    ['a web page renamed .jpg', 'avatar.jpg', HTML],
    ['a web page renamed .pdf', 'invoice.pdf', HTML],
    ['a binary file renamed .txt', 'notes.txt', PNG],
    ['a file without an extension', 'avatar', PNG],
    ['an empty file', 'empty.png', Buffer.alloc(0)],
  ])('refuses %s', (_label, name, buffer) => {
    expect(() => assertSafeUpload(file(name, buffer))).toThrow(BadRequestException);
  });
});

describe('upload filters', () => {
  it('image uploads refuse SVG', () => {
    const [error, accepted] = filterResult(validateImgOnly.fileFilter!, 'logo.svg', 'image/svg+xml');
    expect(error).toBeInstanceOf(BadRequestException);
    expect(accepted).toBe(false);
  });

  it('newsletter uploads accept what the editor offers and refuse web pages and SVG', () => {
    const ok = filterResult(validateNewsletterMedia.fileFilter!, 'menu.pdf', 'application/pdf');
    expect(ok).toEqual([null, true]);
    for (const [name, type] of [
      ['page.html', 'text/html'],
      ['logo.svg', 'image/svg+xml'],
      ['app.js', 'text/javascript'],
    ]) {
      expect(filterResult(validateNewsletterMedia.fileFilter!, name, type)[1]).toBe(false);
    }
  });
});

describe('FileUploadService.upload', () => {
  const previous = process.env.UPLOAD_DIR;
  let root: string;
  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'upload-test-'));
    process.env.UPLOAD_DIR = root;
  });
  afterAll(() => {
    if (previous === undefined) delete process.env.UPLOAD_DIR;
    else process.env.UPLOAD_DIR = previous;
    rmSync(root, { recursive: true, force: true });
  });

  it('writes nothing when the contents do not match', async () => {
    await expect(new FileUploadService().upload('avatars', file('me.png', SVG, 'image/png'))).rejects.toThrow(
      BadRequestException,
    );
    expect(readdirSync(root)).toEqual([]);
  });

  it('stores a real image under a random name', async () => {
    const stored = await new FileUploadService().upload('avatars', file('Me.PNG', PNG, 'image/png'));
    expect(stored).toMatch(/^avatars\/[0-9a-f-]{36}\.png$/);
  });
});

describe('setUploadHeaders: how uploaded files are served', () => {
  function headersFor(path: string) {
    const headers: Record<string, string> = {};
    setUploadHeaders({ setHeader: (k: string, v: string) => void (headers[k] = v) } as unknown as Response, path);
    return headers;
  }

  it('images: no type guessing, sandboxed, shown normally', () => {
    const headers = headersFor('/uploads/avatars/a.png');
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['Content-Security-Policy']).toContain('sandbox');
    expect(headers['Content-Disposition']).toBeUndefined();
  });

  it('images are kept by the browser (a new photo gets a new name); other files are not', () => {
    expect(headersFor('/uploads/avatars/a.png')['Cache-Control']).toBe('public, max-age=2592000, immutable');
    expect(headersFor('/uploads/newsletter/a.pdf')['Cache-Control']).toBeUndefined();
    expect(headersFor('/uploads/old.svg')['Cache-Control']).toBeUndefined();
  });

  it('PDF: opens in the browser (a sandbox would block its viewer)', () => {
    const headers = headersFor('/uploads/newsletter/a.pdf');
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['Content-Disposition']).toBeUndefined();
    expect(headers['Content-Security-Policy']).toBeUndefined();
  });

  it('anything else, including SVG or HTML already on disk, is downloaded, never rendered', () => {
    for (const path of ['/u/old.svg', '/u/old.html', '/u/a.docx', '/u/a.zip', '/u/noextension']) {
      const headers = headersFor(path);
      expect(headers['Content-Disposition']).toBe('attachment');
      expect(headers['Content-Security-Policy']).toContain('sandbox');
      expect(headers['X-Content-Type-Options']).toBe('nosniff');
    }
  });
});

describe('uploads served over HTTP, as main.ts serves them', () => {
  it('sends the protective headers with the real files', async () => {
    const root = mkdtempSync(join(tmpdir(), 'upload-http-'));
    writeFileSync(join(root, 'a.png'), PNG);
    writeFileSync(join(root, 'old.svg'), SVG);
    writeFileSync(join(root, 'a.pdf'), PDF);
    const app = express();
    app.use(express.static(root, { setHeaders: setUploadHeaders }));
    const server = app.listen(0);
    try {
      const { port } = server.address() as AddressInfo;
      const get = (name: string) => fetch(`http://127.0.0.1:${port}/${name}`);

      const png = await get('a.png');
      expect(png.headers.get('content-type')).toBe('image/png');
      expect(png.headers.get('x-content-type-options')).toBe('nosniff');
      expect(png.headers.get('content-security-policy')).toContain('sandbox');
      expect(png.headers.get('content-disposition')).toBeNull();
      expect(png.headers.get('cache-control')).toBe('public, max-age=2592000, immutable');

      const svg = await get('old.svg');
      expect(svg.headers.get('content-disposition')).toBe('attachment');
      expect(svg.headers.get('content-security-policy')).toContain('sandbox');

      const pdf = await get('a.pdf');
      expect(pdf.headers.get('content-type')).toBe('application/pdf');
      expect(pdf.headers.get('content-disposition')).toBeNull();
    } finally {
      server.close();
      rmSync(root, { recursive: true, force: true });
    }
  });
});
