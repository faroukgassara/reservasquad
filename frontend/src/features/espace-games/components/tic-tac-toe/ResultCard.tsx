"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import type { Mark, Outcome } from "@/features/espace-games/lib/tic-tac-toe";
import { Card } from "../Card";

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
  const { emoji, title } = {
    won: { emoji: "🏆", title: myMark ? t("duelWon") : t("markWins", { mark: outcome.winner ?? "" }) },
    lost: { emoji: "💔", title: t("duelLost") },
    draw: { emoji: "🤝", title: t("duelDraw") },
  }[result];

  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <Card
      aria-labelledby={titleId}
      className={`flex flex-col items-center gap-4 text-center motion-safe:animate-pop-in ${
        result === "won" ? "border-amber-300 dark:border-amber-800" : ""
      }`}
    >
      <span aria-hidden="true" className="text-5xl motion-safe:animate-celebrate">
        {emoji}
      </span>
      <h2 id={titleId} ref={heading} tabIndex={-1} className="text-2xl font-extrabold focus:outline-none">
        {title}
      </h2>
      {note}
      <div className="grid w-full gap-3 sm:grid-cols-2">{children}</div>
    </Card>
  );
}
