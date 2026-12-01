"use client";

import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import type { Mark, TttState } from "@/features/espace-games/lib/tic-tac-toe";
import { Spinner } from "../Spinner";
import { MarkIcon } from "./MarkIcon";

interface TurnBannerProps {
  game: TttState;
  myMark: Mark;
  myTurn: boolean;
  /** Shown while the other side is moving, e.g. "Computer is thinking…". */
  waitingText: string;
}

export function TurnBanner({ game, myMark, myTurn, waitingText }: TurnBannerProps) {
  const { t } = useTranslation();
  const hint = game.variant === "ultimate" && myTurn ? t(game.forcedBoard === null ? "playAnywhere" : "playHighlighted") : null;

  return (
    <div className="flex flex-col gap-1 rounded-2xl bg-stone-100 px-5 py-3 dark:bg-stone-900/60">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p
          role="status"
          className={`flex items-center gap-2 text-lg font-bold ${myTurn ? "text-amber-600 dark:text-amber-400" : "text-stone-600 dark:text-stone-400"}`}
        >
          {myTurn ? (
            <span aria-hidden="true" className="size-2.5 rounded-full bg-amber-500 motion-safe:animate-pulse" />
          ) : (
            <Spinner />
          )}
          {myTurn ? t("yourTurn") : waitingText}
        </p>
        <p className="flex items-center gap-1.5 text-sm font-medium text-stone-600 dark:text-stone-400">
          <MarkIcon mark={myMark} className="size-5" />
          {t("youPlay", { mark: myMark })}
        </p>
      </div>
      {hint && <p className="text-sm text-stone-600 dark:text-stone-400">{hint}</p>}
    </div>
  );
}
