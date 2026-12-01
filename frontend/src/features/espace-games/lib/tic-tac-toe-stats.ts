import { LEVELS, type Level } from "./tic-tac-toe-ai";
import { VARIANTS, type Variant } from "./tic-tac-toe";

export type SoloResult = "win" | "loss" | "draw";

export interface TttStats {
  played: number;
  wins: number;
  losses: number;
  draws: number;
}

export type StatsKey = `${Variant}-${Level}`;
export type TttStatsByKey = Record<StatsKey, TttStats>;

export const EMPTY_TTT_STATS: TttStats = { played: 0, wins: 0, losses: 0, draws: 0 };

const KEYS = VARIANTS.flatMap((variant) => LEVELS.map((level) => `${variant}-${level}` as StatsKey));

export const EMPTY_TTT_STATS_BY_KEY = Object.fromEntries(KEYS.map((key) => [key, EMPTY_TTT_STATS])) as TttStatsByKey;

export function statsKey(variant: Variant, level: Level): StatsKey {
  return `${variant}-${level}`;
}

export function recordResult(stats: TttStats, result: SoloResult): TttStats {
  return {
    played: stats.played + 1,
    wins: stats.wins + (result === "win" ? 1 : 0),
    losses: stats.losses + (result === "loss" ? 1 : 0),
    draws: stats.draws + (result === "draw" ? 1 : 0),
  };
}

const isCount = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0;

function parseStats(value: unknown): TttStats {
  if (typeof value !== "object" || value === null) return EMPTY_TTT_STATS;
  const { played, wins, losses, draws } = value as Record<string, unknown>;
  if (!isCount(played) || !isCount(wins) || !isCount(losses) || !isCount(draws)) return EMPTY_TTT_STATS;
  if (wins + losses + draws !== played) return EMPTY_TTT_STATS;
  return { played, wins, losses, draws };
}

/** Accepts anything read from storage; invalid entries fall back to empty stats. */
export function parseTttStats(value: unknown): TttStatsByKey {
  const record = typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
  return Object.fromEntries(KEYS.map((key) => [key, parseStats(record[key])])) as TttStatsByKey;
}
