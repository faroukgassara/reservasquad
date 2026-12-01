import type { Player } from "./room";
import { otherMark, type Mark } from "./tic-tac-toe";
import {
  createTikiGame,
  getTikiOutcome,
  tikiReducer,
  type Grid,
  type PlayerIndex,
  type TikiAction,
  type TikiState,
} from "./tiki-taka-toe";

/*
 * 1v1 Tiki-Taka-Toe. The host builds each grid and sends its category ids; both
 * devices check every answer against the same player data, so a tampered client
 * can't claim a square with a player who doesn't fit.
 */

export type TikiMessage =
  | { type: "config"; round: number; rows: string[]; cols: string[]; steals: boolean; hostMark: Mark }
  | { type: "action"; action: TikiAction }
  | { type: "rematch" };

const isMark = (value: unknown): value is Mark => value === "X" || value === "O";
const isIds = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length === 3 && value.every((id) => typeof id === "string" && id.length <= 20);

function parseAction(value: unknown): TikiAction | null {
  if (typeof value !== "object" || value === null) return null;
  const action = value as Record<string, unknown>;
  if (action.type === "skip") return { type: "skip" };
  if (action.type === "guess" && Number.isInteger(action.cell) && typeof action.playerId === "string" && action.playerId.length <= 20) {
    return { type: "guess", cell: action.cell as number, playerId: action.playerId };
  }
  return null;
}

export function parseTikiMessage(data: unknown): TikiMessage | null {
  if (typeof data !== "object" || data === null) return null;
  const message = data as Record<string, unknown>;
  switch (message.type) {
    case "config":
      return Number.isInteger(message.round) &&
        (message.round as number) >= 1 &&
        isIds(message.rows) &&
        isIds(message.cols) &&
        typeof message.steals === "boolean" &&
        isMark(message.hostMark)
        ? {
            type: "config",
            round: message.round as number,
            rows: message.rows,
            cols: message.cols,
            steals: message.steals,
            hostMark: message.hostMark,
          }
        : null;
    case "action": {
      const action = parseAction(message.action);
      return action && { type: "action", action };
    }
    case "rematch":
      return { type: "rematch" };
    default:
      return null;
  }
}

export function gridToIds(index: PlayerIndex, grid: Grid): { rows: string[]; cols: string[] } {
  const id = (category: number) => index.dataset.categories[category].id;
  return { rows: grid.rows.map(id), cols: grid.cols.map(id) };
}

/** `null` when the ids don't all exist in this device's data. */
export function gridFromIds(index: PlayerIndex, rows: string[], cols: string[]): Grid | null {
  const positions = [...rows, ...cols].map((id) => index.dataset.categories.findIndex((category) => category.id === id));
  if (positions.includes(-1) || new Set(positions).size !== 6) return null;
  return { rows: positions.slice(0, 3), cols: positions.slice(3) };
}

export interface TikiDuelState {
  round: number;
  myMark: Mark;
  game: TikiState;
  rematch: Record<Player, boolean>;
}

export type TikiDuelAction = { type: "action"; by: Player; action: TikiAction } | { type: "rematchRequested"; by: Player };

/** X always moves first; the host plays X in round 1 and marks swap every rematch. */
export function createTikiDuel(grid: Grid, steals: boolean, myMark: Mark, round = 1): TikiDuelState {
  return { round, myMark, game: createTikiGame(grid, steals), rematch: { me: false, opponent: false } };
}

export function tikiDuelReducer(state: TikiDuelState, action: TikiDuelAction, index: PlayerIndex): TikiDuelState {
  switch (action.type) {
    case "action": {
      const mover = action.by === "me" ? state.myMark : otherMark(state.myMark);
      if (state.game.turn !== mover) return state;
      const game = tikiReducer(state.game, action.action, index);
      return game === state.game ? state : { ...state, game };
    }
    case "rematchRequested": {
      if (!getTikiOutcome(state.game) || state.rematch[action.by]) return state;
      return { ...state, rematch: { ...state.rematch, [action.by]: true } };
    }
  }
}

/** Once both players agree, the host builds the next grid. */
export function bothWantRematch(state: TikiDuelState): boolean {
  return state.rematch.me && state.rematch.opponent;
}
