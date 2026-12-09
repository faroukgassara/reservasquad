"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import { searchPlayers, type PlayerIndex } from "@/features/espace-games/lib/tiki-taka-toe";
import { Button } from "../Button";

const MAX_RESULTS = 8;

interface PlayerPickerProps {
  index: PlayerIndex;
  /** e.g. "Name a player for Arsenal × France". */
  prompt: string;
  /** The player already on the square when stealing; they can't be named again. */
  excludeId?: string;
  onPick: (playerId: string) => void;
  onCancel: () => void;
}

/** A search box with a list of matching players. Picking one submits the answer. */
export function PlayerPicker({ index, prompt, excludeId, onPick, onCancel }: PlayerPickerProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const inputId = useId();

  // The picker opens right after the player chooses a square, so typing can start at once.
  useEffect(() => {
    input.current?.focus();
  }, []);
  const listId = useId();
  const optionId = (position: number) => `${listId}-${position}`;

  const results = searchPlayers(index, query, MAX_RESULTS + 1)
    .filter((player) => index.dataset.players[player].id !== excludeId)
    .slice(0, MAX_RESULTS);
  const open = query.trim() !== "";

  function pick(position: number) {
    const player = results[position];
    if (player !== undefined) onPick(index.dataset.players[player].id);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (results.length) setActive((active + (event.key === "ArrowDown" ? 1 : results.length - 1)) % results.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      pick(active);
    } else if (event.key === "Escape") {
      event.preventDefault();
      onCancel();
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-accent-200 bg-primary-25 p-4 motion-safe:animate-pop-in">
      <label htmlFor={inputId} className="font-semibold">
        {prompt}
      </label>
      <div className="relative">
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && results.length ? optionId(active) : undefined}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          ref={input}
          placeholder={t("searchPlayer")}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={handleKeyDown}
          className="min-h-11 w-full rounded-xl border border-gray-300 bg-white px-4 text-base focus:border-primary-500 focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-500"
        />
        <ul
          id={listId}
          role="listbox"
          aria-label={t("searchPlayer")}
          hidden={!open}
          className="mt-2 flex max-h-72 flex-col overflow-y-auto rounded-xl border border-gray-200 bg-white p-1"
        >
          {results.map((player, position) => (
            <li
              key={player}
              id={optionId(position)}
              role="option"
              aria-selected={position === active}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActive(position)}
              onClick={() => pick(position)}
              className={`cursor-pointer rounded-lg px-3 py-2.5 ${
                position === active ? "bg-primary-500 text-white" : "hover:bg-gray-100"
              }`}
            >
              {index.dataset.players[player].name}
            </li>
          ))}
          {results.length === 0 && (
            <li role="presentation" className="px-3 py-2.5 text-gray-500">
              {t("noPlayersFound")}
            </li>
          )}
        </ul>
      </div>
      <Button variant="secondary" onClick={onCancel} className="self-end">
        {t("cancel")}
      </Button>
    </div>
  );
}
