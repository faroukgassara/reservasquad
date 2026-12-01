"use client";

import { useTranslation } from "@/features/espace-games/hooks/useTranslation";

const kinds = {
  bulls: {
    emoji: "🐂",
    className: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200",
  },
  cows: {
    emoji: "🐄",
    className: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200",
  },
};

interface ResultBadgeProps {
  kind: keyof typeof kinds;
  count: number;
}

export function ResultBadge({ kind, count }: ResultBadgeProps) {
  const { t } = useTranslation();
  const { emoji, className } = kinds[kind];

  return (
    <span
      title={t(kind)}
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-bold tabular-nums ${className} ${count === 0 ? "opacity-40" : ""}`}
    >
      <span aria-hidden="true">{emoji}</span>
      <span className="sr-only">{t(kind)}:</span>
      {count}
    </span>
  );
}
