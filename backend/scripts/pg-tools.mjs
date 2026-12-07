import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

/**
 * Runs pg_dump / pg_restore / psql. The connection is passed through PG* variables so the
 * password never appears in the process list. Set PG_BIN if the tools are not on the PATH.
 */
export function pgEnv(url) {
    const u = new URL(url.replace(/^postgres(ql)?:\/\//, 'http://'));
    return {
        ...process.env,
        PGHOST: u.hostname,
        PGPORT: u.port || '5432',
        PGUSER: decodeURIComponent(u.username),
        PGPASSWORD: decodeURIComponent(u.password),
        PGDATABASE: u.pathname.slice(1),
        PGSSLMODE: u.searchParams.get('sslmode') ?? (u.hostname === '127.0.0.1' || u.hostname === 'localhost' ? 'disable' : 'require'),
    };
}

export function pg(tool, args, url) {
    const command = process.env.PG_BIN ? join(process.env.PG_BIN, tool) : tool;
    const result = spawnSync(command, args, { env: pgEnv(url), encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
    if (result.error) throw new Error(`${tool} could not start (${result.error.message}). Install PostgreSQL tools or set PG_BIN.`);
    if (result.status !== 0) throw new Error(`${tool} failed:\n${result.stderr}`);
    return result.stdout;
}
