"use client";

import { useGame } from "@/features/espace-games/hooks/useGame";
import { usePersistentStore } from "@/features/espace-games/hooks/usePersistentStore";
import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import type { SecretLength } from "@/features/espace-games/lib/game";
import { statsStore } from "@/features/espace-games/lib/preferences";
import { recordOutcome, type GameOutcome } from "@/features/espace-games/lib/stats";
import { EndScreen } from "./EndScreen";
import { GameControls } from "./GameControls";
import { GameStatus } from "./GameStatus";
import { GuessHistory } from "./GuessHistory";
import { GuessInput } from "./GuessInput";
import { StartPanel } from "./StartPanel";
import { StatsPanel } from "./StatsPanel";

function saveOutcome(length: SecretLength, outcome: GameOutcome) {
  const stats = statsStore.get();
  statsStore.set({ ...stats, [length]: recordOutcome(stats[length], outcome) });
}

export function SoloGame() {
  const { t } = useTranslation();
  const stats = usePersistentStore(statsStore);
  const game = useGame({ onFinish: saveOutcome });

  return (
    <div className="flex flex-col gap-6">
      {game.status === "idle" && (
        <StartPanel length={game.length} onLengthChange={game.setLength} onStart={game.start} />
      )}

      {game.status === "playing" && (
        <>
          <GameStatus attempts={game.attempts} hintsUsed={game.hintsUsed} revealedDigits={game.revealedDigits} />
          <GuessInput key={game.round} length={game.length} onSubmit={game.submitGuess} />
          <GameControls canHint={game.canHint} onHint={game.revealHint} onGiveUp={game.giveUp} />
        </>
      )}

      {game.secret !== null && (
        <EndScreen
          won={game.status === "won"}
          secret={game.secret}
          attempts={game.attempts}
          hintsUsed={game.hintsUsed}
          score={game.score}
          length={game.length}
          onLengthChange={game.setLength}
          onPlayAgain={game.start}
        />
      )}

      {game.status !== "idle" && (
        <GuessHistory guesses={game.guesses} title={t("history")} emptyText={t("noGuesses")} />
      )}

      <StatsPanel stats={stats[game.length]} length={game.length} />
    </div>
  );
}
