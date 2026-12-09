"use client";

import { useTranslation } from "@/features/espace-games/hooks/useTranslation";

const kinds = {
  bulls: {
    // A full dot for a bull, a ring for a cow: told apart without colour too.
    marker: "bg-current",
    className: "bg-accent-50 text-accent-800",
  },
  cows: {
    marker: "border-2 border-current",
    className: "bg-primary-25 text-primary-800",
  },
};

interface ResultBadgeProps {
  kind: keyof typeof kinds;
  count: number;
}

export function ResultBadge({ kind, count }: ResultBadgeProps) {
  const { t } = useTranslation();
  const { marker, className } = kinds[kind];

  return (
    <span
      title={t(kind)}
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-bold tabular-nums ${className} ${count === 0 ? "opacity-40" : ""}`}
    >
      <span aria-hidden="true" className={`size-2.5 rounded-full ${marker}`} />
      <span className="sr-only">{t(kind)}:</span>
      {count}
    </span>
  );
}
