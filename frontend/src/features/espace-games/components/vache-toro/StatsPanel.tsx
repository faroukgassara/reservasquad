"use client";

import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import type { SecretLength } from "@/features/espace-games/lib/game";
import { averageAttempts, type Stats } from "@/features/espace-games/lib/stats";

interface StatsPanelProps {
  stats: Stats;
  length: SecretLength;
}

function formatAverage(value: number | null): string {
  if (value === null) return "—";
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export function StatsPanel({ stats, length }: StatsPanelProps) {
  const { t } = useTranslation();

  const items = [
    { label: t("played"), value: String(stats.played) },
    { label: t("wins"), value: String(stats.wins) },
    { label: t("bestScore"), value: stats.bestScore === null ? "—" : String(stats.bestScore) },
    { label: t("averageAttempts"), value: formatAverage(averageAttempts(stats)) },
  ];

  return (
    <section aria-labelledby="stats-title" className="flex flex-col gap-3">
      <h2 id="stats-title" className="text-sm font-semibold uppercase tracking-wide text-stone-500">
        {t("statsTitle", { length })}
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
