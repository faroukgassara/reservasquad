import { ConflictException } from '@nestjs/common';

/**
 * Refuses a permanent deletion that would take records with it. The item stays in the recycle
 * bin, where it is hidden everywhere else.
 */
export function assertNoHistory(what: string, counts: Record<string, number>): void {
  const found = Object.entries(counts)
    .filter(([, count]) => count > 0)
    .map(([name, count]) => `${count} ${name}`);
  if (found.length === 0) return;
  throw new ConflictException(
    `This ${what} cannot be deleted permanently: it has history (${found.join(', ')}). It stays in the recycle bin.`,
  );
}
