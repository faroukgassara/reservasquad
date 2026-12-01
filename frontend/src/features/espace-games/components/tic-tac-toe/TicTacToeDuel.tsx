"use client";

import { useRoomParam } from "@/features/espace-games/hooks/useRoomParam";
import { useTicTacToeDuel } from "@/features/espace-games/hooks/useTicTacToeDuel";
import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import { Button } from "../Button";
import { ConnectionLost } from "../ConnectionLost";
import { RoomLobby } from "../RoomLobby";
import { Spinner } from "../Spinner";
import { WaitingRoom } from "../WaitingRoom";
import { Board } from "./Board";
import { MoveAnnouncer } from "./MoveAnnouncer";
import { VariantPicker } from "./Pickers";
import { ResultCard } from "./ResultCard";
import { TurnBanner } from "./TurnBanner";

export function TicTacToeDuel() {
  const { t } = useTranslation();
  const inviteCode = useRoomParam();
  const room = useTicTacToeDuel();
  const { status, error, roomCode } = room.connection;
  const { duel, outcome } = room;
  const connected = status === "connected";

  if (status === "idle") {
    return (
      <RoomLobby
        intro={t("tttDuelIntro")}
        settings={<VariantPicker value={room.variant} onChange={room.setVariant} />}
        onCreate={room.createRoom}
        onJoin={room.joinRoom}
        error={error}
        inviteCode={inviteCode}
      />
    );
  }

  if (status === "connecting" || status === "waiting") {
    return <WaitingRoom roomCode={status === "waiting" ? roomCode : null} onCancel={room.leave} />;
  }

  return (
    <div className="flex flex-col gap-6">
      {status === "closed" && <ConnectionLost onBack={room.leave} />}

      {!duel && connected && (
        <p role="status" className="flex items-center justify-center gap-2 text-stone-600 dark:text-stone-400">
          <Spinner />
          {t("connecting")}
        </p>
      )}

      {duel && (
        <>
          {outcome ? (
            <ResultCard
              outcome={outcome}
              myMark={duel.myMark}
              note={
                connected &&
                duel.rematch.opponent &&
                !duel.rematch.me && (
                  <p role="status" className="font-medium text-amber-700 dark:text-amber-300">
                    {t("rematchOffered")}
                  </p>
                )
              }
            >
              <Button onClick={room.requestRematch} disabled={!connected || duel.rematch.me}>
                {duel.rematch.me ? t("rematchWaiting") : t("rematch")}
              </Button>
              <Button variant="secondary" onClick={room.leave}>
                {t("leaveRoom")}
              </Button>
            </ResultCard>
          ) : (
            <TurnBanner game={duel.game} myMark={duel.myMark} myTurn={room.myTurn} waitingText={t("opponentMoving")} />
          )}
          <Board key={duel.round} game={duel.game} interactive={room.myTurn && connected} onPlay={room.play} />
          <MoveAnnouncer game={duel.game} />
          {connected && !outcome && (
            <Button variant="secondary" onClick={room.leave} className="self-center">
              {t("leaveRoom")}
            </Button>
          )}
        </>
      )}
    </div>
  );
}
