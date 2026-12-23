/** The same days of the month, some months earlier: 1 to 23 December, one year back. A shorter month stops at its end. */
export function periodBefore(until: Date, months: number): { from: Date; until: Date } {
  const from = new Date(Date.UTC(until.getUTCFullYear(), until.getUTCMonth() - months, 1));
  const lastDay = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 0)).getUTCDate();
  const end = new Date(from);
  end.setUTCDate(Math.min(until.getUTCDate(), lastDay));
  return { from, until: end };
}
