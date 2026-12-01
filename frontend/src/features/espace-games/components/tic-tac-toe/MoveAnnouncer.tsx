"use client";

import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import type { TttState } from "@/features/espace-games/lib/tic-tac-toe";

/** Announces each move to screen readers, including the opponent's. */
export function MoveAnnouncer({ game }: { game: TttState }) {
  const { t } = useTranslation();
  const move = game.lastMove;
  const mark = move && game.boards[move.board][move.cell];
  const text =
    move && mark
      ? t(game.variant === "ultimate" ? "lastMoveUltimate" : "lastMove", {
          mark,
          board: move.board + 1,
          row: Math.floor(move.cell / 3) + 1,
          column: (move.cell % 3) + 1,
        })
      : "";

  return (
    <p aria-live="polite" className="sr-only">
      {text}
    </p>
  );
}
