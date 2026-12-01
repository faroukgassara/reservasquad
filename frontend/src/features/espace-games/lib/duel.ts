import {
  evaluateGuess,
  isSecretLength,
  isWinningResult,
  validateGuess,
  type GuessEntry,
  type SecretLength,
} from "./game";
import type { Player } from "./room";

export type { Player };

/*
 * Duel: each player picks a secret for the other and they take turns guessing.
 * A secret never leaves its owner's device until the game is over: the owner
 * scores incoming guesses and replies with bulls/cows only. Both peers apply the
 * same messages in the same order, so each side derives the same game state.
 */

export type DuelMessage =
  | { type: "config"; length: SecretLength }
  | { type: "ready" }
  | { type: "guess"; guess: string }
  | { type: "result"; guess: string; bulls: number; cows: number }
  | { type: "reveal"; secret: string }
  | { type: "rematch" };

const isCount = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0;

/** Validates untrusted data from the peer; returns `null` for anything malformed. */
export function parseDuelMessage(data: unknown): DuelMessage | null {
  if (typeof data !== "object" || data === null) return null;
  const message = data as Record<string, unknown>;
  switch (message.type) {
    case "config":
      return isSecretLength(message.length) ? { type: "config", length: message.length } : null;
    case "ready":
    case "rematch":
      return { type: message.type };
    case "guess":
      return typeof message.guess === "string" ? { type: "guess", guess: message.guess } : null;
    case "result":
      return typeof message.guess === "string" && isCount(message.bulls) && isCount(message.cows)
        ? { type: "result", guess: message.guess, bulls: message.bulls, cows: message.cows }
        : null;
    case "reveal":
      return typeof message.secret === "string" ? { type: "reveal", secret: message.secret } : null;
    default:
      return null;
  }
}

export type DuelPhase = "setup" | "playing" | "finished";
export type DuelOutcome = "won" | "lost" | "draw";

export interface DuelState {
  length: SecretLength;
  round: number;
  starter: Player;
  mySecret: string | null;
  opponentReady: boolean;
  /** My guesses at the opponent's secret, scored by the opponent. */
  myGuesses: GuessEntry[];
  /** A guess I sent that the opponent hasn't scored yet. */
  pendingGuess: string | null;
  /** The opponent's guesses at my secret, scored on my device. */
  opponentGuesses: GuessEntry[];
  opponentSecret: string | null;
  rematch: Record<Player, boolean>;
}

export type DuelAction =
  | { type: "secretChosen"; secret: string }
  | { type: "opponentReady" }
  | { type: "guessSent"; guess: string }
  | { type: "guessReceived"; guess: string }
  | { type: "resultReceived"; entry: GuessEntry }
  | { type: "opponentRevealed"; secret: string }
  | { type: "rematchRequested"; by: Player };

export function createDuel(length: SecretLength, starter: Player, round = 1): DuelState {
  return {
    length,
    round,
    starter,
    mySecret: null,
    opponentReady: false,
    myGuesses: [],
    pendingGuess: null,
    opponentGuesses: [],
    opponentSecret: null,
    rematch: { me: false, opponent: false },
  };
}

export function hasCracked(guesses: readonly GuessEntry[], length: number): boolean {
  return guesses.some((entry) => isWinningResult(entry, length));
}

/**
 * The game ends once both players have had the same number of turns and at least
 * one of them has cracked the other's secret. This gives the second player one
 * last turn to tie when the starting player cracks first.
 */
export function getDuelOutcome(state: DuelState): DuelOutcome | null {
  if (state.pendingGuess !== null || state.myGuesses.length !== state.opponentGuesses.length) return null;
  const iCracked = hasCracked(state.myGuesses, state.length);
  const theyCracked = hasCracked(state.opponentGuesses, state.length);
  if (iCracked && theyCracked) return "draw";
  if (iCracked) return "won";
  if (theyCracked) return "lost";
  return null;
}

export function getDuelPhase(state: DuelState): DuelPhase {
  if (state.mySecret === null || !state.opponentReady) return "setup";
  return getDuelOutcome(state) === null ? "playing" : "finished";
}

/** Whose turn it is while playing; `null` while waiting for my last guess to be scored. */
export function getTurn(state: DuelState): Player | null {
  if (getDuelPhase(state) !== "playing" || state.pendingGuess !== null) return null;
  const mine = state.myGuesses.length;
  const theirs = state.opponentGuesses.length;
  const myTurn = state.starter === "me" ? mine === theirs : mine < theirs;
  return myTurn ? "me" : "opponent";
}

/** Checks every score the opponent sent against the secret they revealed at the end. */
export function resultsMatchSecret(secret: string, guesses: readonly GuessEntry[], length: number): boolean {
  if (!validateGuess(secret, length).valid) return false;
  return guesses.every((entry) => {
    const expected = evaluateGuess(secret, entry.guess);
    return expected.bulls === entry.bulls && expected.cows === entry.cows;
  });
}

export function duelReducer(state: DuelState, action: DuelAction): DuelState {
  switch (action.type) {
    case "secretChosen":
      if (state.mySecret !== null || !validateGuess(action.secret, state.length).valid) return state;
      return { ...state, mySecret: action.secret };
    case "opponentReady":
      return { ...state, opponentReady: true };
    case "guessSent":
      if (getTurn(state) !== "me" || !validateGuess(action.guess, state.length).valid) return state;
      return { ...state, pendingGuess: action.guess };
    case "guessReceived":
      if (getTurn(state) !== "opponent" || state.mySecret === null) return state;
      if (!validateGuess(action.guess, state.length).valid) return state;
      return {
        ...state,
        opponentGuesses: [...state.opponentGuesses, { guess: action.guess, ...evaluateGuess(state.mySecret, action.guess) }],
      };
    case "resultReceived":
      if (state.pendingGuess !== action.entry.guess) return state;
      return { ...state, pendingGuess: null, myGuesses: [...state.myGuesses, action.entry] };
    case "opponentRevealed":
      if (getDuelPhase(state) !== "finished" || !validateGuess(action.secret, state.length).valid) return state;
      return { ...state, opponentSecret: action.secret };
    case "rematchRequested": {
      if (getDuelPhase(state) !== "finished") return state;
      const rematch = { ...state.rematch, [action.by]: true };
      if (rematch.me && rematch.opponent) {
        return createDuel(state.length, state.starter === "me" ? "opponent" : "me", state.round + 1);
      }
      return { ...state, rematch };
    }
  }
}
