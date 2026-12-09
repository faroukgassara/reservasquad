"use client";

import { useState, type ReactNode } from "react";
import EspacePageHeader from "@/components/Organisms/Espace/EspacePageHeader";
import { useRoomParam } from "@/features/espace-games/hooks/useRoomParam";
import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import { getGame, type GameModeId, type GameSlug } from "@/features/espace-games/lib/games";
import { Routes } from "@/lib/routes";
import { ModeTabs, panelId, tabId } from "./ModeTabs";

interface GameShellProps {
  slug: GameSlug;
  /** One panel for each mode listed for the game in `lib/games.ts`. */
  panels: Partial<Record<GameModeId, ReactNode>>;
}

export function GameShell({ slug, panels }: GameShellProps) {
  const { t } = useTranslation();
  const game = getGame(slug);
  const roomParam = useRoomParam();
  const [selectedMode, setSelectedMode] = useState<GameModeId | null>(null);
  // Invite links (?room=CODE) open the 1v1 tab until the player picks a tab themselves.
  const mode = selectedMode ?? (roomParam && game.modes.includes("duel") ? "duel" : game.modes[0]);

  return (
    <div className={`mx-auto flex w-full flex-col gap-6 ${slug === "chkobba" ? "max-w-2xl" : "max-w-xl"}`}>
      <EspacePageHeader title={t(game.title)} subtitle={t(game.tagline)} backHref={Routes.Espace.games} />
      <div className="flex flex-col gap-6">
        <ModeTabs modes={game.modes} value={mode} onChange={setSelectedMode} />
        {/* Every mode stays mounted so switching tabs keeps a game or a 1v1 connection alive. */}
        {game.modes.map((id) => (
          <div key={id} role="tabpanel" id={panelId(id)} aria-labelledby={tabId(id)} hidden={mode !== id}>
            {panels[id]}
          </div>
        ))}
      </div>
    </div>
  );
}
