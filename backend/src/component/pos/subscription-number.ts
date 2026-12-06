import { DAY_PASS_NUMBER_BASE, isLibraryDayPass } from './pos.utils';

type SqlClient = {
  $queryRaw<T = unknown>(query: TemplateStringsArray, ...values: unknown[]): Promise<T>;
};

/**
 * Abonnements omit `number` and use Subscription.number's autoincrement (S#####).
 * A pass journalier gets the next DayPass sequence value so it does not advance S#####.
 */
export async function allocateSubscriptionNumber(
  db: SqlClient,
  duration: number,
  unit: string,
): Promise<number | undefined> {
  if (!isLibraryDayPass(duration, unit)) return undefined;
  const rows = await db.$queryRaw<Array<{ n: number }>>`
    SELECT nextval('"DayPass_number_seq"')::int AS n
  `;
  const seq = Number(rows[0]?.n);
  if (!Number.isFinite(seq) || seq < 1) {
    throw new Error('Day pass number sequence failed');
  }
  return DAY_PASS_NUMBER_BASE + seq;
}
