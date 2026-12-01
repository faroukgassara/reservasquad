import { useReducer } from "react";
import {
  DEFAULT_SECRET_LENGTH,
  computeScore,
  evaluateGuess,
  generateSecret,
  isWinningResult,
  maxHints,
  pickHintPosition,
  validateGuess,
  type GuessEntry,
  type GuessError,
  type SecretLength,
} from "@/features/espace-games/lib/game";
import type { GameOutcome } from "@/features/espace-games/lib/stats";

export type GameStatus = "idle" | "playing" | "won" | "lost";

interface GameState {
  status: GameStatus;
  length: SecretLength;
  secret: string;
  guesses: GuessEntry[];
  revealed: number[];
  /** Incremented on every new game so per-game UI state can be reset with a `key`. */
  round: number;
}

type GameAction =
  | { type: "setLength"; length: SecretLength }
  | { type: "start"; secret: string }
  | { type: "guess"; entry: GuessEntry }
  | { type: "hint"; position: number }
  | { type: "giveUp" };

const initialState: GameState = {
  status: "idle",
  length: DEFAULT_SECRET_LENGTH,
  secret: "",
  guesses: [],
  revealed: [],
  round: 0,
};

function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case "setLength":
      return state.status === "playing" ? state : { ...state, length: action.length };
    case "start":
      return {
        ...state,
        status: "playing",
        secret: action.secret,
        guesses: [],
        revealed: [],
        round: state.round + 1,
      };
    case "guess":
      if (state.status !== "playing") return state;
      return {
        ...state,
        guesses: [...state.guesses, action.entry],
        status: isWinningResult(action.entry, state.length) ? "won" : "playing",
      };
    case "hint":
      if (state.status !== "playing" || state.revealed.includes(action.position)) return state;
      return { ...state, revealed: [...state.revealed, action.position] };
    case "giveUp":
      return state.status === "playing" ? { ...state, status: "lost" } : state;
  }
}

interface UseGameOptions {
  onFinish: (length: SecretLength, outcome: GameOutcome) => void;
}

export function useGame({ onFinish }: UseGameOptions) {
  const [state, dispatch] = useReducer(gameReducer, initialState);
  const { status, length, secret, guesses, revealed, round } = state;
  const isOver = status === "won" || status === "lost";
  const attempts = guesses.length;
  const score = computeScore(attempts, revealed.length);

  function start() {
    dispatch({ type: "start", secret: generateSecret(length) });
  }

  function setLength(next: SecretLength) {
    dispatch({ type: "setLength", length: next });
  }

  /** Returns an error to display, or `null` when the guess was accepted. */
  function submitGuess(guess: string): GuessError | null {
    if (status !== "playing") return null;
    const validation = validateGuess(guess, length);
    if (!validation.valid) return validation.error;
    if (guesses.some((entry) => entry.guess === guess)) return "duplicate";

    const entry = { guess, ...evaluateGuess(secret, guess) };
    dispatch({ type: "guess", entry });
    if (isWinningResult(entry, length)) {
      onFinish(length, { won: true, attempts: attempts + 1, score: computeScore(attempts + 1, revealed.length) });
    }
    return null;
  }

  function revealHint() {
    if (status !== "playing") return;
    const position = pickHintPosition(length, revealed);
    if (position !== null) dispatch({ type: "hint", position });
  }

  function giveUp() {
    if (status !== "playing") return;
    dispatch({ type: "giveUp" });
    onFinish(length, { won: false, attempts, score });
  }

  return {
    status,
    length,
    round,
    guesses,
    attempts,
    score,
    hintsUsed: revealed.length,
    canHint: status === "playing" && revealed.length < maxHints(length),
    /** Hinted digits by position; everything else stays hidden while playing. */
    revealedDigits: Array.from({ length }, (_, i) => (revealed.includes(i) ? secret[i] : null)),
    secret: isOver ? secret : null,
    start,
    setLength,
    submitGuess,
    revealHint,
    giveUp,
  };
}
