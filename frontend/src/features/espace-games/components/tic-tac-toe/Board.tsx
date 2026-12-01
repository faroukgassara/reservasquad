"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import { getBoardStatus, getOutcome, getPlayableBoards, type Move, type TttState } from "@/features/espace-games/lib/tic-tac-toe";
import { MarkIcon } from "./MarkIcon";

const ARROWS: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

interface BoardProps {
  game: TttState;
  /** Whether the local player may move right now. */
  interactive: boolean;
  onPlay: (move: Move) => void;
}

/** Ultimate uses a 9×9 grid of cells for keyboard navigation; Classic uses 3×3. */
function toMove(ultimate: boolean, row: number, col: number): Move {
  if (!ultimate) return { board: 0, cell: row * 3 + col };
  return { board: Math.floor(row / 3) * 3 + Math.floor(col / 3), cell: (row % 3) * 3 + (col % 3) };
}

export function Board({ game, interactive, onPlay }: BoardProps) {
  const { t } = useTranslation();
  const ultimate = game.variant === "ultimate";
  const size = ultimate ? 9 : 3;
  const [focused, setFocused] = useState({ row: Math.floor(size / 2), col: Math.floor(size / 2) });
  const cells = useRef(new Map<string, HTMLButtonElement>());

  const outcome = getOutcome(game);
  const winningLine = outcome?.line ?? null;
  const playableBoards = new Set(getPlayableBoards(game));

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const delta = ARROWS[event.key];
    if (!delta) return;
    event.preventDefault();
    const row = Math.min(size - 1, Math.max(0, focused.row + delta[0]));
    const col = Math.min(size - 1, Math.max(0, focused.col + delta[1]));
    setFocused({ row, col });
    cells.current?.get(`${row}-${col}`)?.focus();
  }

  function renderCell(row: number, col: number) {
    const move = toMove(ultimate, row, col);
    const mark = game.boards[move.board][move.cell];
    const legal = interactive && mark === null && playableBoards.has(move.board);
    const isLast = game.lastMove?.board === move.board && game.lastMove.cell === move.cell;
    const inWinningLine = !ultimate && winningLine?.includes(move.cell);

    return (
      <button
        key={`${row}-${col}`}
        ref={(element) => {
          if (!cells.current) return;
          if (element) cells.current.set(`${row}-${col}`, element);
          else cells.current.delete(`${row}-${col}`);
        }}
        type="button"
        tabIndex={focused.row === row && focused.col === col ? 0 : -1}
        aria-label={t("cellLabel", {
          row: (move.cell - (move.cell % 3)) / 3 + 1,
          column: (move.cell % 3) + 1,
          state: mark ?? t("cellEmpty"),
        })}
        aria-disabled={!legal}
        onClick={() => legal && onPlay(move)}
        onFocus={() => setFocused({ row, col })}
        className={`group flex aspect-square items-center justify-center transition focus-visible:z-10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-500/60 ${
          ultimate ? "rounded-md" : "rounded-2xl border border-stone-200 dark:border-stone-700"
        } ${inWinningLine ? "bg-amber-200 dark:bg-amber-800/70" : "bg-white dark:bg-stone-900"} ${
          legal ? "cursor-pointer hover:bg-amber-50 dark:hover:bg-stone-800" : "cursor-default"
        } ${isLast ? "ring-2 ring-stone-400 dark:ring-stone-500" : ""}`}
      >
        {mark ? (
          <MarkIcon mark={mark} className="size-3/4 motion-safe:animate-pop-in" />
        ) : (
          legal && <MarkIcon mark={game.turn} className="size-3/4 opacity-0 transition group-hover:opacity-25" />
        )}
      </button>
    );
  }

  if (!ultimate) {
    return (
      <div
        dir="ltr"
        role="group"
        aria-label={t("gameBoard")}
        onKeyDown={handleKeyDown}
        className="mx-auto grid w-full max-w-xs grid-cols-3 gap-2"
      >
        {Array.from({ length: 9 }, (_, index) => renderCell(Math.floor(index / 3), index % 3))}
      </div>
    );
  }

  return (
    <div
      dir="ltr"
      role="group"
      aria-label={t("gameBoard")}
      onKeyDown={handleKeyDown}
      className="mx-auto grid w-full max-w-md grid-cols-3 gap-2 sm:gap-3"
    >
      {game.boards.map((boardCells, board) => {
        const status = getBoardStatus(boardCells);
        const label =
          status === "draw"
            ? t("boardDrawn", { board: board + 1 })
            : status
              ? t("boardWonBy", { board: board + 1, mark: status })
              : t("smallBoard", { board: board + 1 });
        const background = winningLine?.includes(board)
          ? "bg-amber-300 dark:bg-amber-700"
          : playableBoards.has(board)
            ? "bg-amber-200 ring-2 ring-amber-400 dark:bg-amber-900/70 dark:ring-amber-600"
            : "bg-stone-200 dark:bg-stone-800";
        const dimmed = !outcome && status === null && !playableBoards.has(board);
        const boardRow = Math.floor(board / 3) * 3;
        const boardCol = (board % 3) * 3;

        return (
          <div
            key={board}
            role="group"
            aria-label={label}
            className={`relative grid grid-cols-3 gap-0.5 rounded-xl p-1 transition sm:gap-1 sm:p-1.5 ${background} ${dimmed ? "opacity-60" : ""}`}
          >
            {Array.from({ length: 9 }, (_, cell) => renderCell(boardRow + Math.floor(cell / 3), boardCol + (cell % 3)))}
            {status && status !== "draw" && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl bg-white/75 motion-safe:animate-pop-in dark:bg-stone-900/75"
              >
                <MarkIcon mark={status} className="size-4/5" />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
