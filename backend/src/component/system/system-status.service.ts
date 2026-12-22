import { execFile } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import { isLocalDevelopment } from 'src/common/http/api-protection';
import { scheduledJobsEnabled } from 'src/common/env/scheduled-jobs';
import { PrismaService } from 'src/prisma/prisma.service';
import { tunisDayRange } from '../student/tunis-time';

const HOUR_MS = 60 * 60 * 1000;
/** One a day, with two hours of slack before the admin is told. */
const LATE_AFTER_MS = 26 * HOUR_MS;
const BACKUP_HOUR = 3;
const DATABASE_TIMEOUT_MS = 3000;
const BACKUP_TIMEOUT_MS = 30 * 60 * 1000;
/** Folder names written by scripts/backup.mjs once a backup is complete, in UTC. */
const STAMP = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})$/;

export type SystemProblem = 'jobsOff' | 'backupOff' | 'backupLate';

export interface SystemStatus {
  problems: SystemProblem[];
  lastBackupAt: string | null;
}

/** Every night at 3 in Tunis, whatever the hour of the last one; a missed or failed one at the next check. */
export function backupDue(last: Date | null, now = new Date()): boolean {
  const toThree = BACKUP_HOUR * HOUR_MS;
  const lastThree = tunisDayRange(new Date(now.getTime() - toThree)).start.getTime() + toThree;
  return !last || last.getTime() < lastThree;
}

@Injectable()
export class SystemStatusService {
  private readonly logger = new Logger(SystemStatusService.name);
  private backupRunning = false;

  constructor(private readonly prisma: PrismaService) {}

  async databaseAnswers(timeoutMs = DATABASE_TIMEOUT_MS): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        this.prisma.$queryRaw`SELECT 1`,
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('no answer in time')), timeoutMs);
        }),
      ]);
      return true;
    } catch (error: unknown) {
      this.logger.error(`Database check failed: ${error instanceof Error ? error.message : String(error)}`);
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  async lastBackupAt(env: NodeJS.ProcessEnv = process.env): Promise<Date | null> {
    const names = env.BACKUP_DIR ? await readdir(resolve(env.BACKUP_DIR)).catch(() => []) : [];
    const newest = names.filter((name) => STAMP.test(name)).sort().at(-1);
    return newest ? new Date(newest.replace(STAMP, '$1-$2-$3T$4:$5:$6Z')) : null;
  }

  /** What an admin must fix on the server. Nothing on a developer's machine, where all of it is normally off. */
  async status(env: NodeJS.ProcessEnv = process.env, now = new Date()): Promise<SystemStatus> {
    if (isLocalDevelopment(env)) return { problems: [], lastBackupAt: null };
    const problems: SystemProblem[] = [];
    if (!scheduledJobsEnabled(env)) problems.push('jobsOff');
    const last = await this.lastBackupAt(env);
    if (!env.BACKUP_DIR) problems.push('backupOff');
    else if (!last || now.getTime() - last.getTime() > LATE_AFTER_MS) problems.push('backupLate');
    return { problems, lastBackupAt: last?.toISOString() ?? null };
  }

  /** In its own process: a long dump never slows the till down. */
  async backupIfDue(env: NodeJS.ProcessEnv = process.env, now = new Date()): Promise<boolean> {
    if (!env.BACKUP_DIR || this.backupRunning) return false;
    this.backupRunning = true;
    try {
      if (!backupDue(await this.lastBackupAt(env), now)) return false;
      this.logger.log(await this.runBackup());
      return true;
    } catch (error: unknown) {
      this.logger.error(`Backup failed, next try in an hour: ${error instanceof Error ? error.message : String(error)}`);
      return false;
    } finally {
      this.backupRunning = false;
    }
  }

  protected runBackup(): Promise<string> {
    // The backend folder, from src/ as from dist/, whatever folder the server was started in.
    const root = resolve(__dirname, '..', '..', '..');
    return new Promise((done, reject) => {
      execFile(
        process.execPath,
        [join(root, 'scripts', 'backup.mjs')],
        { cwd: root, timeout: BACKUP_TIMEOUT_MS },
        (error, stdout, stderr) => (error ? reject(new Error(stderr.trim() || error.message)) : done(stdout.trim())),
      );
    });
  }
}
