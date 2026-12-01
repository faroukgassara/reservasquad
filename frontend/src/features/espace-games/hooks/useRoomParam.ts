import { useSyncExternalStore } from "react";
import { normalizeRoomCode } from "@/features/espace-games/lib/room";

const subscribe = () => () => {};

/** The `?room=` code from an invite link; `null` on the server and when absent. */
export function useRoomParam(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => {
      const room = new URLSearchParams(window.location.search).get("room");
      return room ? normalizeRoomCode(room) : null;
    },
    () => null,
  );
}
