"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import type { Mark, Outcome } from "@/features/espace-games/lib/tic-tac-toe";
import { Card } from "../Card";
import { GameIcon } from "../GameIcon";

interface ResultCardProps {
  outcome: Outcome;
  /** Omit when both players share the device; the title then names the winning mark. */
  myMark?: Mark;
  /** Optional status line, e.g. a rematch offer. */
  note?: ReactNode;
  /** Action buttons. */
  children: ReactNode;
}

export function ResultCard({ outcome, myMark, note, children }: ResultCardProps) {
  const { t } = useTranslation();
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const result = outcome.winner === null ? "draw" : outcome.winner === myMark || !myMark ? "won" : "lost";
  const { tone, title } = {
    won: { tone: "text-accent-500", title: myMark ? t("duelWon") : t("markWins", { mark: outcome.winner ?? "" }) },
    lost: { tone: "text-gray-400", title: t("duelLost") },
    draw: { tone: "text-primary-500", title: t("duelDraw") },
  }[result];

  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <Card
      aria-labelledby={titleId}
      className={`flex flex-col items-center gap-4 text-center motion-safe:animate-pop-in ${
        result === "won" ? "border-accent-200" : ""
      }`}
    >
      <span className={`motion-safe:animate-celebrate ${tone}`}>
        <GameIcon name={result === "won" ? "trophy" : "grid"} className="size-12" />
      </span>
      <h2 id={titleId} ref={heading} tabIndex={-1} className="text-2xl font-extrabold focus:outline-none">
        {title}
      </h2>
      {note}
      <div className="grid w-full gap-3 sm:grid-cols-2">{children}</div>
    </Card>
  );
}
