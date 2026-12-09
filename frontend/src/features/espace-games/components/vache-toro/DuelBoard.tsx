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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gray-100 px-5 py-3">
        <p
          role="status"
          className={`flex items-center gap-2 text-lg font-bold ${myTurn ? "text-accent-600" : "text-gray-600"}`}
        >
          {myTurn ? (
            <span aria-hidden="true" className="size-2.5 rounded-full bg-accent-500 motion-safe:animate-pulse" />
          ) : (
            <Spinner />
          )}
          {myTurn ? t("yourTurn") : t("opponentTurn")}
        </p>
        <SecretChip label={t("yourSecret")} secret={mySecret} />
      </div>

      {(iCracked || theyCracked) && (
        <p role="alert" className="rounded-2xl border border-warning-200 bg-warning-50 px-4 py-3 text-center font-medium text-warning-900 motion-safe:animate-pop-in">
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
