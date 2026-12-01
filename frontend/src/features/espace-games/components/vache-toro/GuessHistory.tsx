"use client";

import { useId } from "react";
import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import type { GuessEntry } from "@/features/espace-games/lib/game";
import { Card } from "../Card";
import { ResultBadge } from "./ResultBadge";

interface GuessHistoryProps {
  guesses: GuessEntry[];
  title: string;
  emptyText: string;
}

export function GuessHistory({ guesses, title, emptyText }: GuessHistoryProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const latest = guesses.at(-1);

  return (
    <Card aria-labelledby={titleId}>
      <h2 id={titleId} className="mb-3 text-lg font-bold">
        {title}
      </h2>
      <p aria-live="polite" className="sr-only">
        {latest ? `${title} — ${t("guessResult", { guess: latest.guess, bulls: latest.bulls, cows: latest.cows })}` : ""}
      </p>
      {guesses.length === 0 ? (
        <p className="text-stone-500">{emptyText}</p>
      ) : (
        <ol reversed className="flex flex-col gap-2">
          {guesses
            .map((entry, index) => ({ ...entry, number: index + 1 }))
            .reverse()
            .map(({ guess, bulls, cows, number }) => (
              <li
                key={guess}
                className="flex items-center gap-3 rounded-xl bg-stone-50 px-3 py-2 motion-safe:animate-pop-in dark:bg-stone-950/60"
              >
                <span className="w-7 text-xs tabular-nums text-stone-500">#{number}</span>
                <span dir="ltr" className="flex-1 font-mono text-xl font-bold tracking-[0.3em]">
                  {guess}
                </span>
                <span className="flex gap-1.5">
                  <ResultBadge kind="bulls" count={bulls} />
                  <ResultBadge kind="cows" count={cows} />
                </span>
              </li>
            ))}
        </ol>
      )}
    </Card>
  );
}
