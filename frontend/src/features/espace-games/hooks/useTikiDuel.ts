import { useRef, useState } from "react";
import { otherMark, type Mark } from "@/features/espace-games/lib/tic-tac-toe";
import { generateGrid, getTikiOutcome, type LeagueFilter, type PlayerIndex, type TikiAction } from "@/features/espace-games/lib/tiki-taka-toe";
import {
  bothWantRematch,
  createTikiDuel,
  gridFromIds,
  gridToIds,
  parseTikiMessage,
  tikiDuelReducer,
  type TikiDuelAction,
  type TikiDuelState,
  type TikiMessage,
} from "@/features/espace-games/lib/tiki-taka-toe-duel";
import { usePeerConnection } from "./usePeerConnection";

export function useTikiDuel(index: PlayerIndex) {
  const [league, setLeague] = useState<LeagueFilter>("all");
  const [steals, setSteals] = useState(true);
  const [duel, setDuelState] = useState<TikiDuelState | null>(null);
  // Messages can arrive before React re-renders, so the latest state lives in a ref too.
  const duelRef = useRef<TikiDuelState | null>(null);

  function setDuel(next: TikiDuelState | null) {
    duelRef.current = next;
    setDuelState(next);
  }

  /** Host only: builds the grid and shares it with the guest. */
  function startRound(round: number, hostMark: Mark, send: (message: TikiMessage) => void) {
    const grid = generateGrid(index, league);
    setDuel(createTikiDuel(grid, steals, hostMark, round));
    send({ type: "config", round, ...gridToIds(index, grid), steals, hostMark });
  }

  function update(action: TikiDuelAction, send: (message: TikiMessage) => void, isHost: boolean): boolean {
    const current = duelRef.current;
    if (!current) return false;
    const next = tikiDuelReducer(current, action, index);
    if (next === current) return false;
    setDuel(next);
    if (isHost && bothWantRematch(next)) startRound(next.round + 1, otherMark(next.myMark), send);
    return true;
  }

  const connection = usePeerConnection<TikiMessage>({
    gameId: "tiki-taka-toe",
    parse: parseTikiMessage,
    onOpen(role, send) {
      if (role === "host") startRound(1, "X", send);
    },
    onMessage(message, send) {
      const isHost = connection.role === "host";
      switch (message.type) {
        case "config": {
          const grid = isHost ? null : gridFromIds(index, message.rows, message.cols);
          if (grid) setDuel(createTikiDuel(grid, message.steals, otherMark(message.hostMark), message.round));
          break;
        }
        case "action":
          update({ type: "action", by: "opponent", action: message.action }, send, isHost);
          break;
        case "rematch":
          update({ type: "rematchRequested", by: "opponent" }, send, isHost);
          break;
      }
    },
  });

  const outcome = duel ? getTikiOutcome(duel.game) : null;
  const isHost = connection.role === "host";

  return {
    connection: { status: connection.status, error: connection.error, roomCode: connection.roomCode },
    league,
    setLeague,
    steals,
    setSteals,
    createRoom: () => connection.host(),
    joinRoom: (code: string) => connection.join(code),
    leave() {
      connection.leave();
      setDuel(null);
    },
    duel,
    outcome,
    myTurn: duel !== null && outcome === null && duel.game.turn === duel.myMark,
    act(action: TikiAction) {
      if (update({ type: "action", by: "me", action }, connection.send, isHost)) connection.send({ type: "action", action });
    },
    requestRematch() {
      if (update({ type: "rematchRequested", by: "me" }, connection.send, isHost)) connection.send({ type: "rematch" });
    },
  };
}
