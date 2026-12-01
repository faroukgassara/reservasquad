"use client";

import { useTikiLocal } from "@/features/espace-games/hooks/useTikiLocal";
import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import type { PlayerIndex } from "@/features/espace-games/lib/tiki-taka-toe";
import { Button } from "../Button";
import { Card } from "../Card";
import { ResultCard } from "../tic-tac-toe/ResultCard";
import { TikiPlay } from "./TikiPlay";
import { DataCredit, TikiDataGate, TikiRules, TikiSettings } from "./TikiSetup";

export function TikiLocal() {
  return <TikiDataGate>{(index) => <LocalGame index={index} />}</TikiDataGate>;
}

function LocalGame({ index }: { index: PlayerIndex }) {
  const { t } = useTranslation();
  const local = useTikiLocal(index);
  const { game, outcome } = local;

  return (
    <div className="flex flex-col gap-6">
      {!game ? (
        <Card className="flex flex-col gap-6 motion-safe:animate-pop-in">
          <TikiRules />
          <p className="text-stone-600 dark:text-stone-400">{t("tikiLocalIntro")}</p>
          <TikiSettings
            index={index}
            league={local.league}
            onLeagueChange={local.setLeague}
            steals={local.steals}
            onStealsChange={local.setSteals}
          />
          <Button onClick={local.start} className="w-full text-lg">
            {t("startGame")}
          </Button>
        </Card>
      ) : (
        <>
          {outcome && (
            <ResultCard outcome={outcome}>
              <Button onClick={local.start}>{t("newGame")}</Button>
              <Button variant="secondary" onClick={local.quit}>
                {t("changeSettings")}
              </Button>
            </ResultCard>
          )}
          <TikiPlay
            key={local.round}
            index={index}
            game={game}
            interactive={!outcome}
            status={t("turnOf", { mark: game.turn })}
            onAction={local.act}
          />
          {!outcome && (
            <Button variant="secondary" onClick={local.quit} className="self-center">
              {t("changeSettings")}
            </Button>
          )}
        </>
      )}
      <DataCredit />
    </div>
  );
}
