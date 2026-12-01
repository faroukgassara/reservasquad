"use client";

import { useTranslation } from "@/features/espace-games/hooks/useTranslation";

interface GameStatusProps {
  attempts: number;
  hintsUsed: number;
  revealedDigits: (string | null)[];
}

export function GameStatus({ attempts, hintsUsed, revealedDigits }: GameStatusProps) {
  const { t } = useTranslation();

  return (
    <>
      <p aria-live="polite" className="sr-only">
        {hintsUsed > 0 ? `${t("revealedDigits")}: ${revealedDigits.map((digit) => digit ?? "–").join(" ")}` : ""}
      </p>
      <dl className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-2xl bg-stone-100 px-5 py-3 dark:bg-stone-900/60">
        <div className="flex items-baseline gap-2">
          <dt className="text-sm text-stone-600 dark:text-stone-400">{t("attempts")}</dt>
          <dd key={attempts} className="font-mono text-2xl font-bold tabular-nums motion-safe:animate-pop-in">
            {attempts}
          </dd>
        </div>
        {hintsUsed > 0 && (
          <div className="flex items-center gap-2">
            <dt className="text-sm text-stone-600 dark:text-stone-400">{t("revealedDigits")}</dt>
            <dd dir="ltr" className="flex gap-1">
              {revealedDigits.map((digit, index) => (
                <span
                  key={index}
                  className={`grid size-7 place-items-center rounded-md font-mono text-sm font-bold ${
                    digit
                      ? "bg-amber-500 text-stone-950 motion-safe:animate-pop-in"
                      : "border border-dashed border-stone-300 text-stone-400 dark:border-stone-700"
                  }`}
                >
                  {digit ?? "?"}
                </span>
              ))}
            </dd>
          </div>
        )}
      </dl>
    </>
  );
}
