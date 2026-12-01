/*
 * Tiki-Taka-Toe: a 3×3 grid where each square sits at the crossing of a row and a column
 * category (club, nation, league, award or position). You claim a square by naming a
 * player who fits both. With steals on, you may take an opponent's square by naming a
 * different player who also fits. Three in a row wins.
 */
import type { Locale } from "./i18n";
import { findLine, otherMark, type Mark, type Outcome } from "./tic-tac-toe";

export type CategoryType = "league" | "club" | "nation" | "award" | "position";

export interface Category {
  id: string;
  type: CategoryType;
  name: Record<Locale, string>;
}

export interface PlayerRecord {
  id: string;
  name: string;
  aliases?: string[];
  /** Number of Wikipedia languages with an article about the player. */
  popularity: number;
  /** Indexes into `Dataset.categories`. */
  categories: number[];
}

/** Shape of `public/data/tiki-taka-toe.json`, built by `npm run build:players`. */
export interface Dataset {
  generated: string;
  categories: Category[];
  /** Sorted by popularity, most famous first. */
  players: PlayerRecord[];
}

export interface PlayerIndex {
  dataset: Dataset;
  /** Player indexes for each category. */
  members: Set<number>[];
  byId: Map<string, number>;
  /** Normalized names and aliases, each word preceded by a space for prefix search. */
  searchText: string[];
  /** The league category each club plays in, when it can be told from its players. */
  clubLeague: Map<number, number>;
  pairCounts: Map<number, number>;
}

const FOLDED: Record<string, string> = { ø: "o", ł: "l", ß: "ss", æ: "ae", œ: "oe", đ: "d", ı: "i", þ: "th", ð: "d" };

/** Lowercase, accent-free and punctuation-free, so "mbappe" finds "Mbappé". */
export function normalizeName(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[øłßæœđıþð]/g, (char) => FOLDED[char])
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function buildIndex(dataset: Dataset): PlayerIndex {
  const members = dataset.categories.map(() => new Set<number>());
  dataset.players.forEach((player, index) => player.categories.forEach((category) => members[category].add(index)));

  const clubLeague = new Map<number, number>();
  const leagues = dataset.categories.flatMap((category, index) => (category.type === "league" ? [index] : []));
  dataset.categories.forEach((category, club) => {
    if (category.type !== "club") return;
    for (const league of leagues) {
      if (overlap(members[club], members[league]) >= 0.9 * members[club].size) clubLeague.set(club, league);
    }
  });

  return {
    dataset,
    members,
    byId: new Map(dataset.players.map((player, index) => [player.id, index])),
    searchText: dataset.players.map((player) => ` ${normalizeName([player.name, ...(player.aliases ?? [])].join(" "))}`),
    clubLeague,
    pairCounts: new Map(),
  };
}

function overlap(a: Set<number>, b: Set<number>): number {
  const [small, large] = a.size < b.size ? [a, b] : [b, a];
  let count = 0;
  for (const item of small) if (large.has(item)) count++;
  return count;
}

/** Most famous players first; every word typed must start a word of the name or an alias. */
export function searchPlayers(index: PlayerIndex, query: string, limit = 8): number[] {
  const words = normalizeName(query).split(" ").filter(Boolean);
  if (words.length === 0) return [];
  const results: number[] = [];
  for (let player = 0; player < index.searchText.length && results.length < limit; player++) {
    if (words.every((word) => index.searchText[player].includes(` ${word}`))) results.push(player);
  }
  return results;
}

export function countAnswers(index: PlayerIndex, a: number, b: number): number {
  const key = Math.min(a, b) * 10_000 + Math.max(a, b);
  let count = index.pairCounts.get(key);
  if (count === undefined) {
    count = overlap(index.members[a], index.members[b]);
    index.pairCounts.set(key, count);
  }
  return count;
}

/** Players fitting both categories, most famous first. */
export function getAnswers(index: PlayerIndex, a: number, b: number): number[] {
  return [...index.members[a]].filter((player) => index.members[b].has(player)).sort((x, y) => x - y);
}

export interface Grid {
  rows: number[];
  cols: number[];
}

/** Squares with fewer valid players are too obscure to be fun. */
export const MIN_ANSWERS = 3;
const SAME_TYPE_PAIRS = new Set<CategoryType>(["club", "league"]);
const MAX_PER_GRID: Partial<Record<CategoryType, number>> = { league: 1, position: 1, award: 1, nation: 3 };
const TYPE_WEIGHT: Partial<Record<CategoryType, number>> = { league: 5, position: 4, award: 3 };

export function isPlayablePair(index: PlayerIndex, a: number, b: number): boolean {
  if (a === b) return false;
  const { categories } = index.dataset;
  if (categories[a].type === categories[b].type && !SAME_TYPE_PAIRS.has(categories[a].type)) return false;
  const both = countAnswers(index, a, b);
  // Rules out near-certain pairs such as "Arsenal" × "Premier League".
  return both >= MIN_ANSWERS && both < 0.9 * Math.min(index.members[a].size, index.members[b].size);
}

function withinCaps(index: PlayerIndex, picked: number[]): boolean {
  const counts = new Map<CategoryType, number>();
  for (const category of picked) {
    const type = index.dataset.categories[category].type;
    counts.set(type, (counts.get(type) ?? 0) + 1);
  }
  return [...counts].every(([type, count]) => count <= (MAX_PER_GRID[type] ?? 6));
}

