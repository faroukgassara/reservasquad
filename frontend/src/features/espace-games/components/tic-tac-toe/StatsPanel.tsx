"use client";

import { useId } from "react";
import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import type { Level } from "@/features/espace-games/lib/tic-tac-toe-ai";
import type { TttStats } from "@/features/espace-games/lib/tic-tac-toe-stats";
import type { Variant } from "@/features/espace-games/lib/tic-tac-toe";
import { levelLabels, variantLabels } from "./Pickers";

interface StatsPanelProps {
  stats: TttStats;
  variant: Variant;
  level: Level;
}

export function StatsPanel({ stats, variant, level }: StatsPanelProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const items = [
    { label: t("played"), value: stats.played },
    { label: t("wins"), value: stats.wins },
    { label: t("losses"), value: stats.losses },
    { label: t("draws"), value: stats.draws },
  ];

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3">
      <h2 id={titleId} className="text-sm font-semibold uppercase tracking-wide text-stone-500">
        {t("tttStatsTitle", { variant: t(variantLabels[variant]), level: t(levelLabels[level]) })}
      </h2>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {items.map(({ label, value }) => (
          <div
            key={label}
            className="rounded-2xl border border-stone-200 bg-white px-4 py-3 dark:border-stone-800 dark:bg-stone-900"
          >
            <dt className="text-xs text-stone-500">{label}</dt>
            <dd className="font-mono text-2xl font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
