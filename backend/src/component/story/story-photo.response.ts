import { Response } from 'express';
import { sendCaughtError } from 'src/common/utils/caught-error.util';

/** Never kept by a cache: a story can be hidden or removed at any moment. */
export async function sendStoryPhoto(res: Response, read: () => Promise<Buffer>) {
  try {
    const photo = await read();
    res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store' });
    return res.send(photo);
  } catch (error: unknown) {
    return sendCaughtError(res, error);
  }
}
