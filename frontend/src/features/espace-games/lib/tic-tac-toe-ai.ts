import {
  LINES,
  applyMove,
  getBoardStatus,
  getLegalMoves,
  getOutcome,
  otherMark,
  type Cell,
  type Mark,
  type Move,
  type TttState,
} from "./tic-tac-toe";

export const LEVELS = ["easy", "medium", "hard"] as const;
export type Level = (typeof LEVELS)[number];

export function isLevel(value: unknown): value is Level {
  return LEVELS.includes(value as Level);
}

const WIN = 1_000_000;
/** Chance that Medium plays a random move instead of its best one. */
const MEDIUM_BLUNDER_RATE = 0.25;

function pick<T>(items: readonly T[], random: () => number): T {
  return items[Math.floor(random() * items.length)];
}

export function chooseMove(state: TttState, level: Level, random: () => number = Math.random): Move | null {
  const moves = getLegalMoves(state);
  if (moves.length === 0) return null;
  if (level === "easy" || (level === "medium" && random() < MEDIUM_BLUNDER_RATE)) return pick(moves, random);

  const scoreMove =
    level === "hard" && state.variant === "classic"
      ? (move: Move) => -solveClassic(applyMove(state, move))
      : (move: Move) => -negamax(applyMove(state, move), searchDepth(level, moves.length) - 1, -Infinity, Infinity);

  let best = -Infinity;
  let bestMoves: Move[] = [];
  for (const move of moves) {
    const score = scoreMove(move);
    if (score > best) {
      best = score;
      bestMoves = [move];
    } else if (score === best) {
      bestMoves.push(move);
    }
  }
  return pick(bestMoves, random);
}

/** Searching deeper is only affordable when few moves are available. */
function searchDepth(level: Level, moveCount: number): number {
  if (level !== "hard") return 2;
  if (moveCount <= 9) return 5;
  if (moveCount <= 30) return 4;
  return 3;
}

const classicCache = new Map<string, number>();

/** Exact game value for the player to move in Classic; faster wins score higher. */
function solveClassic(state: TttState): number {
  const key = state.boards[0].map((cell) => cell ?? "-").join("") + state.turn;
  const cached = classicCache.get(key);
  if (cached !== undefined) return cached;

  const outcome = getOutcome(state);
  let value: number;
  if (outcome) {
    const emptyCells = state.boards[0].filter((cell) => cell === null).length;
    // The winner is always the player who just moved.
    value = outcome.winner === null ? 0 : -(10 + emptyCells);
  } else {
    value = Math.max(...getLegalMoves(state).map((move) => -solveClassic(applyMove(state, move))));
  }
  classicCache.set(key, value);
  return value;
}

/** Alpha-beta search; scores are from the perspective of the player to move. */
function negamax(state: TttState, depth: number, alpha: number, beta: number): number {
  const outcome = getOutcome(state);
  if (outcome) return outcome.winner === null ? 0 : -(WIN + depth);
  if (depth <= 0) return evaluate(state, state.turn);

  let best = -Infinity;
  for (const move of getLegalMoves(state)) {
    const score = -negamax(applyMove(state, move), depth - 1, -beta, -alpha);
    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  return best;
}

/** Rewards lines that are still open for `mark` and penalizes the opponent's. */
function linePotential(cells: readonly (Cell | "draw")[], mark: Mark): number {
  const opponent = otherMark(mark);
  let score = 0;
  for (const line of LINES) {
    let mine = 0;
    let theirs = 0;
    let blocked = false;
    for (const index of line) {
      const cell = cells[index];
      if (cell === mark) mine++;
      else if (cell === opponent) theirs++;
      else if (cell === "draw") blocked = true;
    }
    if (blocked || (mine > 0 && theirs > 0)) continue;
    if (mine === 2) score += 8;
    else if (mine === 1) score += 1;
    if (theirs === 2) score -= 8;
    else if (theirs === 1) score -= 1;
  }
  return score;
}

const BOARD_WEIGHTS = [1.2, 1, 1.2, 1, 1.5, 1, 1.2, 1, 1.2];

export function evaluate(state: TttState, mark: Mark): number {
  if (state.variant === "classic") return linePotential(state.boards[0], mark);

  const statuses = state.boards.map(getBoardStatus);
  let score = linePotential(statuses, mark) * 40;
  statuses.forEach((status, board) => {
    const weight = BOARD_WEIGHTS[board];
    if (status === mark) score += 100 * weight;
    else if (status === otherMark(mark)) score -= 100 * weight;
    else if (status === null) score += linePotential(state.boards[board], mark) * weight;
  });
  return score;
}
