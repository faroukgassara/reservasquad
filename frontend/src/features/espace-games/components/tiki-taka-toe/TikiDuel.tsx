"use client";

import { useRoomParam } from "@/features/espace-games/hooks/useRoomParam";
import { useTikiDuel } from "@/features/espace-games/hooks/useTikiDuel";
import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import type { PlayerIndex } from "@/features/espace-games/lib/tiki-taka-toe";
import { Button } from "../Button";
import { ConnectionLost } from "../ConnectionLost";
import { RoomLobby } from "../RoomLobby";
import { Spinner } from "../Spinner";
import { WaitingRoom } from "../WaitingRoom";
import { ResultCard } from "../tic-tac-toe/ResultCard";
import { TikiPlay } from "./TikiPlay";
import { DataCredit, TikiDataGate, TikiSettings } from "./TikiSetup";

export function TikiDuel() {
  return <TikiDataGate>{(index) => <DuelRoom index={index} />}</TikiDataGate>;
}

function DuelRoom({ index }: { index: PlayerIndex }) {
  const { t } = useTranslation();
  const inviteCode = useRoomParam();
  const room = useTikiDuel(index);
  const { status, error, roomCode } = room.connection;
  const { duel, outcome } = room;
  const connected = status === "connected";

  if (status === "idle") {
    return (
      <div className="flex flex-col gap-6">
        <RoomLobby
          intro={t("tikiDuelIntro")}
          settings={
            <TikiSettings
              index={index}
              league={room.league}
              onLeagueChange={room.setLeague}
              steals={room.steals}
              onStealsChange={room.setSteals}
            />
          }
          onCreate={room.createRoom}
          onJoin={room.joinRoom}
          error={error}
          inviteCode={inviteCode}
        />
        <DataCredit />
      </div>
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
          {outcome && (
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
          )}
          <TikiPlay
            key={duel.round}
            index={index}
            game={duel.game}
            interactive={room.myTurn && connected}
            status={room.myTurn ? t("yourTurn") : t("opponentMoving")}
            myMark={duel.myMark}
            onAction={room.act}
          />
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
