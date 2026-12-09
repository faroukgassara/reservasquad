"use client";

import { useId } from "react";
import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import type { Variant } from "@/features/espace-games/lib/tic-tac-toe";

export function Rules({ variant }: { variant: Variant }) {
  const { t } = useTranslation();
  const titleId = useId();
  const rules =
    variant === "classic"
      ? [t("tttRuleClassic")]
      : [t("tttRuleUltimate1"), t("tttRuleUltimate2"), t("tttRuleUltimate3")];

  return (
    <section aria-labelledby={titleId}>
      <h2 id={titleId} className="mb-3 text-lg font-bold">
        {t("rulesTitle")}
      </h2>
      <ul className="flex list-disc flex-col gap-2 ps-5 text-gray-700 marker:text-accent-500">
        {rules.map((rule) => (
          <li key={rule}>{rule}</li>
        ))}
      </ul>
    </section>
  );
}
