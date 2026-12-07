import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { SeederService } from './seeder.service';

// Names starting with "mock" may be used inside jest.mock factories.
const mockRan: string[] = [];

jest.mock('./data/superAdmin.seeder', () => ({ seedSuperAdmin: async () => void mockRan.push('superAdmin') }));
jest.mock('./data/posCatalog.seeder', () => ({ seedPosCatalog: async () => void mockRan.push('posCatalog') }));
jest.mock('./data/clients.seeder', () => ({ seedClients: async () => void mockRan.push('clients') }));
jest.mock('./data/posHistory.seeder', () => ({ seedPosHistory: async () => void mockRan.push('posHistory') }));
jest.mock('./data/subscriptions.seeder', () => ({ seedSubscriptions: async () => void mockRan.push('subscriptions') }));
jest.mock('./data/invoices.seeder', () => ({ seedInvoices: async () => void mockRan.push('invoices') }));
jest.mock('./data/espaceStudents.seeder', () => ({ seedEspaceStudents: async () => void mockRan.push('espaceStudents') }));

/** A database with no "already ran" record: a restored or brand new one. */
function serviceOnDatabaseWithoutRecords() {
  const prisma = {
    seeder: {
      findUnique: jest.fn(async () => null),
      create: jest.fn(async () => ({})),
      findMany: jest.fn(async () => []),
    },
  };
  return new SeederService(prisma as unknown as PrismaService, { log: jest.fn(), warn: jest.fn() } as unknown as Logger);
}

describe('SeederService: what a deploy is allowed to do', () => {
  const original = process.env.ALLOW_DATA_IMPORT;
  beforeEach(() => {
    mockRan.length = 0;
    delete process.env.ALLOW_DATA_IMPORT;
  });
  afterEach(() => {
    if (original === undefined) delete process.env.ALLOW_DATA_IMPORT;
    else process.env.ALLOW_DATA_IMPORT = original;
  });

  it('by default only ensures the admin account, even when no seeder has a record', async () => {
    await serviceOnDatabaseWithoutRecords().seedAll();
    expect(mockRan).toEqual(['superAdmin']);
  });

  it('treats anything but "true" as off', async () => {
    for (const value of ['', '1', 'false', 'yes']) {
      mockRan.length = 0;
      process.env.ALLOW_DATA_IMPORT = value;
      await serviceOnDatabaseWithoutRecords().seedAll();
      expect(mockRan).toEqual(['superAdmin']);
    }
  });

  it('runs the data imports only when explicitly switched on', async () => {
    process.env.ALLOW_DATA_IMPORT = 'true';
    await serviceOnDatabaseWithoutRecords().seedAll();
    expect(mockRan).toEqual([
      'superAdmin',
      'posCatalog',
      'clients',
      'posHistory',
      'subscriptions',
      'invoices',
      'espaceStudents',
    ]);
  });

  it('refuses a single import by name when imports are off', async () => {
    await expect(serviceOnDatabaseWithoutRecords().seedOne('posHistory')).rejects.toThrow('ALLOW_DATA_IMPORT');
    expect(mockRan).toEqual([]);
  });
});
