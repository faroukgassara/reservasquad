import { extname } from 'node:path';
import type { Response } from 'express';

const IMAGES = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);

/**
 * Headers for files served from the upload folder. In production they share the app's domain, so
 * a file must never be able to run as a page there:
 * - the browser may not guess another type (nosniff);
 * - images are sandboxed and display normally;
 * - PDFs open in the browser's own viewer (a sandbox would block it);
 * - an image is never changed under the same name, so browsers may keep it for a month;
 * - everything else, including anything uploaded before these rules, is downloaded, never rendered.
 */
export function setUploadHeaders(res: Response, filePath: string): void {
  const extension = extname(filePath).toLowerCase();
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (extension === '.pdf') return;
  res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
  if (IMAGES.has(extension)) res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
  else res.setHeader('Content-Disposition', 'attachment');
}
