"use client";

import { useRef, type KeyboardEvent } from "react";
import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import type { GameModeId } from "@/features/espace-games/lib/games";
import type { MessageKey } from "@/features/espace-games/lib/i18n";

export const modeLabels: Record<GameModeId, MessageKey> = {
  solo: "modeSolo",
  local: "modeLocal",
  duel: "modeDuel",
};

const icons: Record<GameModeId, string> = { solo: "🎯", local: "👥", duel: "⚔️" };

export const tabId = (mode: GameModeId) => `mode-tab-${mode}`;
export const panelId = (mode: GameModeId) => `mode-panel-${mode}`;

interface ModeTabsProps {
  modes: readonly GameModeId[];
  value: GameModeId;
  onChange: (mode: GameModeId) => void;
}

export function ModeTabs({ modes, value, onChange }: ModeTabsProps) {
  const { t } = useTranslation();
  const tabs = useRef<Partial<Record<GameModeId, HTMLButtonElement | null>>>({});

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const forward = (event.key === "ArrowRight") === (document.documentElement.dir !== "rtl");
    const next = modes[(modes.indexOf(value) + (forward ? 1 : modes.length - 1)) % modes.length];
    onChange(next);
    tabs.current?.[next]?.focus();
  }

  return (
    <div
      role="tablist"
      aria-label={t("modeLabel")}
      className="grid auto-cols-fr grid-flow-col gap-1 rounded-2xl bg-stone-200/70 p-1 dark:bg-stone-900"
    >
      {modes.map((mode) => {
        const selected = mode === value;
        return (
          <button
            key={mode}
            ref={(element) => {
              if (tabs.current) tabs.current[mode] = element;
            }}
            type="button"
            role="tab"
            id={tabId(mode)}
            aria-selected={selected}
            aria-controls={panelId(mode)}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(mode)}
            onKeyDown={handleKeyDown}
            className={`min-h-11 rounded-xl px-4 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-500/50 ${
              selected
                ? "bg-white text-stone-900 shadow-sm dark:bg-stone-700 dark:text-white"
                : "text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100"
            }`}
          >
            <span aria-hidden="true" className="me-1.5">
              {icons[mode]}
            </span>
            {t(modeLabels[mode])}
          </button>
        );
      })}
    </div>
  );
}
