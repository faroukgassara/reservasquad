import { useEffect, useReducer, useState } from "react";
import {
  createDuel,
  duelReducer,
  getDuelOutcome,
  getDuelPhase,
  getTurn,
  hasCracked,
  parseDuelMessage,
  resultsMatchSecret,
  type DuelAction,
  type DuelMessage,
  type DuelState,
} from "@/features/espace-games/lib/duel";
import { DEFAULT_SECRET_LENGTH, validateGuess, type GuessError, type SecretLength } from "@/features/espace-games/lib/game";
import { usePeerConnection } from "./usePeerConnection";

type RoomAction = DuelAction | { type: "start"; length: SecretLength; hostStarts: boolean } | { type: "reset" };

function roomReducer(state: DuelState | null, action: RoomAction): DuelState | null {
  if (action.type === "start") return createDuel(action.length, action.hostStarts ? "me" : "opponent");
  if (action.type === "reset") return null;
  return state && duelReducer(state, action);
}

export function useDuel() {
  const [duel, dispatch] = useReducer(roomReducer, null);
  const [length, setLength] = useState<SecretLength>(DEFAULT_SECRET_LENGTH);

  function handleMessage(message: DuelMessage, send: (message: DuelMessage) => void) {
    switch (message.type) {
      case "config":
        dispatch({ type: "start", length: message.length, hostStarts: false });
        break;
      case "ready":
        dispatch({ type: "opponentReady" });
        break;
      case "guess": {
        if (!duel) return;
        const next = duelReducer(duel, { type: "guessReceived", guess: message.guess });
        if (next === duel) return;
        dispatch({ type: "guessReceived", guess: message.guess });
        send({ type: "result", ...next.opponentGuesses[next.opponentGuesses.length - 1] });
        break;
      }
      case "result":
        dispatch({ type: "resultReceived", entry: { guess: message.guess, bulls: message.bulls, cows: message.cows } });
        break;
      case "reveal":
        dispatch({ type: "opponentRevealed", secret: message.secret });
        break;
      case "rematch":
        dispatch({ type: "rematchRequested", by: "opponent" });
        break;
    }
  }

  const connection = usePeerConnection<DuelMessage>({
    gameId: "vache-toro",
    parse: parseDuelMessage,
    onOpen(role, send) {
      if (role !== "host") return;
      dispatch({ type: "start", length, hostStarts: true });
      send({ type: "config", length });
    },
    onMessage: handleMessage,
  });
  const { send } = connection;

  const phase = duel ? getDuelPhase(duel) : null;
  const outcome = duel ? getDuelOutcome(duel) : null;
  const mySecret = duel?.mySecret ?? null;
  const round = duel?.round;

  // Reveal my secret once the game is over so the opponent can verify my scores.
  useEffect(() => {
    if (outcome !== null && mySecret !== null) send({ type: "reveal", secret: mySecret });
  }, [outcome, mySecret, round, send]);

  function chooseSecret(secret: string): GuessError | null {
    if (!duel || duel.mySecret !== null) return null;
    const validation = validateGuess(secret, duel.length);
    if (!validation.valid) return validation.error;
    dispatch({ type: "secretChosen", secret });
    send({ type: "ready" });
    return null;
  }

  function submitGuess(guess: string): GuessError | null {
    if (!duel || getTurn(duel) !== "me") return null;
    const validation = validateGuess(guess, duel.length);
    if (!validation.valid) return validation.error;
    if (duel.myGuesses.some((entry) => entry.guess === guess)) return "duplicate";
    dispatch({ type: "guessSent", guess });
    send({ type: "guess", guess });
    return null;
  }

  function requestRematch() {
    if (phase !== "finished" || duel?.rematch.me) return;
    dispatch({ type: "rematchRequested", by: "me" });
    send({ type: "rematch" });
  }

  function leave() {
    connection.leave();
    dispatch({ type: "reset" });
  }

  return {
    connection: {
      status: connection.status,
      error: connection.error,
      role: connection.role,
      roomCode: connection.roomCode,
    },
    length,
    setLength,
    createRoom: () => connection.host(),
    joinRoom: (code: string) => connection.join(code),
    leave,
    duel: duel && {
      ...duel,
      phase: getDuelPhase(duel),
      outcome,
      turn: getTurn(duel),
      iCracked: hasCracked(duel.myGuesses, duel.length),
      theyCracked: hasCracked(duel.opponentGuesses, duel.length),
      /** `null` until the opponent reveals their secret. */
      honest: duel.opponentSecret === null ? null : resultsMatchSecret(duel.opponentSecret, duel.myGuesses, duel.length),
    },
    chooseSecret,
    submitGuess,
    requestRematch,
  };
}
