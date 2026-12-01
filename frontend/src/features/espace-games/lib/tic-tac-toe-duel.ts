import type { Player } from "./room";
import {
  applyMove,
  createGame,
  getOutcome,
  isVariant,
  otherMark,
  type Mark,
  type Move,
  type TttState,
  type Variant,
} from "./tic-tac-toe";

/*
 * 1v1 Tic-Tac-Toe: nothing is hidden, so peers only exchange moves. Both devices
 * validate every move against the same rules, so an illegal or out-of-turn move
 * from a tampered client is simply ignored.
 */

export type TttMessage =
  | { type: "config"; variant: Variant }
  | { type: "move"; board: number; cell: number }
  | { type: "rematch" };

export function parseTttMessage(data: unknown): TttMessage | null {
  if (typeof data !== "object" || data === null) return null;
  const message = data as Record<string, unknown>;
  switch (message.type) {
    case "config":
      return isVariant(message.variant) ? { type: "config", variant: message.variant } : null;
    case "move":
      return Number.isInteger(message.board) && Number.isInteger(message.cell)
        ? { type: "move", board: message.board as number, cell: message.cell as number }
        : null;
    case "rematch":
      return { type: "rematch" };
    default:
      return null;
  }
}

export interface TttDuelState {
  round: number;
  myMark: Mark;
  game: TttState;
  rematch: Record<Player, boolean>;
}

export type TttDuelAction = { type: "move"; by: Player; move: Move } | { type: "rematchRequested"; by: Player };

/** X always moves first; the host plays X in round 1 and marks swap every rematch. */
export function createTttDuel(variant: Variant, myMark: Mark, round = 1): TttDuelState {
  return { round, myMark, game: createGame(variant), rematch: { me: false, opponent: false } };
}

export function tttDuelReducer(state: TttDuelState, action: TttDuelAction): TttDuelState {
  switch (action.type) {
    case "move": {
      const mover = action.by === "me" ? state.myMark : otherMark(state.myMark);
      if (state.game.turn !== mover) return state;
      const game = applyMove(state.game, action.move);
      return game === state.game ? state : { ...state, game };
    }
    case "rematchRequested": {
      if (!getOutcome(state.game)) return state;
      const rematch = { ...state.rematch, [action.by]: true };
      if (rematch.me && rematch.opponent) {
        return createTttDuel(state.game.variant, otherMark(state.myMark), state.round + 1);
      }
      return { ...state, rematch };
    }
  }
}
