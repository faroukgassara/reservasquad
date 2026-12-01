import { useSyncExternalStore } from "react";
import type { PersistentStore } from "@/features/espace-games/lib/storage";

/** Renders the fallback on the server and during hydration, then the stored value. */
export function usePersistentStore<T>(store: PersistentStore<T>): T {
  return useSyncExternalStore(store.subscribe, store.get, store.getServerSnapshot);
}
