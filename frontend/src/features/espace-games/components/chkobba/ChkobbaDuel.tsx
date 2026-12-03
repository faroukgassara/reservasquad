"use client";

import { useChkobbaDuel } from "@/features/espace-games/hooks/useChkobbaDuel";
import { useRoomParam } from "@/features/espace-games/hooks/useRoomParam";
import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import { Button } from "../Button";
import { ConnectionLost } from "../ConnectionLost";
import { RoomLobby } from "../RoomLobby";
import { Spinner } from "../Spinner";
import { WaitingRoom } from "../WaitingRoom";
import { ChkobbaBoard } from "./ChkobbaBoard";
import { RoundSummary } from "./RoundSummary";

export function ChkobbaDuel() {
  const { t } = useTranslation();
  const inviteCode = useRoomParam();
  const room = useChkobbaDuel();
  const { status, error, roomCode } = room.connection;
  const { view } = room;
  const connected = status === "connected";

  if (status === "idle") {
    return (
      <RoomLobby
        intro={t("chkDuelIntro")}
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

  const myTurn = Boolean(view && view.phase === "playing" && view.turn === view.mySeat && connected);

  return (
    <div className="flex flex-col gap-6">
      {status === "closed" && <ConnectionLost onBack={room.leave} />}

      {!view && connected && (
        <p role="status" className="flex items-center justify-center gap-2 text-stone-600 dark:text-stone-400">
          <Spinner />
          {t("connecting")}
        </p>
      )}

      {view && (view.phase === "roundEnd" || view.phase === "matchEnd") && view.lastBreakdown ? (
        <RoundSummary
          breakdown={view.lastBreakdown}
          matchScore={view.matchScore}
          phase={view.phase}
          winner={view.winner}
          myTeam={view.mySeat}
          onContinue={view.phase === "matchEnd" ? room.rematch : room.nextRound}
          onQuit={room.leave}
          continueLabel={view.phase === "matchEnd" ? t("rematch") : t("chkNextRound")}
        />
      ) : null}

      {view && view.phase === "playing" ? (
        <>
          <ChkobbaBoard source={{ kind: "view", view }} interactive={myTurn} onPlay={room.play} />
          {connected ? (
            <Button variant="secondary" onClick={room.leave} className="self-center">
              {t("leaveRoom")}
            </Button>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
