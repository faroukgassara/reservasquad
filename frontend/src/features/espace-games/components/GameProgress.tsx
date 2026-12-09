"use client";

import { createContext, useContext, useEffect } from "react";

/** Lets a game tell the page around it that a game is under way, so leaving can be confirmed. */
export const GameProgressContext = createContext<(() => () => void) | null>(null);

/** Marks a game as under way for as long as the calling component is mounted with `active`. */
export function useGameUnderWay(active: boolean) {
  const register = useContext(GameProgressContext);
  useEffect(() => {
    if (!active || !register) return;
    return register();
  }, [active, register]);
}
