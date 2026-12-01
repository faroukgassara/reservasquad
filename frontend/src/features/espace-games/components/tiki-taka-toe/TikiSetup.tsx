"use client";

import { useId, type ReactNode } from "react";
import { useTikiData } from "@/features/espace-games/hooks/useTikiData";
import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import { getLeagues, type LeagueFilter, type PlayerIndex } from "@/features/espace-games/lib/tiki-taka-toe";
import { Button } from "../Button";
import { Spinner } from "../Spinner";

/** Shows a loader until the player list is available. */
export function TikiDataGate({ children }: { children: (index: PlayerIndex) => ReactNode }) {
  const { t } = useTranslation();
  const { index, failed, retry } = useTikiData();
  if (index) return children(index);
  if (failed) {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 py-10 text-center">
        <p className="font-medium text-rose-700 dark:text-rose-300">{t("loadError")}</p>
        <Button onClick={retry}>{t("retry")}</Button>
      </div>
    );
  }
  return (
    <p role="status" className="flex items-center justify-center gap-2 py-10 text-stone-600 dark:text-stone-400">
      <Spinner />
      {t("loadingPlayers")}
    </p>
  );
}

export function TikiRules() {
  const { t } = useTranslation();
  const titleId = useId();
  return (
    <section aria-labelledby={titleId}>
      <h2 id={titleId} className="mb-3 text-lg font-bold">
        {t("rulesTitle")}
      </h2>
      <ul className="flex list-disc flex-col gap-2 ps-5 text-stone-700 marker:text-amber-500 dark:text-stone-300">
        {(["tikiRule1", "tikiRule2", "tikiRule3", "tikiRuleSteals"] as const).map((rule) => (
          <li key={rule}>{t(rule)}</li>
        ))}
      </ul>
    </section>
  );
}

interface TikiSettingsProps {
  index: PlayerIndex;
  league: LeagueFilter;
  onLeagueChange: (league: LeagueFilter) => void;
  steals: boolean;
  onStealsChange: (steals: boolean) => void;
}

export function TikiSettings({ index, league, onLeagueChange, steals, onStealsChange }: TikiSettingsProps) {
  const { t, locale } = useTranslation();
  const selectId = useId();
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <label htmlFor={selectId} className="text-sm font-medium text-stone-600 dark:text-stone-400">
          {t("leagues")}
        </label>
        <select
          id={selectId}
          value={league}
          onChange={(event) => onLeagueChange(event.target.value)}
          className="min-h-11 rounded-xl border border-stone-300 bg-white px-3 font-semibold focus:border-amber-500 focus:outline-none focus-visible:ring-4 focus-visible:ring-amber-500/40 dark:border-stone-700 dark:bg-stone-900"
        >
          <option value="all">{t("allLeagues")}</option>
          {getLeagues(index).map((position) => {
            const category = index.dataset.categories[position];
            return (
              <option key={category.id} value={category.id}>
                {category.name[locale]}
              </option>
            );
          })}
        </select>
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
        <input
          type="checkbox"
          checked={steals}
          onChange={(event) => onStealsChange(event.target.checked)}
          className="size-5 accent-amber-500"
        />
        {t("allowSteals")}
      </label>
    </div>
  );
}

export function DataCredit() {
  const { t } = useTranslation();
  return <p className="text-center text-xs text-stone-500 dark:text-stone-500">{t("dataCredit")}</p>;
}