function pickWeighted(index: PlayerIndex, pool: number[], count: number, random: () => number): number[] {
  const remaining = [...pool];
  const picked: number[] = [];
  const weight = (category: number) =>
    TYPE_WEIGHT[index.dataset.categories[category].type] ?? Math.sqrt(index.members[category].size);
  while (picked.length < count && remaining.length > 0) {
    let target = random() * remaining.reduce((total, category) => total + weight(category), 0);
    let chosen = remaining.length - 1;
    for (let position = 0; position < remaining.length; position++) {
      target -= weight(remaining[position]);
      if (target <= 0) {
        chosen = position;
        break;
      }
    }
    picked.push(remaining.splice(chosen, 1)[0]);
  }
  return picked;
}

/** "all" mixes every league; a league category id keeps the clubs to that league. */
export type LeagueFilter = "all" | string;

export function getLeagues(index: PlayerIndex): number[] {
  return index.dataset.categories.flatMap((category, position) => (category.type === "league" ? [position] : []));
}

export function generateGrid(index: PlayerIndex, league: LeagueFilter = "all", random: () => number = Math.random): Grid {
  const { categories } = index.dataset;
  const leagueIndex = categories.findIndex((category) => category.id === league);
  const pool = categories
    .map((_, position) => position)
    .filter((category) => {
      if (leagueIndex === -1) return true;
      const type = categories[category].type;
      if (type === "league") return false;
      return type !== "club" || index.clubLeague.get(category) === leagueIndex;
    });
  // In a single-league grid every square involves one of that league's clubs.
  const rowPool = leagueIndex === -1 ? pool : pool.filter((category) => categories[category].type === "club");

  for (let attempt = 0; attempt < 500; attempt++) {
    const cols = pickWeighted(index, pool, 3, random);
    if (cols.length < 3 || !withinCaps(index, cols)) continue;
    const candidates = rowPool.filter((row) => !cols.includes(row) && cols.every((col) => isPlayablePair(index, row, col)));
    const rows = pickWeighted(index, candidates, 3, random);
    if (rows.length < 3 || !withinCaps(index, [...rows, ...cols])) continue;
    return random() < 0.5 || leagueIndex !== -1 ? { rows, cols } : { rows: cols, cols: rows };
  }
  throw new Error("Couldn't build a Tiki-Taka-Toe grid from this data");
}

export function cellCategories(grid: Grid, cell: number): [number, number] {
  return [grid.rows[Math.floor(cell / 3)], grid.cols[cell % 3]];
}

export function fitsCell(index: PlayerIndex, grid: Grid, cell: number, player: number): boolean {
  return cellCategories(grid, cell).every((category) => index.members[category].has(player));
}

export interface Claim {
  mark: Mark;
  playerId: string;
}

export type TikiEvent =
  | { kind: "claimed" | "stolen" | "wrong"; mark: Mark; cell: number; playerId: string }
  | { kind: "skipped"; mark: Mark };

export interface TikiState {
  grid: Grid;
  cells: (Claim | null)[];
  turn: Mark;
  /** Steals left for each player; both 0 when steals are off. */
  steals: Record<Mark, number>;
  /** Turns in a row that ended without claiming a square. */
  idleTurns: number;
  lastEvent: TikiEvent | null;
}

export type TikiAction = { type: "guess"; cell: number; playerId: string } | { type: "skip" };

export const STEALS_PER_PLAYER = 3;
/** Ends a game where neither player can find an answer: three missed turns each. */
export const STALEMATE_TURNS = 6;

export function createTikiGame(grid: Grid, stealsEnabled: boolean): TikiState {
  const steals = stealsEnabled ? STEALS_PER_PLAYER : 0;
  return { grid, cells: Array(9).fill(null), turn: "X", steals: { X: steals, O: steals }, idleTurns: 0, lastEvent: null };
}

export function getTikiOutcome(state: TikiState): Outcome | null {
  const win = findLine(state.cells.map((claim) => claim?.mark ?? null));
  if (win) return { winner: win.mark, line: win.line };
  const full = state.cells.every((claim) => claim !== null);
  if ((full && state.steals.X === 0 && state.steals.O === 0) || state.idleTurns >= STALEMATE_TURNS) {
    return { winner: null, line: null };
  }
  return null;
}

/** Whether the player to move may name a player for this square. */
export function canTarget(state: TikiState, cell: number): boolean {
  if (!Number.isInteger(cell) || cell < 0 || cell > 8 || getTikiOutcome(state)) return false;
  const claim = state.cells[cell];
  return claim === null || (claim.mark !== state.turn && state.steals[state.turn] > 0);
}

/** Returns the same state object when the action isn't allowed. A wrong answer ends the turn. */
export function tikiReducer(state: TikiState, action: TikiAction, index: PlayerIndex): TikiState {
  if (getTikiOutcome(state)) return state;
  const mark = state.turn;
  const next = { ...state, turn: otherMark(mark) };

  if (action.type === "skip") {
    return { ...next, idleTurns: state.idleTurns + 1, lastEvent: { kind: "skipped", mark } };
  }

  const { cell, playerId } = action;
  const player = index.byId.get(playerId);
  if (player === undefined || !canTarget(state, cell)) return state;
  const claim = state.cells[cell];
  if (claim?.playerId === playerId) return state;

  if (!fitsCell(index, state.grid, cell, player)) {
    return { ...next, idleTurns: state.idleTurns + 1, lastEvent: { kind: "wrong", mark, cell, playerId } };
  }

  const cells = [...state.cells];
  cells[cell] = { mark, playerId };
  return {
    ...next,
    cells,
    steals: claim ? { ...state.steals, [mark]: state.steals[mark] - 1 } : state.steals,
    idleTurns: 0,
    lastEvent: { kind: claim ? "stolen" : "claimed", mark, cell, playerId },
  };
}
