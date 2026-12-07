/**
 * Idempotent local mock students for espace QA.
 * Usage (from backend/): npm run seed:espace-students
 */
import * as dotenv from 'dotenv';
dotenv.config();

import { NestFactory } from '@nestjs/core';
import { PrismaService } from 'src/prisma/prisma.service';
import { SeederModule } from 'src/component/seeder/seeder.module';
import { seedEspaceStudents } from 'src/component/seeder/data/espaceStudents.seeder';
import { assertDevDatabase } from './guard-dev-database.mjs';

async function bootstrap() {
  assertDevDatabase(process.env.DATABASE_URL, 'seeding test students');
  const app = await NestFactory.createApplicationContext(SeederModule, {
    logger: ['error', 'warn', 'log'],
  });
  try {
    const prisma = app.get(PrismaService);
    await seedEspaceStudents(prisma);
    // Mark as executed so `npm run seed` does not skip unrelated seeders —
    // and so a fresh DB still records this step after seedAll.
    await prisma.seeder.upsert({
      where: { name: 'espaceStudents' },
      create: { name: 'espaceStudents' },
      update: {},
    });
  } finally {
    await app.close();
  }
}

bootstrap().catch((error) => {
  console.error(error);
  process.exit(1);
});
