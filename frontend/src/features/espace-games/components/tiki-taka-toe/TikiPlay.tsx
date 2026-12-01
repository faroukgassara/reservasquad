"use client";

import { useState } from "react";
import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import type { Mark } from "@/features/espace-games/lib/tic-tac-toe";
import {
  canTarget,
  cellCategories,
  getTikiOutcome,
  type PlayerIndex,
  type TikiAction,
  type TikiState,
} from "@/features/espace-games/lib/tiki-taka-toe";
import { Button } from "../Button";
import { Spinner } from "../Spinner";
import { MarkIcon } from "../tic-tac-toe/MarkIcon";
import { PlayerPicker } from "./PlayerPicker";
import { TikiBoard } from "./TikiBoard";

interface TikiPlayProps {
  index: PlayerIndex;
  game: TikiState;
  /** Whether this device may act right now. */
  interactive: boolean;
  /** e.g. "X to play" or "Your turn". */
  status: string;
  /** In 1v1, the mark this device plays. */
  myMark?: Mark;
  onAction: (action: TikiAction) => void;
}

/** The grid, the player search and the turn bar for one game. */
export function TikiPlay({ index, game, interactive, status, myMark, onAction }: TikiPlayProps) {
  const { t, locale } = useTranslation();
  const [selected, setSelected] = useState<number | null>(null);
  const outcome = getTikiOutcome(game);
  const picking = interactive && selected !== null && canTarget(game, selected) ? selected : null;
  const { categories, players } = index.dataset;

  function act(action: TikiAction) {
    setSelected(null);
    onAction(action);
  }

  const cellNames = (cell: number) => {
    const [row, col] = cellCategories(game.grid, cell).map((category) => categories[category].name[locale]);
    return { row, col };
  };

  const event = game.lastEvent;
  const eventText = !event
    ? ""
    : event.kind === "skipped"
      ? t("eventSkipped", { mark: event.mark })
      : t(eventKeys[event.kind], {
          mark: event.mark,
          player: players[index.byId.get(event.playerId) ?? -1]?.name ?? "",
          ...cellNames(event.cell),
        });

  return (
    <div className="flex flex-col gap-4">
      {!outcome && (
        <div className="flex flex-col gap-2 rounded-2xl bg-stone-100 px-5 py-3 dark:bg-stone-900/60">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p
              role="status"
              className={`flex items-center gap-2 text-lg font-bold ${interactive ? "text-amber-600 dark:text-amber-400" : "text-stone-600 dark:text-stone-400"}`}
            >
              {interactive ? (
                <span aria-hidden="true" className="size-2.5 rounded-full bg-amber-500 motion-safe:animate-pulse" />
              ) : (
                <Spinner />
              )}
              <MarkIcon mark={game.turn} className="size-5" />
              {status}
            </p>
            {myMark && (
              <p className="flex items-center gap-1.5 text-sm font-medium text-stone-600 dark:text-stone-400">
                <MarkIcon mark={myMark} className="size-5" />
                {t("youPlay", { mark: myMark })}
              </p>
            )}
          </div>
          {(game.steals.X > 0 || game.steals.O > 0) && (
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-stone-600 dark:text-stone-400">
              {(["X", "O"] as const).map((mark) => (
                <span key={mark}>{t("stealsLeft", { mark, count: game.steals[mark] })}</span>
              ))}
            </p>
          )}
        </div>
      )}

      <TikiBoard index={index} game={game} interactive={interactive} selected={picking} onSelect={setSelected} />

      {picking !== null && (
        <PlayerPicker
          key={picking}
          index={index}
          prompt={t(game.cells[picking] ? "stealPlayer" : "pickPlayer", cellNames(picking))}
          excludeId={game.cells[picking]?.playerId}
          onPick={(playerId) => act({ type: "guess", cell: picking, playerId })}
          onCancel={() => setSelected(null)}
        />
      )}

      {/* Always rendered so screen readers hear every move, including the opponent's. */}
      <p
        role="status"
        className={event ? `rounded-xl px-4 py-2.5 text-center text-sm font-medium ${eventStyles[event.kind]}` : "sr-only"}
      >
        {eventText}
      </p>

      {interactive && picking === null && (
        <Button variant="secondary" onClick={() => act({ type: "skip" })} className="self-center">
          {t("skipTurn")}
        </Button>
      )}
    </div>
  );
}

const eventKeys = { claimed: "eventClaimed", stolen: "eventStolen", wrong: "eventWrong" } as const;

const eventStyles = {
  claimed: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200",
  stolen: "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200",
  wrong: "bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200",
  skipped: "bg-stone-100 text-stone-700 dark:bg-stone-900 dark:text-stone-300",
};
