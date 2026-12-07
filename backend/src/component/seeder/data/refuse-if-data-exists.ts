/**
 * The historical imports empty their tables before inserting old CSV data. They are meant for an
 * empty database only: if anything is there, stop before reading or deleting a single row.
 */
export async function refuseIfDataExists(what: string, counts: Promise<number>[]): Promise<void> {
  const total = (await Promise.all(counts)).reduce((sum, count) => sum + count, 0);
  if (total > 0) {
    throw new Error(
      `Import refused: the database already holds ${total} ${what} record(s) and this import would delete them. ` +
        'Run it only on an empty database.',
    );
  }
}
