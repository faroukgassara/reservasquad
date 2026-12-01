"use client";

import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import type { Player } from "@/features/espace-games/lib/duel";
import type { GuessError } from "@/features/espace-games/lib/game";
import { GuessInput } from "./GuessInput";
import { SecretChip } from "./SecretChip";
import { Spinner } from "../Spinner";

interface DuelBoardProps {
  length: number;
  round: number;
  mySecret: string;
  turn: Player | null;
  iCracked: boolean;
  theyCracked: boolean;
  connected: boolean;
  onGuess: (guess: string) => GuessError | null;
}

export function DuelBoard({ length, round, mySecret, turn, iCracked, theyCracked, connected, onGuess }: DuelBoardProps) {
  const { t } = useTranslation();
  const myTurn = turn === "me";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-stone-100 px-5 py-3 dark:bg-stone-900/60">
        <p
          role="status"
          className={`flex items-center gap-2 text-lg font-bold ${myTurn ? "text-amber-600 dark:text-amber-400" : "text-stone-600 dark:text-stone-400"}`}
        >
          {myTurn ? (
            <span aria-hidden="true" className="size-2.5 rounded-full bg-amber-500 motion-safe:animate-pulse" />
          ) : (
            <Spinner />
          )}
          {myTurn ? t("yourTurn") : t("opponentTurn")}
        </p>
        <SecretChip label={t("yourSecret")} secret={mySecret} />
      </div>

      {(iCracked || theyCracked) && (
        <p role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-center font-medium text-amber-900 motion-safe:animate-pop-in dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          {iCracked ? t("lastChanceOpponent") : t("lastChanceYou")}
        </p>
      )}

      <GuessInput
        key={round}
        length={length}
        onSubmit={onGuess}
        submitDisabled={!myTurn || !connected}
        disabledNote={connected ? t("waitForTurn") : undefined}
      />
    </div>
  );
}
