import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { seedSuperAdmin } from './data/superAdmin.seeder';
import { seedPosCatalog } from './data/posCatalog.seeder';
import { seedClients } from './data/clients.seeder';
import { seedPosHistory } from './data/posHistory.seeder';
import { seedSubscriptions } from './data/subscriptions.seeder';
import { seedInvoices } from './data/invoices.seeder';
import { seedEspaceStudents } from './data/espaceStudents.seeder';

/** The only seeder a deployment needs: it makes sure the admin account exists. */
const ADMIN_SEEDER = 'superAdmin';

/**
 * Every other seeder imports or overwrites business data (customers, prices, sales history, demo
 * students). They run only when someone sets ALLOW_DATA_IMPORT=true on purpose, never by default.
 */
function mayRun(name: string): boolean {
  return name === ADMIN_SEEDER || process.env.ALLOW_DATA_IMPORT === 'true';
}

@Injectable()
export class SeederService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: Logger = new Logger(SeederService.name),
  ) { }

  private readonly seeders = [
    { name: 'superAdmin', fn: seedSuperAdmin },
    { name: 'posCatalog', fn: seedPosCatalog },
    { name: 'clients', fn: seedClients },
    { name: 'posHistory', fn: seedPosHistory },
    { name: 'subscriptions', fn: seedSubscriptions },
    { name: 'invoices', fn: seedInvoices },
    { name: 'espaceStudents', fn: seedEspaceStudents },
  ];

  async seedAll() {
    for (const s of this.seeders) {
      if (!mayRun(s.name)) continue;
      const exists = await this.prisma.seeder.findUnique({ where: { name: s.name } });
      if (!exists) {
        await s.fn(this.prisma);
        await this.prisma.seeder.create({ data: { name: s.name } });
        this.logger.log(`Seeder "${s.name}" executed successfully`);
      }
    }
    return { status: 'done' };
  }

  async seedOne(name: string) {
    const found = this.seeders.find((s) => s.name === name);
    if (!found) throw new Error(`Seeder "${name}" not found`);
    if (!mayRun(name)) {
      throw new Error(`Seeder "${name}" imports business data: set ALLOW_DATA_IMPORT=true to run it`);
    }
    const exists = await this.prisma.seeder.findUnique({ where: { name } });
    if (!exists) {
      await found.fn(this.prisma);
      await this.prisma.seeder.create({ data: { name } });
    }
    return { status: 'done', seeder: name };
  }

  async list() {
    return this.prisma.seeder.findMany();
  }
}
