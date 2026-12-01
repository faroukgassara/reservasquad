"use client";

import { usePersistentStore } from "@/features/espace-games/hooks/usePersistentStore";
import { useTicTacToeSolo } from "@/features/espace-games/hooks/useTicTacToeSolo";
import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import { tttStatsStore } from "@/features/espace-games/lib/preferences";
import { statsKey } from "@/features/espace-games/lib/tic-tac-toe-stats";
import { Button } from "../Button";
import { Card } from "../Card";
import { Board } from "./Board";
import { MoveAnnouncer } from "./MoveAnnouncer";
import { LevelPicker, VariantPicker } from "./Pickers";
import { ResultCard } from "./ResultCard";
import { Rules } from "./Rules";
import { StatsPanel } from "./StatsPanel";
import { TurnBanner } from "./TurnBanner";

export function TicTacToeSolo() {
  const { t } = useTranslation();
  const stats = usePersistentStore(tttStatsStore);
  const solo = useTicTacToeSolo();
  const { session, outcome } = solo;
  const variant = session?.game.variant ?? solo.variant;
  const level = session?.level ?? solo.level;

  return (
    <div className="flex flex-col gap-6">
      {!session && (
        <Card className="flex flex-col gap-6 motion-safe:animate-pop-in">
          <Rules variant={solo.variant} />
          <VariantPicker value={solo.variant} onChange={solo.setVariant} />
          <LevelPicker value={solo.level} onChange={solo.setLevel} />
          <Button onClick={solo.start} className="w-full text-lg">
            {t("startGame")}
          </Button>
        </Card>
      )}

      {session && (
        <>
          {outcome ? (
            <ResultCard outcome={outcome} myMark={session.humanMark}>
              <Button onClick={solo.start}>{t("newGame")}</Button>
              <Button variant="secondary" onClick={solo.quit}>
                {t("changeSettings")}
              </Button>
            </ResultCard>
          ) : (
            <TurnBanner
              game={session.game}
              myMark={session.humanMark}
              myTurn={!solo.computerTurn}
              waitingText={t("computerThinking")}
            />
          )}
          <Board key={session.round} game={session.game} interactive={!solo.computerTurn && !outcome} onPlay={solo.play} />
          <MoveAnnouncer game={session.game} />
          {!outcome && (
            <Button variant="secondary" onClick={solo.quit} className="self-center">
              {t("changeSettings")}
            </Button>
          )}
        </>
      )}

      <StatsPanel stats={stats[statsKey(variant, level)]} variant={variant} level={level} />
    </div>
  );
}
