import { useReducer, useState } from "react";
import {
  createTttDuel,
  parseTttMessage,
  tttDuelReducer,
  type TttDuelAction,
  type TttDuelState,
  type TttMessage,
} from "@/features/espace-games/lib/tic-tac-toe-duel";
import { getOutcome, type Mark, type Move, type Variant } from "@/features/espace-games/lib/tic-tac-toe";
import { usePeerConnection } from "./usePeerConnection";

type RoomAction = TttDuelAction | { type: "start"; variant: Variant; myMark: Mark } | { type: "reset" };

function roomReducer(state: TttDuelState | null, action: RoomAction): TttDuelState | null {
  if (action.type === "start") return createTttDuel(action.variant, action.myMark);
  if (action.type === "reset") return null;
  return state && tttDuelReducer(state, action);
}

export function useTicTacToeDuel() {
  const [duel, dispatch] = useReducer(roomReducer, null);
  const [variant, setVariant] = useState<Variant>("classic");

  const connection = usePeerConnection<TttMessage>({
    gameId: "tic-tac-toe",
    parse: parseTttMessage,
    onOpen(role, send) {
      if (role !== "host") return;
      dispatch({ type: "start", variant, myMark: "X" });
      send({ type: "config", variant });
    },
    onMessage(message) {
      switch (message.type) {
        case "config":
          dispatch({ type: "start", variant: message.variant, myMark: "O" });
          break;
        case "move":
          dispatch({ type: "move", by: "opponent", move: { board: message.board, cell: message.cell } });
          break;
        case "rematch":
          dispatch({ type: "rematchRequested", by: "opponent" });
          break;
      }
    },
  });

  const outcome = duel ? getOutcome(duel.game) : null;

  function play(move: Move) {
    if (!duel || tttDuelReducer(duel, { type: "move", by: "me", move }) === duel) return;
    dispatch({ type: "move", by: "me", move });
    connection.send({ type: "move", ...move });
  }

  function requestRematch() {
    if (!outcome || duel?.rematch.me) return;
    dispatch({ type: "rematchRequested", by: "me" });
    connection.send({ type: "rematch" });
  }

  function leave() {
    connection.leave();
    dispatch({ type: "reset" });
  }

  return {
    connection: { status: connection.status, error: connection.error, roomCode: connection.roomCode },
    variant,
    setVariant,
    createRoom: () => connection.host(),
    joinRoom: (code: string) => connection.join(code),
    leave,
    duel,
    outcome,
    myTurn: duel !== null && outcome === null && duel.game.turn === duel.myMark,
    play,
    requestRematch,
  };
}
