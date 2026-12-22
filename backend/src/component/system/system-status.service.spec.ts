import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { SystemController } from './system.controller';
import { backupDue, SystemStatusService } from './system-status.service';

const NOW = new Date('2026-12-22T10:00:00Z');
const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000);
const stamp = (date: Date) => date.toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);

describe('SystemStatusService', () => {
  let dir: string;
  let env: NodeJS.ProcessEnv;
  const service = (query: () => Promise<unknown> = async () => [1]) => new SystemStatusService({ $queryRaw: query } as never);

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    dir = mkdtempSync(join(tmpdir(), 'backup-spec-'));
    env = { ENVIRONMENT: 'production', FRONT_URL: 'https://app.example.com', SCHEDULED_JOBS: 'on', BACKUP_DIR: dir };
  });
  afterEach(() => {
    jest.restoreAllMocks();
    rmSync(dir, { recursive: true, force: true });
  });

  it('answers 503 when the database is down or silent', async () => {
    expect(await new SystemController(service()).health()).toEqual({ status: 'ok', database: 'up' });
    const down = service(() => Promise.reject(new Error('refused')));
    await expect(new SystemController(down).health()).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(await service(() => new Promise(() => undefined)).databaseAnswers(20)).toBe(false);
  });

  it('reads the newest complete backup, not a half one', async () => {
    for (const name of [stamp(hoursAgo(30)), stamp(hoursAgo(5)), `${stamp(hoursAgo(1))}.partial`, 'notes']) mkdirSync(join(dir, name));
    expect(await service().lastBackupAt(env)).toEqual(hoursAgo(5));
  });

  it('tells the admin what is off on a server', async () => {
    mkdirSync(join(dir, stamp(hoursAgo(5))));
    expect((await service().status(env, NOW)).problems).toEqual([]);
    expect((await service().status({ ...env, SCHEDULED_JOBS: undefined, BACKUP_DIR: undefined }, NOW)).problems).toEqual(['jobsOff', 'backupOff']);
    expect((await service().status(env, new Date(NOW.getTime() + 30 * 3_600_000))).problems).toEqual(['backupLate']);
    expect((await service().status({ ...env, BACKUP_DIR: join(dir, 'missing') }, NOW)).problems).toEqual(['backupLate']);
  });

  it('says nothing on a developer machine', async () => {
    const local = { ENVIRONMENT: 'development', FRONT_URL: 'http://localhost:3000' };
    expect((await service().status(local, NOW)).problems).toEqual([]);
  });

  it('is due at 3 in Tunis, or when one is missing or late', () => {
    const night = new Date('2026-12-22T02:20:00Z');
    expect(backupDue(null, NOW)).toBe(true);
    expect(backupDue(hoursAgo(7), NOW)).toBe(false);
    expect(backupDue(hoursAgo(27), NOW)).toBe(true);
    expect(backupDue(new Date(night.getTime() - 24 * 3_600_000), night)).toBe(true);
    expect(backupDue(new Date(night.getTime() - 3_600_000), night)).toBe(false);
  });

  it('runs one backup at a time, and a failure does not stop the next', async () => {
    const system = service();
    const run = jest.spyOn(system as never as { runBackup: () => Promise<string> }, 'runBackup');
    run.mockRejectedValueOnce(new Error('disk full')).mockResolvedValue('done');
    expect(await system.backupIfDue({ ...env, BACKUP_DIR: undefined }, NOW)).toBe(false);
    expect(run).not.toHaveBeenCalled();
    expect(await system.backupIfDue(env, NOW)).toBe(false);
    expect(await Promise.all([system.backupIfDue(env, NOW), system.backupIfDue(env, NOW)])).toContain(true);
    expect(run).toHaveBeenCalledTimes(2);
  });
});
