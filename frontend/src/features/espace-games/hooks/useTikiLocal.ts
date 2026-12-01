import { useState } from "react";
import {
  createTikiGame,
  generateGrid,
  getTikiOutcome,
  tikiReducer,
  type LeagueFilter,
  type PlayerIndex,
  type TikiAction,
  type TikiState,
} from "@/features/espace-games/lib/tiki-taka-toe";

/** Two players taking turns on one device. */
export function useTikiLocal(index: PlayerIndex) {
  const [league, setLeague] = useState<LeagueFilter>("all");
  const [steals, setSteals] = useState(true);
  const [game, setGame] = useState<TikiState | null>(null);
  const [round, setRound] = useState(0);

  return {
    league,
    setLeague,
    steals,
    setSteals,
    game,
    round,
    outcome: game ? getTikiOutcome(game) : null,
    start() {
      setGame(createTikiGame(generateGrid(index, league), steals));
      setRound((count) => count + 1);
    },
    act(action: TikiAction) {
      setGame((current) => current && tikiReducer(current, action, index));
    },
    quit: () => setGame(null),
  };
}
