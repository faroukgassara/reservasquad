import { useEffect, useState } from "react";
import { buildIndex, type Dataset, type PlayerIndex } from "@/features/espace-games/lib/tiki-taka-toe";

let loading: Promise<PlayerIndex> | null = null;

/** Fetched once per page load and shared by every tab. */
function loadIndex(): Promise<PlayerIndex> {
  loading ??= fetch("/data/tiki-taka-toe.json")
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json() as Promise<Dataset>;
    })
    .then(buildIndex)
    .catch((error: unknown) => {
      loading = null;
      throw error;
    });
  return loading;
}

export function useTikiData() {
  const [index, setIndex] = useState<PlayerIndex | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    loadIndex().then(
      (loaded) => active && setIndex(loaded),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  return {
    index,
    failed,
    retry() {
      setFailed(false);
      setAttempt((count) => count + 1);
    },
  };
}
