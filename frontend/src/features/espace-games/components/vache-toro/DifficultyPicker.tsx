"use client";

import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import { SECRET_LENGTHS, type SecretLength } from "@/features/espace-games/lib/game";
import { OptionGroup } from "../OptionGroup";

interface DifficultyPickerProps {
  value: SecretLength;
  onChange: (length: SecretLength) => void;
}

export function DifficultyPicker({ value, onChange }: DifficultyPickerProps) {
  const { t } = useTranslation();

  return (
    <OptionGroup
      legend={t("difficulty")}
      options={SECRET_LENGTHS.map((length) => ({ value: length, label: t("digitsOption", { length }) }))}
      value={value}
      onChange={onChange}
    />
  );
}
