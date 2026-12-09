"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import ConfirmationModal from "@/components/Modals/ConfirmationModal/ConfirmationModal";
import { IconComponentsEnum } from "@/Enum/Enum";
import { useRouter } from "@/i18n/navigation";
import EspacePageHeader from "@/components/Organisms/Espace/EspacePageHeader";
import { useRoomParam } from "@/features/espace-games/hooks/useRoomParam";
import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import { getGame, type GameModeId, type GameSlug } from "@/features/espace-games/lib/games";
import { Routes } from "@/lib/routes";
import { GameProgressContext } from "./GameProgress";
import { ModeTabs, panelId, tabId } from "./ModeTabs";

interface GameShellProps {
  slug: GameSlug;
  /** One panel for each mode listed for the game in `lib/games.ts`. */
  panels: Partial<Record<GameModeId, ReactNode>>;
}

export function GameShell({ slug, panels }: GameShellProps) {
  const { t } = useTranslation();
  const tCommon = useTranslations("common");
  const router = useRouter();
  const game = getGame(slug);
  // How many games are under way; any makes leaving the page ask first.
  const [underWay, setUnderWay] = useState(0);
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  const register = useCallback(() => {
    setUnderWay((n) => n + 1);
    return () => setUnderWay((n) => n - 1);
  }, []);

  useEffect(() => {
    if (underWay === 0) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    // Capture phase on the document runs before the router handles a link (back arrow, menu).
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor || (anchor.target && anchor.target !== "_self")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
      event.preventDefault();
      event.stopPropagation();
      setLeaveTo(`${url.pathname}${url.search}${url.hash}`);
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", onClick, true);
    };
  }, [underWay]);
  const roomParam = useRoomParam();
  const [selectedMode, setSelectedMode] = useState<GameModeId | null>(null);
  // Invite links (?room=CODE) open the 1v1 tab until the player picks a tab themselves.
  const mode = selectedMode ?? (roomParam && game.modes.includes("duel") ? "duel" : game.modes[0]);

  return (
    <GameProgressContext.Provider value={register}>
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
      {leaveTo ? (
        <ConfirmationModal
          overlay
          danger
          icon={IconComponentsEnum.alert}
          title={t("quitTitle")}
          description={t("quitBody")}
          cancelBtnText={t("keepPlaying")}
          submitBtnText={tCommon("back")}
          onCancel={() => setLeaveTo(null)}
          onSubmit={() => {
            const target = leaveTo;
            setLeaveTo(null);
            router.push(target);
          }}
        />
      ) : null}
    </div>
    </GameProgressContext.Provider>
  );
}
