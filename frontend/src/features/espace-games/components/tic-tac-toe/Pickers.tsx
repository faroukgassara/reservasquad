"use client";

import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import type { MessageKey } from "@/features/espace-games/lib/i18n";
import { LEVELS, type Level } from "@/features/espace-games/lib/tic-tac-toe-ai";
import { VARIANTS, type Variant } from "@/features/espace-games/lib/tic-tac-toe";
import { OptionGroup } from "../OptionGroup";

export const variantLabels: Record<Variant, MessageKey> = {
  classic: "variantClassic",
  ultimate: "variantUltimate",
};

export const levelLabels: Record<Level, MessageKey> = {
  easy: "levelEasy",
  medium: "levelMedium",
  hard: "levelHard",
};

export function VariantPicker({ value, onChange }: { value: Variant; onChange: (variant: Variant) => void }) {
  const { t } = useTranslation();
  return (
    <OptionGroup
      legend={t("variant")}
      options={VARIANTS.map((variant) => ({ value: variant, label: t(variantLabels[variant]) }))}
      value={value}
      onChange={onChange}
    />
  );
}

export function LevelPicker({ value, onChange }: { value: Level; onChange: (level: Level) => void }) {
  const { t } = useTranslation();
  return (
    <OptionGroup
      legend={t("level")}
      options={LEVELS.map((level) => ({ value: level, label: t(levelLabels[level]) }))}
      value={value}
      onChange={onChange}
    />
  );
}
