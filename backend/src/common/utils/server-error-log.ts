import { Logger } from '@nestjs/common';

const logger = new Logger('ServerError');

/** One log line per failure, with the stack. `where` must not carry query strings (tokens). */
export function logServerError(error: unknown, where?: string): void {
  const detail = error instanceof Error ? error.stack ?? error.message : String(error);
  const code = (error as { code?: unknown } | null)?.code;
  const message = [where, error instanceof Error ? `${error.name}: ${error.message}` : detail, code && `code ${code}`]
    .filter(Boolean)
    .join(' · ');
  logger.error(message, detail);
}
