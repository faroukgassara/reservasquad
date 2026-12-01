"use client";

import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import { HINT_PENALTY } from "@/features/espace-games/lib/game";
import { Button } from "../Button";

interface GameControlsProps {
  canHint: boolean;
  onHint: () => void;
  onGiveUp: () => void;
}

export function GameControls({ canHint, onHint, onGiveUp }: GameControlsProps) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-3">
        <Button variant="secondary" onClick={onHint} disabled={!canHint} aria-describedby="hint-penalty">
          <span aria-hidden="true">💡</span>
          {t("hint")}
        </Button>
        <Button variant="danger" onClick={onGiveUp}>
          <span aria-hidden="true">🏳️</span>
          {t("giveUp")}
        </Button>
      </div>
      <p id="hint-penalty" className="text-center text-xs text-stone-500">
        {t("hintPenalty", { penalty: HINT_PENALTY })}
      </p>
    </div>
  );
}
