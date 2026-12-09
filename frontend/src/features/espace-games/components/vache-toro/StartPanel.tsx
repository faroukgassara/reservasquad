"use client";

import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import type { SecretLength } from "@/features/espace-games/lib/game";
import { Button } from "../Button";
import { Card } from "../Card";
import { GameIcon } from "../GameIcon";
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
        <ul className="flex flex-col gap-2 text-gray-700">
          <li className="flex items-center gap-3">
            <GameIcon name="numbers" className="size-4" />
            {t("ruleSecret", { length })}
          </li>
          <li className="flex items-center gap-3">
            <span aria-hidden="true" className="mx-0.5 size-3 shrink-0 rounded-full bg-accent-500" />
            {t("ruleBull")}
          </li>
          <li className="flex items-center gap-3">
            <span aria-hidden="true" className="mx-0.5 size-3 shrink-0 rounded-full border-2 border-primary-500" />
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
