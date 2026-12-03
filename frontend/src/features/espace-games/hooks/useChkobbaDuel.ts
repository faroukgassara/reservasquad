"use client";

import { useCallback, useRef, useState } from "react";
import {
  hostApplyPlay,
  hostContinue,
  hostStartState,
  parseChkobbaMessage,
  toView,
  type ChkobbaDuelMessage,
  type ChkobbaView,
} from "@/features/espace-games/lib/chkobba-duel";
import type { ChkobbaMove, ChkobbaState } from "@/features/espace-games/lib/chkobba";
import { usePeerConnection, type PeerRole } from "./usePeerConnection";

export function useChkobbaDuel() {
  const [view, setView] = useState<ChkobbaView | null>(null);
  const hostStateRef = useRef<ChkobbaState | null>(null);
  const roleRef = useRef<PeerRole | null>(null);
  const sendRef = useRef<(message: ChkobbaDuelMessage) => void>(() => undefined);

  const pushViews = useCallback((state: ChkobbaState) => {
    hostStateRef.current = state;
    setView(toView(state, 0));
    sendRef.current?.({ type: "view", view: toView(state, 1) });
  }, []);

  const connection = usePeerConnection<ChkobbaDuelMessage>({
    gameId: "chkobba",
    parse: parseChkobbaMessage,
    onOpen(role, send) {
      roleRef.current = role;
      sendRef.current = send;
      if (role !== "host") return;
      const state = hostStartState();
      pushViews(state);
    },
    onMessage(message, send) {
      sendRef.current = send;
      if (message.type === "view") {
        // Guest always sits seat 1.
        if (roleRef.current === "guest" && message.view.mySeat === 1) setView(message.view);
        return;
      }
      if (roleRef.current !== "host") return;
      const state = hostStateRef.current;
      if (!state) return;

      if (message.type === "play") {
        const next = hostApplyPlay(state, 1, message.move);
        if (next) pushViews(next);
        return;
      }
      if (message.type === "next" || message.type === "rematch") {
        pushViews(message.type === "rematch" ? hostStartState() : hostContinue(state));
      }
    },
  });

  const play = useCallback(
    (move: ChkobbaMove) => {
      if (roleRef.current === "host") {
        const state = hostStateRef.current;
        if (!state) return;
        const next = hostApplyPlay(state, 0, move);
        if (next) pushViews(next);
        return;
      }
      connection.send({ type: "play", move });
    },
    [connection, pushViews],
  );

  const nextRound = useCallback(() => {
    if (roleRef.current === "host") {
      const state = hostStateRef.current;
      if (!state) return;
      pushViews(hostContinue(state));
      return;
    }
    connection.send({ type: "next" });
  }, [connection, pushViews]);

  const rematch = useCallback(() => {
    if (roleRef.current === "host") {
      pushViews(hostStartState());
      return;
    }
    connection.send({ type: "rematch" });
  }, [connection, pushViews]);

  const leave = useCallback(() => {
    connection.leave();
    hostStateRef.current = null;
    roleRef.current = null;
    setView(null);
  }, [connection]);

  return {
    connection: {
      status: connection.status,
      error: connection.error,
      role: connection.role,
      roomCode: connection.roomCode,
    },
    view,
    createRoom: () => connection.host(),
    joinRoom: (code: string) => connection.join(code),
    play,
    nextRound,
    rematch,
    leave,
  };
}
