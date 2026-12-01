import { SECRET_LENGTHS, type SecretLength } from "./game";

export interface Stats {
  played: number;
  wins: number;
  /** Lowest score (attempts + hint penalties) among won games. */
  bestScore: number | null;
  /** Sum of attempts across won games, used for the average. */
  totalWinAttempts: number;
}

export type StatsByLength = Record<SecretLength, Stats>;

export interface GameOutcome {
  won: boolean;
  attempts: number;
  score: number;
}

export const EMPTY_STATS: Stats = { played: 0, wins: 0, bestScore: null, totalWinAttempts: 0 };

export const EMPTY_STATS_BY_LENGTH: StatsByLength = { 3: EMPTY_STATS, 4: EMPTY_STATS, 5: EMPTY_STATS };

export function recordOutcome(stats: Stats, outcome: GameOutcome): Stats {
  if (!outcome.won) return { ...stats, played: stats.played + 1 };
  return {
    played: stats.played + 1,
    wins: stats.wins + 1,
    bestScore: stats.bestScore === null ? outcome.score : Math.min(stats.bestScore, outcome.score),
    totalWinAttempts: stats.totalWinAttempts + outcome.attempts,
  };
}

export function averageAttempts(stats: Stats): number | null {
  return stats.wins === 0 ? null : stats.totalWinAttempts / stats.wins;
}

function isCount(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0;
}

function parseStats(value: unknown): Stats {
  if (typeof value !== "object" || value === null) return EMPTY_STATS;
  const { played, wins, bestScore, totalWinAttempts } = value as Record<string, unknown>;
  if (!isCount(played) || !isCount(wins) || !isCount(totalWinAttempts) || wins > played) {
    return EMPTY_STATS;
  }
  return { played, wins, bestScore: isCount(bestScore) ? bestScore : null, totalWinAttempts };
}

/** Tolerates missing or corrupted data by falling back to empty stats per difficulty. */
export function parseStatsByLength(value: unknown): StatsByLength {
  const source = typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
  return Object.fromEntries(
    SECRET_LENGTHS.map((length) => [length, parseStats(source[length])]),
  ) as StatsByLength;
}
