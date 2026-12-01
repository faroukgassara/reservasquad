import { useEffect, useEffectEvent, useState } from "react";
import { tttStatsStore } from "@/features/espace-games/lib/preferences";
import { chooseMove, type Level } from "@/features/espace-games/lib/tic-tac-toe-ai";
import { recordResult, statsKey, type SoloResult } from "@/features/espace-games/lib/tic-tac-toe-stats";
import { applyMove, createGame, getOutcome, otherMark, type Mark, type Move, type TttState, type Variant } from "@/features/espace-games/lib/tic-tac-toe";

/** Long enough for the computer's move to read as a reply rather than a glitch. */
const COMPUTER_DELAY_MS = 450;

interface Session {
  game: TttState;
  level: Level;
  humanMark: Mark;
  round: number;
}

function saveResult(session: Session, game: TttState) {
  const outcome = getOutcome(game);
  if (!outcome) return;
  const result: SoloResult =
    outcome.winner === null ? "draw" : outcome.winner === session.humanMark ? "win" : "loss";
  const key = statsKey(game.variant, session.level);
  const stats = tttStatsStore.get();
  tttStatsStore.set({ ...stats, [key]: recordResult(stats[key], result) });
}

export function useTicTacToeSolo() {
  const [variant, setVariant] = useState<Variant>("classic");
  const [level, setLevel] = useState<Level>("medium");
  const [session, setSession] = useState<Session | null>(null);

  const outcome = session ? getOutcome(session.game) : null;
  const computerTurn = session !== null && outcome === null && session.game.turn !== session.humanMark;

  function commit(current: Session, move: Move) {
    const game = applyMove(current.game, move);
    if (game === current.game) return;
    setSession({ ...current, game });
    saveResult(current, game);
  }

  const playComputerMove = useEffectEvent(() => {
    if (!session) return;
    const move = chooseMove(session.game, session.level);
    if (move) commit(session, move);
  });

  useEffect(() => {
    if (!computerTurn) return;
    const timer = setTimeout(playComputerMove, COMPUTER_DELAY_MS);
    return () => clearTimeout(timer);
  }, [computerTurn]);

  /** You alternate between X (moving first) and O every game. */
  function start() {
    const round = (session?.round ?? 0) + 1;
    const humanMark = session ? otherMark(session.humanMark) : "X";
    setSession({ game: createGame(variant), level, humanMark, round });
  }

  function play(move: Move) {
    if (!session || computerTurn || outcome) return;
    commit(session, move);
  }

  return {
    variant,
    setVariant,
    level,
    setLevel,
    session,
    outcome,
    computerTurn,
    start,
    play,
    quit: () => setSession(null),
  };
}
