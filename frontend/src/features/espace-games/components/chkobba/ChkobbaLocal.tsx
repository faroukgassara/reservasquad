"use client";

import { useState } from "react";
import { useChkobbaLocal } from "@/features/espace-games/hooks/useChkobbaLocal";
import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import { teamOf, type PlayerCount } from "@/features/espace-games/lib/chkobba";
import { Button } from "../Button";
import { Card } from "../Card";
import { OptionGroup } from "../OptionGroup";
import { ChkobbaBoard } from "./ChkobbaBoard";
import { RoundSummary } from "./RoundSummary";

export function ChkobbaLocal() {
  const { t } = useTranslation();
  const [playerCount, setPlayerCount] = useState<PlayerCount>(2);
  const [activeSeat, setActiveSeat] = useState(0);
  const game = useChkobbaLocal(playerCount);

  if (!game.state) {
    return (
      <Card className="flex flex-col gap-6 motion-safe:animate-pop-in">
        <div className="space-y-2 text-sm text-stone-700 dark:text-stone-300">
          <h2 className="text-lg font-bold text-stone-900 dark:text-stone-50">{t("rulesTitle")}</h2>
          <p>{t("chkRule1")}</p>
          <p>{t("chkRule2")}</p>
          <p>{t("chkRule3")}</p>
          <p>{t("chkRule4")}</p>
        </div>
        <OptionGroup
          legend={t("chkMode")}
          value={String(playerCount)}
          onChange={(value) => setPlayerCount(Number(value) as PlayerCount)}
          options={[
            { value: "2", label: t("chkMode1v1") },
            { value: "4", label: t("chkMode2v2") },
          ]}
        />
        <p className="text-stone-600 dark:text-stone-400">{t("chkLocalIntro")}</p>
        <Button
          onClick={() => {
            setActiveSeat(0);
            game.start();
          }}
          className="w-full text-lg"
        >
          {t("startGame")}
        </Button>
      </Card>
    );
  }

  const state = game.state;
  const myTeam = teamOf(activeSeat, state.playerCount);

  if (state.phase === "playing" && state.turn !== activeSeat) {
    return (
      <Card className="flex flex-col items-center gap-4 text-center motion-safe:animate-pop-in">
        <p className="text-lg font-semibold text-stone-900 dark:text-stone-50">
          {t("chkPassDevice", { seat: state.turn + 1 })}
        </p>
        <Button onClick={() => setActiveSeat(state.turn)}>{t("chkRevealHand")}</Button>
        <Button variant="secondary" onClick={game.quit}>
          {t("changeSettings")}
        </Button>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {(state.phase === "roundEnd" || state.phase === "matchEnd") && state.lastBreakdown ? (
        <RoundSummary
          breakdown={state.lastBreakdown}
          matchScore={state.matchScore}
          phase={state.phase}
          winner={state.winner}
          myTeam={myTeam}
          onContinue={() => {
            game.nextRound();
            setActiveSeat(0);
          }}
          onQuit={game.quit}
        />
      ) : null}

      {state.phase === "playing" ? (
        <>
          <ChkobbaBoard
            source={{ kind: "local", state, seat: activeSeat }}
            interactive
            onPlay={game.playMove}
          />
          <Button variant="secondary" onClick={game.quit} className="self-center">
            {t("changeSettings")}
          </Button>
        </>
      ) : null}
    </div>
  );
}
