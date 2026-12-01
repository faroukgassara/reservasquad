import { DEFAULT_LOCALE, isLocale, type Locale } from "./i18n";
import { EMPTY_STATS_BY_LENGTH, parseStatsByLength, type StatsByLength } from "./stats";
import { createPersistentStore } from "./storage";
import { EMPTY_TTT_STATS_BY_KEY, parseTttStats, type TttStatsByKey } from "./tic-tac-toe-stats";

export type Theme = "light" | "dark";

export const STORAGE_KEYS = {
  theme: "vache-toro:theme",
  locale: "vache-toro:locale",
  stats: "vache-toro:stats",
  tttStats: "vache-toro:ttt-stats",
} as const;

/** `null` means "follow the system preference". */
export const themeStore = createPersistentStore<Theme | null>(STORAGE_KEYS.theme, null, (value) =>
  value === "light" || value === "dark" ? value : null,
);

export const localeStore = createPersistentStore<Locale>(STORAGE_KEYS.locale, DEFAULT_LOCALE, (value) =>
  isLocale(value) ? value : DEFAULT_LOCALE,
);

export const statsStore = createPersistentStore<StatsByLength>(
  STORAGE_KEYS.stats,
  EMPTY_STATS_BY_LENGTH,
  parseStatsByLength,
);

export const tttStatsStore = createPersistentStore<TttStatsByKey>(
  STORAGE_KEYS.tttStats,
  EMPTY_TTT_STATS_BY_KEY,
  parseTttStats,
);
