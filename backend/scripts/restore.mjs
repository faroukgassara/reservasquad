/**
 * Restores a backup into an EMPTY database, to rehearse or to recover.
 *
 *   RESTORE_DATABASE_URL=postgresql://.../empty_db npm run restore -- /path/to/backups/<date>
 *
 * It refuses a database that already has tables, so it can never overwrite a live one. Copy the
 * "uploads" folder of the backup back to UPLOAD_DIR by hand once the database is checked.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pg } from './pg-tools.mjs';

function fail(message) {
    console.error(message);
    process.exit(1);
}

const folder = process.argv[2] && resolve(process.argv[2]);
const url = process.env.RESTORE_DATABASE_URL;
if (!folder || !url) fail('Usage: RESTORE_DATABASE_URL=<empty database> npm run restore -- <backup folder>');
const dump = join(folder, 'database.dump');
if (!existsSync(dump)) fail(`No database.dump in ${folder}`);

const count = (sql) => Number(pg('psql', ['-tAc', sql], url).trim());
const TABLES = "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'";
try {
    if (count(TABLES) > 0) fail('Refused: the target database is not empty. Create a new, empty one.');
    pg('pg_restore', ['--no-owner', '--no-privileges', '--exit-on-error', `--dbname=${new URL(url.replace(/^postgres(ql)?:/, 'http:')).pathname.slice(1)}`, dump], url);
    console.log(`Restored ${count(TABLES)} tables.`);
    for (const table of ['User', 'CreditClient', 'Credit', 'PosOrder', 'Invoice', 'Reservation', 'DailyIncome']) {
        console.log(`  ${table}: ${count(`SELECT count(*) FROM "${table}"`)} rows`);
    }
    console.log(`Backup was taken: ${JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8')).createdAt}`);
} catch (error) {
    fail(`Restore failed: ${error.message}`);
}
