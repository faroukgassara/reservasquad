/*
 * Tic-Tac-Toe rules for both variants. Classic is a single 3×3 board; Ultimate is
 * nine small boards arranged in a 3×3 grid. A move is always `{ board, cell }`,
 * with `board` fixed at 0 in Classic. Cells and boards are numbered 0–8, row by row.
 */

export type Mark = "X" | "O";
export type Cell = Mark | null;

export const VARIANTS = ["classic", "ultimate"] as const;
export type Variant = (typeof VARIANTS)[number];

export interface Move {
  board: number;
  cell: number;
}

export interface TttState {
  variant: Variant;
  /** One board in Classic, nine in Ultimate; each has 9 cells. */
  boards: Cell[][];
  turn: Mark;
  /** Ultimate only: the board the next move must be played in; `null` means any open board. */
  forcedBoard: number | null;
  lastMove: Move | null;
}

/** A finished board: won by a mark, or full without a winner. `null` while still open. */
export type BoardStatus = Mark | "draw" | null;

/** `winner: null` is a draw. `line` holds the winning cells (Classic) or boards (Ultimate). */
export type Outcome = { winner: Mark; line: readonly number[] } | { winner: null; line: null };

export const LINES: readonly (readonly [number, number, number])[] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function isVariant(value: unknown): value is Variant {
  return VARIANTS.includes(value as Variant);
}

export function otherMark(mark: Mark): Mark {
  return mark === "X" ? "O" : "X";
}

export function createGame(variant: Variant): TttState {
  return {
    variant,
    boards: Array.from({ length: variant === "classic" ? 1 : 9 }, () => Array<Cell>(9).fill(null)),
    turn: "X",
    forcedBoard: null,
    lastMove: null,
  };
}

export function findLine(cells: readonly Cell[]): { mark: Mark; line: readonly number[] } | null {
  for (const line of LINES) {
    const mark = cells[line[0]];
    if (mark && mark === cells[line[1]] && mark === cells[line[2]]) return { mark, line };
  }
  return null;
}

export function getBoardStatus(cells: readonly Cell[]): BoardStatus {
  return findLine(cells)?.mark ?? (cells.every((cell) => cell !== null) ? "draw" : null);
}

/** Drawn small boards count for nobody in Ultimate. */
export function getOutcome(state: TttState): Outcome | null {
  if (state.variant === "classic") {
    const cells = state.boards[0];
    const win = findLine(cells);
    if (win) return { winner: win.mark, line: win.line };
    return cells.every((cell) => cell !== null) ? { winner: null, line: null } : null;
  }

  const statuses = state.boards.map(getBoardStatus);
  const win = findLine(statuses.map((status) => (status === "draw" ? null : status)));
  if (win) return { winner: win.mark, line: win.line };
  return statuses.every((status) => status !== null) ? { winner: null, line: null } : null;
}

/** Boards the player to move may play in; empty once the game is over. */
export function getPlayableBoards(state: TttState): number[] {
  if (getOutcome(state)) return [];
  if (state.forcedBoard !== null) return [state.forcedBoard];
  return state.boards.flatMap((cells, board) => (getBoardStatus(cells) === null ? [board] : []));
}

export function getLegalMoves(state: TttState): Move[] {
  return getPlayableBoards(state).flatMap((board) =>
    state.boards[board].flatMap((cell, index) => (cell === null ? [{ board, cell: index }] : [])),
  );
}

const isIndex = (value: unknown, size: number): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < size;

export function isLegalMove(state: TttState, move: Move): boolean {
  if (!isIndex(move.board, state.boards.length) || !isIndex(move.cell, 9)) return false;
  if (state.boards[move.board][move.cell] !== null) return false;
  return getPlayableBoards(state).includes(move.board);
}

/** Returns the same state object when the move is illegal. */
export function applyMove(state: TttState, move: Move): TttState {
  if (!isLegalMove(state, move)) return state;

  const boards = state.boards.map((cells, index) => {
    if (index !== move.board) return cells;
    const next = [...cells];
    next[move.cell] = state.turn;
    return next;
  });

  // In Ultimate, the cell just played picks the opponent's board, unless that board is finished.
  const target = move.cell;
  const forcedBoard =
    state.variant === "ultimate" && getBoardStatus(boards[target]) === null ? target : null;

  return { ...state, boards, turn: otherMark(state.turn), forcedBoard, lastMove: move };
}

export function countMoves(state: TttState): number {
  return state.boards.reduce((total, cells) => total + cells.filter((cell) => cell !== null).length, 0);
}
