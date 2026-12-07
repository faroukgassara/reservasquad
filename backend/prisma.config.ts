import 'dotenv/config';
import { defineConfig } from 'prisma/config';
import { resolveMigrationDatabaseUrl } from './scripts/resolve-migration-database-url.mjs';
import { assertDevDatabase, destructivePrismaCommand } from './scripts/guard-dev-database.mjs';

// `migrate dev`, `migrate reset` and `db push` can wipe data: only on a development database.
const destructive = destructivePrismaCommand();
if (destructive) assertDevDatabase(resolveMigrationDatabaseUrl(), `prisma ${destructive}`);

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: resolveMigrationDatabaseUrl(),
  },
});
