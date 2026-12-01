"use client";

import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import type { Player } from "@/features/espace-games/lib/duel";
import type { GuessError } from "@/features/espace-games/lib/game";
import { Card } from "../Card";
import { GuessInput } from "./GuessInput";
import { SecretChip } from "./SecretChip";
import { Spinner } from "../Spinner";

interface SecretSetupProps {
  length: number;
  mySecret: string | null;
  starter: Player;
  onChoose: (secret: string) => GuessError | null;
}

export function SecretSetup({ length, mySecret, starter, onChoose }: SecretSetupProps) {
  const { t } = useTranslation();
  const startsText = starter === "me" ? t("youStart") : t("opponentStarts");

  if (mySecret === null) {
    return (
      <div className="flex flex-col gap-3 motion-safe:animate-pop-in">
        <div>
          <h2 className="text-lg font-bold">{t("chooseSecret")}</h2>
          <p className="text-sm text-stone-600 dark:text-stone-400">
            {t("chooseSecretHint")} {startsText}
          </p>
        </div>
        <GuessInput length={length} onSubmit={onChoose} label={t("yourSecret")} submitLabel={t("lockSecret")} />
      </div>
    );
  }

  return (
    <Card className="flex flex-col items-center gap-4 text-center motion-safe:animate-pop-in">
      <SecretChip label={t("yourSecret")} secret={mySecret} />
      <p role="status" className="flex items-center gap-2 text-stone-600 dark:text-stone-400">
        <Spinner />
        {t("waitingForSecret")}
      </p>
      <p className="text-sm text-stone-500">{startsText}</p>
    </Card>
  );
}
