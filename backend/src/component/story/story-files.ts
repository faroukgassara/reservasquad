import { NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { join, resolve } from 'node:path';

const FILE_NAME = /^[0-9a-f-]{36}\.jpg$/;
/** A file this young may belong to a story still being saved. */
const FRESH_MS = 3_600_000;

/**
 * Photos of stories, kept apart from the public uploads: no address leads to them, only the
 * routes that check who is asking. On a host that wipes the disk at each deploy, point
 * PRIVATE_UPLOAD_DIR to an attached disk.
 */
export class StoryFiles {
  private readonly folder: string;

  constructor(folder?: string) {
    this.folder = folder ?? join(resolve(process.env.PRIVATE_UPLOAD_DIR || join(process.cwd(), 'private')), 'stories');
  }

  async save(photo: Buffer): Promise<string> {
    await fs.mkdir(this.folder, { recursive: true });
    const name = `${randomUUID()}.jpg`;
    await fs.writeFile(join(this.folder, name), photo);
    return name;
  }

  async read(name: string): Promise<Buffer> {
    try {
      return await fs.readFile(this.pathOf(name));
    } catch {
      throw new NotFoundException('Story not found');
    }
  }

  async remove(name: string): Promise<void> {
    await fs.rm(this.pathOf(name), { force: true });
  }

  /** Files no story uses any more (deleted accounts, a save that failed half-way). */
  async removeOthers(used: Set<string>, now = Date.now()): Promise<void> {
    const names = await fs.readdir(this.folder).catch(() => [] as string[]);
    for (const name of names) {
      if (!FILE_NAME.test(name) || used.has(name)) continue;
      const { mtimeMs } = await fs.stat(this.pathOf(name));
      if (now - mtimeMs > FRESH_MS) await this.remove(name);
    }
  }

  private pathOf(name: string): string {
    if (!FILE_NAME.test(name)) throw new NotFoundException('Story not found');
    return join(this.folder, name);
  }
}
