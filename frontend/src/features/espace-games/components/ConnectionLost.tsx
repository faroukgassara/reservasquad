"use client";

import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import { Button } from "./Button";

export function ConnectionLost({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();

  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-3 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-4 text-center motion-safe:animate-pop-in sm:flex-row sm:justify-between sm:text-start dark:border-rose-900 dark:bg-rose-950/50"
    >
      <p className="font-medium text-rose-800 dark:text-rose-200">
        <span aria-hidden="true">🔌 </span>
        {t("connectionLost")}
      </p>
      <Button variant="secondary" onClick={onBack}>
        {t("backToLobby")}
      </Button>
    </div>
  );
}
