"use client";

import { useEffect, useId, useRef } from "react";
import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import type { DuelOutcome, Player } from "@/features/espace-games/lib/duel";
import { Button } from "../Button";
import { Card } from "../Card";
import { GameIcon, type GameIconName } from "../GameIcon";

const display: Record<DuelOutcome, { icon: GameIconName; tone: string; title: "duelWon" | "duelLost" | "duelDraw" }> = {
  won: { icon: "trophy", tone: "text-accent-500", title: "duelWon" },
  lost: { icon: "numbers", tone: "text-gray-400", title: "duelLost" },
  draw: { icon: "numbers", tone: "text-primary-500", title: "duelDraw" },
};

interface DuelResultProps {
  outcome: DuelOutcome;
  mySecret: string;
  opponentSecret: string | null;
  myAttempts: number;
  opponentAttempts: number;
  /** Whether the opponent's scores matched their revealed secret; `null` until it arrives. */
  honest: boolean | null;
  rematch: Record<Player, boolean>;
  connected: boolean;
  onRematch: () => void;
  onLeave: () => void;
}

export function DuelResult({
  outcome,
  mySecret,
  opponentSecret,
  myAttempts,
  opponentAttempts,
  honest,
  rematch,
  connected,
  onRematch,
  onLeave,
}: DuelResultProps) {
  const { t } = useTranslation();
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const { icon, tone, title } = display[outcome];

  useEffect(() => {
    heading.current?.focus();
  }, []);

  const players = [
    { name: t("you"), secretLabel: t("yourSecret"), secret: mySecret, attempts: myAttempts },
    { name: t("opponent"), secretLabel: t("opponentSecret"), secret: opponentSecret, attempts: opponentAttempts },
  ];

  return (
    <Card
      aria-labelledby={titleId}
      className={`flex flex-col items-center gap-5 text-center motion-safe:animate-pop-in ${
        outcome === "won" ? "border-accent-200" : ""
      }`}
    >
      <span className={`motion-safe:animate-celebrate ${tone}`}>
        <GameIcon name={icon} className="size-14" />
      </span>
      <h2 id={titleId} ref={heading} tabIndex={-1} className="text-2xl font-extrabold focus:outline-none">
        {t(title)}
      </h2>

      <div className="grid w-full grid-cols-2 gap-3">
        {players.map(({ name, secretLabel, secret, attempts }) => (
          <div key={name} className="flex flex-col gap-1 rounded-2xl bg-gray-50 px-3 py-4">
            <p className="font-semibold">{name}</p>
            <p className="text-xs text-gray-500">{secretLabel}</p>
            <p dir="ltr" className="font-mono text-2xl font-bold tracking-[0.2em] text-accent-600">
              {secret ?? "····"}
            </p>
            <p className="text-xs text-gray-500">{t("attempts")}</p>
            <p className="font-mono text-xl font-bold tabular-nums">{attempts}</p>
          </div>
        ))}
      </div>

      {honest === false && (
        <p role="alert" className="rounded-xl bg-danger-25 px-4 py-2 text-sm font-medium text-danger-700">
          {t("cheatWarning")}
        </p>
      )}

      {connected && rematch.opponent && !rematch.me && (
        <p role="status" className="font-medium text-primary-700">
          {t("rematchOffered")}
        </p>
      )}

      <div className="grid w-full gap-3 sm:grid-cols-2">
        <Button onClick={onRematch} disabled={!connected || rematch.me}>
          {rematch.me ? t("rematchWaiting") : t("rematch")}
        </Button>
        <Button variant="secondary" onClick={onLeave}>
          {t("leaveRoom")}
        </Button>
      </div>
    </Card>
  );
}
