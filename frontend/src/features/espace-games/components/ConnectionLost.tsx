"use client";

import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import { Button } from "./Button";

export function ConnectionLost({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();

  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-3 rounded-2xl border border-danger-300 bg-danger-25 px-4 py-4 text-center motion-safe:animate-pop-in sm:flex-row sm:justify-between sm:text-start"
    >
      <p className="font-medium text-danger-700">
        {t("connectionLost")}
      </p>
      <Button variant="secondary" onClick={onBack}>
        {t("backToLobby")}
      </Button>
    </div>
  );
}
