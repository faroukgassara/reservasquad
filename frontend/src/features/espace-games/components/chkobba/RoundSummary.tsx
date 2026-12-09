"use client";

import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import type { RoundBreakdown, TeamIndex } from "@/features/espace-games/lib/chkobba";
import { Button } from "../Button";
import { Card } from "../Card";
import { QuitButton } from "../QuitButton";

interface RoundSummaryProps {
  breakdown: RoundBreakdown;
  matchScore: [number, number];
  phase: "roundEnd" | "matchEnd";
  winner: TeamIndex | null;
  myTeam: TeamIndex;
  onContinue: () => void;
  onQuit: () => void;
  /** Defaults to asking whenever the match is not over. */
  confirmQuit?: boolean;
  continueLabel?: string;
}

function teamName(
  team: TeamIndex | null,
  myTeam: TeamIndex,
  t: ReturnType<typeof useTranslation>["t"],
) {
  if (team === null) return t("chkTie");
  return team === myTeam ? t("chkTeamUs") : t("chkTeamThem");
}

export function RoundSummary({
  breakdown,
  matchScore,
  phase,
  winner,
  myTeam,
  onContinue,
  onQuit,
  confirmQuit = phase === "roundEnd",
  continueLabel,
}: Readonly<RoundSummaryProps>) {
  const { t } = useTranslation();
  const title = phase === "matchEnd" ? (winner === myTeam ? t("duelWon") : winner === null ? t("duelDraw") : t("duelLost")) : t("chkRoundOver");

  return (
    <Card className="flex flex-col gap-4 motion-safe:animate-pop-in">
      <h2 className="text-xl font-bold text-gray-900">{title}</h2>
      <ul className="space-y-1 text-sm text-gray-700">
        <li>{t("chkLineChkobbas", { a: breakdown.chkobbas[0], b: breakdown.chkobbas[1] })}</li>
        <li>{t("chkLineCartes", { team: teamName(breakdown.cartes, myTeam, t) })}</li>
        <li>{t("chkLineDenari", { team: teamName(breakdown.denari, myTeam, t) })}</li>
        <li>{t("chkLineSette", { team: teamName(breakdown.settebello, myTeam, t) })}</li>
        <li>{t("chkLinePremiera", { team: teamName(breakdown.premiera, myTeam, t) })}</li>
        <li className="font-semibold text-gray-900">
          {t("chkRoundPoints", { a: breakdown.points[0], b: breakdown.points[1] })}
        </li>
        <li>{t("chkScore", { a: matchScore[0], b: matchScore[1], target: 21 })}</li>
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button onClick={onContinue}>{continueLabel ?? (phase === "matchEnd" ? t("rematch") : t("chkNextRound"))}</Button>
        <QuitButton label={t("changeSettings")} onQuit={onQuit} confirm={confirmQuit} />
      </div>
    </Card>
  );
}
