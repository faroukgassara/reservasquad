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
    <div className="flex flex-col gap-1 rounded-2xl bg-gray-100 px-5 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p
          role="status"
          className={`flex items-center gap-2 text-lg font-bold ${myTurn ? "text-accent-600" : "text-gray-600"}`}
        >
          {myTurn ? (
            <span aria-hidden="true" className="size-2.5 rounded-full bg-accent-500 motion-safe:animate-pulse" />
          ) : (
            <Spinner />
          )}
          {myTurn ? t("yourTurn") : waitingText}
        </p>
        <p className="flex items-center gap-1.5 text-sm font-medium text-gray-600">
          <MarkIcon mark={myMark} className="size-5" />
          {t("youPlay", { mark: myMark })}
        </p>
      </div>
      {hint && <p className="text-sm text-gray-600">{hint}</p>}
    </div>
  );
}
