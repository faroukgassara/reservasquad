import {
  applyMove,
  continueMatch,
  createMatch,
  type ChkobbaMove,
  type ChkobbaState,
  type Card,
  type RoundBreakdown,
  type TeamIndex,
} from "./chkobba";

/**
 * Online 1v1: the host owns the full engine state and sends each peer a private view
 * (own hand only). Guest only sends play / rematch requests.
 */

export type ChkobbaDuelMessage =
  | { type: "hello"; seat: 0 | 1 }
  | { type: "view"; view: ChkobbaView }
  | { type: "play"; move: ChkobbaMove }
  | { type: "next" }
  | { type: "rematch" };

export interface ChkobbaView {
  mySeat: 0 | 1;
  myHand: Card[];
  opponentHandCount: number;
  table: Card[];
  stockCount: number;
  matchScore: [number, number];
  chkobbas: [number, number];
  turn: number;
  phase: ChkobbaState["phase"];
  round: number;
  lastBreakdown: RoundBreakdown | null;
  winner: TeamIndex | null;
  matchTarget: number;
}

export function toView(state: ChkobbaState, mySeat: 0 | 1): ChkobbaView {
  const opponent = (1 - mySeat) as 0 | 1;
  return {
    mySeat,
    myHand: state.hands[mySeat],
    opponentHandCount: state.hands[opponent].length,
    table: state.table,
    stockCount: state.deck.length,
    matchScore: state.matchScore,
    chkobbas: state.chkobbas,
    turn: state.turn,
    phase: state.phase,
    round: state.round,
    lastBreakdown: state.lastBreakdown,
    winner: state.winner,
    matchTarget: state.matchTarget,
  };
}

function isCard(value: unknown): value is Card {
  if (typeof value !== "object" || value === null) return false;
  const card = value as Record<string, unknown>;
  return (
    typeof card.id === "string" &&
    typeof card.suit === "string" &&
    typeof card.rank === "number" &&
    card.rank >= 1 &&
    card.rank <= 10
  );
}

function isMove(value: unknown): value is ChkobbaMove {
  if (typeof value !== "object" || value === null) return false;
  const move = value as Record<string, unknown>;
  return (
    Number.isInteger(move.handIndex) &&
    Array.isArray(move.take) &&
    (move.take as unknown[]).every((index) => Number.isInteger(index))
  );
}

export function parseChkobbaMessage(data: unknown): ChkobbaDuelMessage | null {
  if (typeof data !== "object" || data === null) return null;
  const message = data as Record<string, unknown>;
  switch (message.type) {
    case "hello":
      return message.seat === 0 || message.seat === 1 ? { type: "hello", seat: message.seat } : null;
    case "play":
      return isMove(message.move) ? { type: "play", move: message.move } : null;
    case "next":
    case "rematch":
      return { type: message.type };
    case "view": {
      const view = message.view;
      if (typeof view !== "object" || view === null) return null;
      const v = view as Record<string, unknown>;
      if (
        (v.mySeat !== 0 && v.mySeat !== 1) ||
        !Array.isArray(v.myHand) ||
        !(v.myHand as unknown[]).every(isCard) ||
        !Array.isArray(v.table) ||
        !(v.table as unknown[]).every(isCard) ||
        !Array.isArray(v.matchScore) ||
        typeof v.opponentHandCount !== "number" ||
        typeof v.stockCount !== "number" ||
        typeof v.turn !== "number" ||
        typeof v.round !== "number" ||
        typeof v.phase !== "string"
      ) {
        return null;
      }
      return { type: "view", view: v as unknown as ChkobbaView };
    }
    default:
      return null;
  }
}

export function hostStartState(seed = Date.now()): ChkobbaState {
  return createMatch(2, seed);
}

export function hostApplyPlay(state: ChkobbaState, seat: 0 | 1, move: ChkobbaMove): ChkobbaState | null {
  if (state.phase !== "playing" || state.turn !== seat) return null;
  return applyMove(state, move);
}

export function hostContinue(state: ChkobbaState): ChkobbaState {
  return continueMatch(state);
}
