"use client";

import { useState } from "react";
import Icon from "@/components/Primitives/Icon/Icon";
import { ESize, IconComponentsEnum } from "@/Enum/Enum";
import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import { Button } from "./Button";
import { Card } from "./Card";
import { Spinner } from "./Spinner";

interface WaitingRoomProps {
  /** Shown once the host's room is registered and can be shared. */
  roomCode: string | null;
  onCancel: () => void;
}

export function WaitingRoom({ roomCode, onCancel }: WaitingRoomProps) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    if (!roomCode) return;
    const url = new URL(window.location.pathname, window.location.origin);
    url.searchParams.set("room", roomCode);
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access can be denied; the code is still visible to share manually.
    }
  }

  return (
    <Card className="flex flex-col items-center gap-5 text-center motion-safe:animate-pop-in">
      {roomCode && (
        <>
          <div>
            <p className="text-sm text-gray-600">{t("roomCode")}</p>
            <p dir="ltr" className="select-all font-mono text-4xl font-bold tracking-[0.3em] text-accent-600">
              {roomCode}
            </p>
          </div>
          <p className="text-gray-700">{t("shareRoom")}</p>
          <Button onClick={copyLink} className="w-full">
            {copied ? <Icon name={IconComponentsEnum.check} size={ESize.sm} color="text-white" /> : null}
            {copied ? t("copied") : t("copyLink")}
          </Button>
        </>
      )}
      <p role="status" className="flex items-center gap-2 text-gray-600">
        <Spinner />
        {roomCode ? t("waitingForOpponent") : t("connecting")}
      </p>
      <Button variant="secondary" onClick={onCancel} className="w-full">
        {t("cancel")}
      </Button>
    </Card>
  );
}
