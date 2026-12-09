"use client";

import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import { HINT_PENALTY } from "@/features/espace-games/lib/game";
import { Button } from "../Button";
import { QuitButton } from "../QuitButton";

interface GameControlsProps {
  canHint: boolean;
  onHint: () => void;
  onGiveUp: () => void;
}

export function GameControls({ canHint, onHint, onGiveUp }: GameControlsProps) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col gap-2">
      <Button variant="secondary" onClick={onHint} disabled={!canHint} aria-describedby="hint-penalty">
        {t("hint")}
      </Button>
      <p id="hint-penalty" className="text-center text-xs text-gray-500">
        {t("hintPenalty", { penalty: HINT_PENALTY })}
      </p>
      <QuitButton label={t("giveUp")} onQuit={onGiveUp} className="self-center" />
    </div>
  );
}
