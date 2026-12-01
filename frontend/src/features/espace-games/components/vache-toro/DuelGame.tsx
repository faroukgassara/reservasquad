"use client";

import { useDuel } from "@/features/espace-games/hooks/useDuel";
import { useRoomParam } from "@/features/espace-games/hooks/useRoomParam";
import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import { Button } from "../Button";
import { ConnectionLost } from "../ConnectionLost";
import { RoomLobby } from "../RoomLobby";
import { Spinner } from "../Spinner";
import { WaitingRoom } from "../WaitingRoom";
import { DifficultyPicker } from "./DifficultyPicker";
import { DuelBoard } from "./DuelBoard";
import { DuelResult } from "./DuelResult";
import { GuessHistory } from "./GuessHistory";
import { SecretSetup } from "./SecretSetup";

export function DuelGame() {
  const { t } = useTranslation();
  const inviteCode = useRoomParam();
  const room = useDuel();
  const { status, error, roomCode } = room.connection;
  const { duel } = room;
  const connected = status === "connected";

  if (status === "idle") {
    return (
      <RoomLobby
        intro={t("duelIntro")}
        settings={<DifficultyPicker value={room.length} onChange={room.setLength} />}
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

      {duel?.phase === "setup" && connected && (
        <SecretSetup key={duel.round} length={duel.length} mySecret={duel.mySecret} starter={duel.starter} onChoose={room.chooseSecret} />
      )}

      {duel?.phase === "playing" && duel.mySecret && (
        <DuelBoard
          length={duel.length}
          round={duel.round}
          mySecret={duel.mySecret}
          turn={duel.turn}
          iCracked={duel.iCracked}
          theyCracked={duel.theyCracked}
          connected={connected}
          onGuess={room.submitGuess}
        />
      )}

      {duel?.outcome && duel.mySecret && (
        <DuelResult
          key={duel.round}
          outcome={duel.outcome}
          mySecret={duel.mySecret}
          opponentSecret={duel.opponentSecret}
          myAttempts={duel.myGuesses.length}
          opponentAttempts={duel.opponentGuesses.length}
          honest={duel.honest}
          rematch={duel.rematch}
          connected={connected}
          onRematch={room.requestRematch}
          onLeave={room.leave}
        />
      )}

      {duel && duel.phase !== "setup" && (
        <>
          <GuessHistory guesses={duel.myGuesses} title={t("history")} emptyText={t("noGuesses")} />
          <GuessHistory guesses={duel.opponentGuesses} title={t("opponentGuesses")} emptyText={t("opponentNoGuesses")} />
        </>
      )}

      {connected && duel?.phase !== "finished" && (
        <Button variant="secondary" onClick={room.leave} className="self-center">
          {t("leaveRoom")}
        </Button>
      )}
    </div>
  );
}
