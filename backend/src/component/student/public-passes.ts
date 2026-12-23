import type { Prisma } from 'src/generated/prisma/client';

/**
 * Passes anyone may see and ask for: sold, not hidden from clients, not a snack or company pack.
 * Formal subscription periods and the day passes named "Abonnement…".
 */
export function publicPassesWhere(): Prisma.PosProductWhereInput {
  return {
    deletedAt: null,
    availableInPos: true,
    visibleToClients: true,
    NOT: { name: { startsWith: 'Pack', mode: 'insensitive' } },
    OR: [
      { subscriptionDuration: { not: null }, subscriptionUnit: { not: null } },
      { name: { startsWith: 'Abonnement', mode: 'insensitive' } },
    ],
  };
}
