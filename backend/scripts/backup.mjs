/**
 * Backs up the database and the uploaded files into a new dated folder.
 *
 *   BACKUP_DIR=/path/on/another/disk npm run backup
 *
 * BACKUP_DIR should be somewhere that survives losing this server. The folder holds customer
 * data: keep it private. Older backups beyond BACKUP_KEEP (30) are removed.
 */
import 'dotenv/config';
import { cpSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { pg } from './pg-tools.mjs';
import { resolveMigrationDatabaseUrl } from './resolve-migration-database-url.mjs';

const STAMP = /^\d{8}-\d{6}$/;

function fail(message) {
    console.error(message);
    process.exit(1);
}

const root = process.env.BACKUP_DIR && resolve(process.env.BACKUP_DIR);
if (!root) fail('Set BACKUP_DIR to a folder outside this project (ideally another disk or a synced folder).');
const fromProject = relative(resolve('..'), root);
if (!fromProject.startsWith('..') && !isAbsolute(fromProject)) fail('BACKUP_DIR must be outside the project folder.');
const uploads = process.env.UPLOAD_DIR ? resolve(process.env.UPLOAD_DIR) : resolve('public');
const url = process.env.BACKUP_DATABASE_URL || resolveMigrationDatabaseUrl();
const keep = Number(process.env.BACKUP_KEEP) || 30;

const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
// Written under a temporary name, renamed when complete: a half backup never looks like a backup.
const partial = join(root, `${stamp}.partial`);
mkdirSync(partial, { recursive: true });

try {
    const dump = join(partial, 'database.dump');
    pg('pg_dump', ['--format=custom', '--no-owner', '--no-privileges', `--file=${dump}`], url);
    const tables = pg('pg_restore', ['--list', dump], url).split('\n').filter((line) => line.includes(' TABLE DATA ')).length;
    if (tables === 0) throw new Error('The dump contains no table data');

    let files = 0;
    if (existsSync(uploads)) {
        cpSync(uploads, join(partial, 'uploads'), { recursive: true });
        files = readdirSync(join(partial, 'uploads'), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).length;
    }
    const manifest = { createdAt: new Date().toISOString(), tables, databaseBytes: statSync(dump).size, uploadedFiles: files };
    writeFileSync(join(partial, 'manifest.json'), JSON.stringify(manifest, null, 2));
    renameSync(partial, join(root, stamp));
    console.log(`Backup ${join(root, stamp)}: ${tables} tables (${manifest.databaseBytes} bytes), ${files} files`);
    if (files === 0) console.warn(`Warning: no uploaded files found in ${uploads}. Check UPLOAD_DIR.`);
} catch (error) {
    rmSync(partial, { recursive: true, force: true });
    fail(`Backup failed: ${error.message}`);
}

const old = readdirSync(root).filter((name) => STAMP.test(name)).sort().slice(0, -keep);
for (const name of old) rmSync(join(root, name), { recursive: true, force: true });
if (old.length) console.log(`Removed ${old.length} old backup(s), kept ${keep}.`);
