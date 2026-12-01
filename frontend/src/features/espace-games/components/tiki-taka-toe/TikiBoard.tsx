"use client";

import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import {
  canTarget,
  cellCategories,
  getAnswers,
  getTikiOutcome,
  type CategoryType,
  type PlayerIndex,
  type TikiState,
} from "@/features/espace-games/lib/tiki-taka-toe";
import { MarkIcon } from "../tic-tac-toe/MarkIcon";

const typeIcons: Record<CategoryType, string> = { league: "🏆", club: "🛡️", nation: "🌍", award: "🏅", position: "🎽" };

const claimStyles = {
  X: "border-rose-300 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/50",
  O: "border-sky-300 bg-sky-50 dark:border-sky-900 dark:bg-sky-950/50",
};

export function CategoryLabel({ index, category }: { index: PlayerIndex; category: number }) {
  const { locale } = useTranslation();
  const { type, name } = index.dataset.categories[category];
  return (
    <div className="flex h-full flex-col items-center justify-center gap-0.5 rounded-xl bg-stone-100 px-1 py-2 text-center dark:bg-stone-800/70">
      <span aria-hidden="true" className="text-base leading-none">
        {typeIcons[type]}
      </span>
      <span className="text-[11px] leading-tight font-bold break-words sm:text-xs">{name[locale]}</span>
    </div>
  );
}

interface TikiBoardProps {
  index: PlayerIndex;
  game: TikiState;
  interactive: boolean;
  selected: number | null;
  onSelect: (cell: number) => void;
}

export function TikiBoard({ index, game, interactive, selected, onSelect }: TikiBoardProps) {
  const { t, locale } = useTranslation();
  const outcome = getTikiOutcome(game);
  const { categories, players } = index.dataset;
  const playerName = (id: string) => players[index.byId.get(id) ?? -1]?.name ?? id;

  return (
    <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
      <div aria-hidden="true" className="flex items-center justify-center text-3xl">
        ⚽
      </div>
      {game.grid.cols.map((col) => (
        <CategoryLabel key={col} index={index} category={col} />
      ))}
      {game.grid.rows.map((row, rowPosition) => [
        <CategoryLabel key={`row-${row}`} index={index} category={row} />,
        ...game.grid.cols.map((col, colPosition) => {
          const cell = rowPosition * 3 + colPosition;
          const claim = game.cells[cell];
          const enabled = interactive && canTarget(game, cell);
          const winning = outcome?.line?.includes(cell) ?? false;
          const [rowName, colName] = cellCategories(game.grid, cell).map((category) => categories[category].name[locale]);
          const examples = outcome && !claim ? getAnswers(index, row, col).slice(0, 2) : [];
          return (
            <button
              key={cell}
              type="button"
              disabled={!enabled}
              aria-pressed={selected === cell}
              aria-label={t("tikiCell", {
                row: rowName,
                col: colName,
                state: claim ? t("tikiClaimedBy", { mark: claim.mark, player: playerName(claim.playerId) }) : t("cellEmpty"),
              })}
              onClick={() => onSelect(cell)}
              className={`relative flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border-2 p-1 text-center transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-500/50 ${
                claim ? claimStyles[claim.mark] : "border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900"
              } ${selected === cell ? "ring-4 ring-amber-500" : ""} ${winning ? "ring-4 ring-amber-400 motion-safe:animate-pop-in" : ""} ${
                enabled ? "cursor-pointer hover:border-amber-400 dark:hover:border-amber-600" : ""
              } ${enabled && claim ? "border-dashed" : ""}`}
            >
              {claim ? (
                <>
                  <MarkIcon mark={claim.mark} className="size-5 sm:size-6" />
                  <span className="line-clamp-2 text-[11px] leading-tight font-semibold sm:text-xs">{playerName(claim.playerId)}</span>
                </>
              ) : examples.length > 0 ? (
                <span className="text-[10px] leading-tight text-stone-500 sm:text-[11px] dark:text-stone-400">
                  {t("exampleAnswers", { players: examples.map((player) => players[player].name).join(", ") })}
                </span>
              ) : (
                enabled && (
                  <span aria-hidden="true" className="text-2xl font-light text-stone-300 dark:text-stone-600">
                    +
                  </span>
                )
              )}
            </button>
          );
        }),
      ])}
    </div>
  );
}
