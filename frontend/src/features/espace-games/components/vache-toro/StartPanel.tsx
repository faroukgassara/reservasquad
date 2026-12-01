"use client";

import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import type { SecretLength } from "@/features/espace-games/lib/game";
import { Button } from "../Button";
import { Card } from "../Card";
import { DifficultyPicker } from "./DifficultyPicker";

interface StartPanelProps {
  length: SecretLength;
  onLengthChange: (length: SecretLength) => void;
  onStart: () => void;
}

export function StartPanel({ length, onLengthChange, onStart }: StartPanelProps) {
  const { t } = useTranslation();

  return (
    <Card aria-labelledby="rules-title" className="flex flex-col gap-6 motion-safe:animate-pop-in">
      <div>
        <h2 id="rules-title" className="mb-3 text-lg font-bold">
          {t("rulesTitle")}
        </h2>
        <ul className="flex flex-col gap-2 text-stone-700 dark:text-stone-300">
          <li className="flex gap-3">
            <span aria-hidden="true">🔢</span>
            {t("ruleSecret", { length })}
          </li>
          <li className="flex gap-3">
            <span aria-hidden="true">🐂</span>
            {t("ruleBull")}
          </li>
          <li className="flex gap-3">
            <span aria-hidden="true">🐄</span>
            {t("ruleCow")}
          </li>
        </ul>
      </div>
      <DifficultyPicker value={length} onChange={onLengthChange} />
      <Button onClick={onStart} className="w-full text-lg">
        {t("startGame")}
      </Button>
    </Card>
  );
}
