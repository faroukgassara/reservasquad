"use client";

import { useCallback, useMemo, useState } from "react";
import {
  applyMove,
  continueMatch,
  createMatch,
  legalMoves,
  type ChkobbaMove,
  type ChkobbaState,
  type PlayerCount,
} from "@/features/espace-games/lib/chkobba";

export function useChkobbaLocal(playerCount: PlayerCount) {
  const [state, setState] = useState<ChkobbaState | null>(null);
  const [selectedHand, setSelectedHand] = useState<number | null>(null);
  const [selectedTake, setSelectedTake] = useState<number[]>([]);

  const start = useCallback(() => {
    setState(createMatch(playerCount));
    setSelectedHand(null);
    setSelectedTake([]);
  }, [playerCount]);

  const quit = useCallback(() => {
    setState(null);
    setSelectedHand(null);
    setSelectedTake([]);
  }, []);

  const moves = useMemo(() => (state && state.phase === "playing" ? legalMoves(state) : []), [state]);

  const toggleTableCard = useCallback(
    (index: number) => {
      if (!state || state.phase !== "playing" || selectedHand === null) return;
      setSelectedTake((prev) => (prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index].sort((a, b) => a - b)));
    },
    [state, selectedHand],
  );

  const playMove = useCallback(
    (move: ChkobbaMove) => {
      if (!state) return;
      const next = applyMove(state, move);
      if (!next) return;
      setState(next);
      setSelectedHand(null);
      setSelectedTake([]);
    },
    [state],
  );

  const playSelected = useCallback(() => {
    if (selectedHand === null) return;
    playMove({ handIndex: selectedHand, take: selectedTake });
  }, [selectedHand, selectedTake, playMove]);

  const dropSelected = useCallback(() => {
    if (selectedHand === null) return;
    const canDropMove = moves.some((move) => move.handIndex === selectedHand && move.take.length === 0);
    if (!canDropMove) return;
    playMove({ handIndex: selectedHand, take: [] });
  }, [selectedHand, moves, playMove]);

  const canConfirmCapture = useMemo(() => {
    if (selectedHand === null) return false;
    return moves.some(
      (move) =>
        move.handIndex === selectedHand &&
        move.take.length === selectedTake.length &&
        move.take.every((value, index) => value === selectedTake[index]),
    );
  }, [moves, selectedHand, selectedTake]);

  const canDrop = useMemo(() => {
    if (selectedHand === null) return false;
    return moves.some((move) => move.handIndex === selectedHand && move.take.length === 0);
  }, [moves, selectedHand]);

  const nextRound = useCallback(() => {
    setState((prev) => (prev ? continueMatch(prev) : prev));
    setSelectedHand(null);
    setSelectedTake([]);
  }, []);

  return {
    state,
    start,
    quit,
    nextRound,
    selectedHand,
    setSelectedHand: (index: number | null) => {
      setSelectedHand(index);
      setSelectedTake([]);
    },
    selectedTake,
    toggleTableCard,
    playMove,
    playSelected,
    dropSelected,
    canConfirmCapture,
    canDrop,
    moves,
  };
}
