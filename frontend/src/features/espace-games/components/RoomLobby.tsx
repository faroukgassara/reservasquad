"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import type { PeerError } from "@/features/espace-games/hooks/usePeerConnection";
import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import type { MessageKey } from "@/features/espace-games/lib/i18n";
import { ROOM_CODE_LENGTH, isValidRoomCode, normalizeRoomCode } from "@/features/espace-games/lib/room";
import { Button } from "./Button";
import { Card } from "./Card";

const connectionErrors: Record<PeerError, MessageKey> = {
  "room-not-found": "errorRoomNotFound",
  network: "errorNetwork",
};

interface RoomLobbyProps {
  intro: string;
  /** Game settings the host picks before creating a room. */
  settings?: ReactNode;
  onCreate: () => void;
  onJoin: (code: string) => void;
  error: PeerError | null;
  /** Room code from an invite link, used to prefill the join form. */
  inviteCode: string | null;
}

export function RoomLobby({ intro, settings, onCreate, onJoin, error, inviteCode }: RoomLobbyProps) {
  const { t } = useTranslation();
  const [code, setCode] = useState<string | null>(null);
  const [invalidCode, setInvalidCode] = useState(false);
  const inputId = useId();
  const errorId = useId();
  const value = code ?? inviteCode ?? "";

  function handleJoin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = normalizeRoomCode(value);
    if (!isValidRoomCode(normalized)) {
      setInvalidCode(true);
      return;
    }
    setInvalidCode(false);
    onJoin(normalized);
  }

  const message = invalidCode
    ? t("errorRoomCode", { length: ROOM_CODE_LENGTH })
    : error
      ? t(connectionErrors[error])
      : "";

  return (
    <Card className="flex flex-col gap-6 motion-safe:animate-pop-in">
      <p className="text-gray-700">{intro}</p>

      <div className="flex flex-col gap-4">
        {settings}
        <Button onClick={onCreate} className="w-full text-lg">
          {t("createRoom")}
        </Button>
      </div>

      <div className="flex items-center gap-3 text-sm text-gray-500" aria-hidden="true">
        <span className="h-px flex-1 bg-gray-200" />
        {t("or")}
        <span className="h-px flex-1 bg-gray-200" />
      </div>

      <form onSubmit={handleJoin} noValidate className="flex flex-col gap-2">
        <label htmlFor={inputId} className="text-sm font-medium text-gray-600">
          {t("joinRoom")} · {t("roomCode")}
        </label>
        <div className="flex gap-2">
          <input
            id={inputId}
            value={value}
            onChange={(event) => {
              setCode(event.target.value);
              setInvalidCode(false);
            }}
            dir="ltr"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={ROOM_CODE_LENGTH + 2}
            placeholder="ABC234"
            aria-invalid={invalidCode || error === "room-not-found"}
            aria-describedby={message ? errorId : undefined}
            className="min-h-11 w-full min-w-0 rounded-xl border-2 border-gray-200 bg-gray-50 px-4 text-center font-mono text-xl font-bold uppercase tracking-[0.3em] placeholder:text-gray-300 focus:border-primary-500 focus:outline-none focus:ring-4 focus:ring-primary-500"
          />
          <Button type="submit" variant="secondary">
            {t("join")}
          </Button>
        </div>
        <p id={errorId} role="alert" className="min-h-5 text-sm font-medium text-danger-700">
          {message}
        </p>
      </form>
    </Card>
  );
}
