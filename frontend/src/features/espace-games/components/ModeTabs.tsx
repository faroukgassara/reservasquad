"use client";

import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import type { GameModeId } from "@/features/espace-games/lib/games";
import type { MessageKey } from "@/features/espace-games/lib/i18n";
import { Tabs, panelId as panelIdIn, tabId as tabIdIn } from "./Tabs";

export const modeLabels: Record<GameModeId, MessageKey> = {
  solo: "modeSolo",
  local: "modeLocal",
  duel: "modeDuel",
};

const GROUP = "mode";
export const tabId = (mode: GameModeId) => tabIdIn(GROUP, mode);
export const panelId = (mode: GameModeId) => panelIdIn(GROUP, mode);

interface ModeTabsProps {
  modes: readonly GameModeId[];
  value: GameModeId;
  onChange: (mode: GameModeId) => void;
}

export function ModeTabs({ modes, value, onChange }: ModeTabsProps) {
  const { t } = useTranslation();

  return (
    <Tabs
      id={GROUP}
      label={t("modeLabel")}
      tabs={modes.map((mode) => ({ value: mode, label: t(modeLabels[mode]) }))}
      value={value}
      onChange={onChange}
    />
  );
}
