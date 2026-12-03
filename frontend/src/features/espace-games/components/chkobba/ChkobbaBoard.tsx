"use client";

import { useMemo, useState } from "react";
import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import {
  captureOptions,
  captureValue,
  legalMoves,
  teamOf,
  type Card,
  type ChkobbaMove,
  type ChkobbaState,
  type PlayerCount,
} from "@/features/espace-games/lib/chkobba";
import type { ChkobbaView } from "@/features/espace-games/lib/chkobba-duel";
import { Button } from "../Button";
import { PlayingCard } from "./PlayingCard";

type BoardSource =
  | { kind: "local"; state: ChkobbaState; seat: number }
  | { kind: "view"; view: ChkobbaView };

interface ChkobbaBoardProps {
  source: BoardSource;
  interactive: boolean;
  onPlay: (move: ChkobbaMove) => void;
  hideOthers?: boolean;
}

function seatLabel(
  seat: number,
  playerCount: PlayerCount,
  activeSeat: number,
  t: ReturnType<typeof useTranslation>["t"],
) {
  if (seat === activeSeat) return t("chkYou");
  if (playerCount === 2) return t("chkOpponent");
  if (teamOf(seat, playerCount) === teamOf(activeSeat, playerCount)) return t("chkPartner");
  return t("chkSeat", { seat: seat + 1 });
}

export function ChkobbaBoard({ source, interactive, onPlay, hideOthers = true }: Readonly<ChkobbaBoardProps>) {
  const { t } = useTranslation();
  const [selectedHand, setSelectedHand] = useState<number | null>(null);
  const [selectedTake, setSelectedTake] = useState<number[]>([]);

  const playerCount: PlayerCount = source.kind === "local" ? source.state.playerCount : 2;
  const mySeat = source.kind === "local" ? source.seat : source.view.mySeat;
  const table = source.kind === "local" ? source.state.table : source.view.table;
  const myHand = source.kind === "local" ? source.state.hands[mySeat] : source.view.myHand;
  const turn = source.kind === "local" ? source.state.turn : source.view.turn;
  const stockCount = source.kind === "local" ? source.state.deck.length : source.view.stockCount;
  const matchScore = source.kind === "local" ? source.state.matchScore : source.view.matchScore;
  const chkobbas = source.kind === "local" ? source.state.chkobbas : source.view.chkobbas;
  const phase = source.kind === "local" ? source.state.phase : source.view.phase;
  const myTurn = phase === "playing" && turn === mySeat && interactive;

  const moves = useMemo(() => {
    if (source.kind === "local" && phase === "playing") return legalMoves(source.state, mySeat);
    if (source.kind === "view" && phase === "playing") {
      // Rebuild legal moves from the view (same table + hand).
      const fake: ChkobbaState = {
        playerCount: 2,
        matchScore: source.view.matchScore,
        matchTarget: source.view.matchTarget,
        deck: Array.from({ length: source.view.stockCount }, (_, i) => ({ id: `x${i}`, suit: "denari", rank: 1 })),
        table: source.view.table,
        hands: source.view.mySeat === 0 ? [source.view.myHand, Array.from({ length: source.view.opponentHandCount }, () => ({ id: "h", suit: "denari", rank: 1 }))] : [Array.from({ length: source.view.opponentHandCount }, () => ({ id: "h", suit: "denari", rank: 1 })), source.view.myHand],
        captures: [[], []],
        chkobbas: source.view.chkobbas,
        turn: source.view.turn,
        lastCaptureSeat: -1,
        phase: "playing",
        round: source.view.round,
        lastBreakdown: null,
        winner: null,
        seed: 0,
      };
      return legalMoves(fake, mySeat);
    }
    return [] as ChkobbaMove[];
  }, [source, phase, mySeat]);

  const selectedCard: Card | null = selectedHand !== null ? myHand[selectedHand] ?? null : null;
  const captureHint = selectedCard ? captureOptions(table, captureValue(selectedCard)) : [];

  const canConfirm =
    selectedHand !== null &&
    moves.some(
      (move) =>
        move.handIndex === selectedHand &&
        move.take.length === selectedTake.length &&
        move.take.every((value, index) => value === selectedTake[index]),
    );

  const canDrop = selectedHand !== null && moves.some((move) => move.handIndex === selectedHand && move.take.length === 0);

  function resetSelection() {
    setSelectedHand(null);
    setSelectedTake([]);
  }

  function confirm() {
    if (selectedHand === null || !canConfirm) return;
    onPlay({ handIndex: selectedHand, take: selectedTake });
    resetSelection();
  }

  function drop() {
    if (selectedHand === null || !canDrop) return;
    onPlay({ handIndex: selectedHand, take: [] });
    resetSelection();
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-emerald-950 px-5 py-4 text-emerald-50 shadow-sm sm:px-6">
        <p className="text-sm font-semibold">
          {t("chkScore", { a: matchScore[0], b: matchScore[1], target: source.kind === "local" ? source.state.matchTarget : source.view.matchTarget })}
        </p>
        <p className="text-sm text-emerald-100/90">
          {t("chkChkobbas", { a: chkobbas[0], b: chkobbas[1] })} · {t("chkStock", { count: stockCount })}
        </p>
      </div>

      {source.kind === "local" && playerCount === 4 ? (
        <p className="text-center text-sm text-stone-600 dark:text-stone-400">
          {t("chkTeamsHint")} · {t("chkTurnOf", { name: seatLabel(turn, playerCount, mySeat, t) })}
        </p>
      ) : (
        <p role="status" className="text-center text-sm font-semibold text-amber-700 dark:text-amber-300">
          {myTurn ? t("yourTurn") : t("chkWaitingTurn")}
        </p>
      )}

      {/* Opponent / other seats summary */}
      {source.kind === "view" ? (
        <div className="flex justify-center gap-2">
          {Array.from({ length: source.view.opponentHandCount }, (_, i) => (
            <PlayingCard key={`opp-${i}`} faceDown size="sm" />
          ))}
        </div>
      ) : (
        <div className="flex flex-wrap justify-center gap-3">
          {source.state.hands.map((hand, seat) =>
            seat === mySeat ? null : (
              <div key={seat} className="flex flex-col items-center gap-1">
                <span className="text-xs font-medium text-stone-500">
                  {seatLabel(seat, playerCount, mySeat, t)}
                </span>
                <div className="flex gap-1">
                  {hideOthers
                    ? Array.from({ length: hand.length }, (_, i) => <PlayingCard key={i} faceDown size="sm" />)
                    : hand.map((card) => <PlayingCard key={card.id} card={card} size="sm" />)}
                </div>
              </div>
            ),
          )}
        </div>
      )}

      <div className="rounded-3xl border border-emerald-900/30 bg-[radial-gradient(circle_at_top,#1f6b4a,#0b3b2a_70%)] px-3 py-5 shadow-inner sm:px-5">
        <p className="mb-3 text-center text-xs font-semibold uppercase tracking-wide text-emerald-100/80">{t("chkTable")}</p>
        <div className="flex min-h-24 flex-wrap items-center justify-center gap-2">
          {table.length === 0 ? (
            <p className="text-sm text-emerald-100/70">{t("chkTableEmpty")}</p>
          ) : (
            table.map((card, index) => (
              <PlayingCard
                key={`${card.id}-${index}`}
                card={card}
                selected={selectedTake.includes(index)}
                dimmed={Boolean(selectedCard) && captureHint.length > 0 && !selectedTake.includes(index) && !captureHint.some((option) => option.includes(index))}
                disabled={!myTurn || selectedHand === null}
                onClick={myTurn && selectedHand !== null ? () => setSelectedTake((prev) => (prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index].sort((a, b) => a - b))) : undefined}
              />
            ))
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <p className="text-center text-sm font-semibold text-stone-700 dark:text-stone-300">{t("chkYourHand")}</p>
        <div className="flex flex-wrap justify-center gap-2">
          {myHand.map((card, index) => (
            <PlayingCard
              key={`${card.id}-${index}`}
              card={card}
              selected={selectedHand === index}
              disabled={!myTurn}
              onClick={
                myTurn
                  ? () => {
                      setSelectedHand(index);
                      setSelectedTake([]);
                    }
                  : undefined
              }
            />
          ))}
        </div>
        {myTurn && selectedHand !== null ? (
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={confirm} disabled={!canConfirm || selectedTake.length === 0}>
              {t("chkCapture")}
            </Button>
            <Button variant="secondary" onClick={drop} disabled={!canDrop}>
              {t("chkDrop")}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                // Auto-pick a legal capture for the selected card if unique, else first option.
                const options = moves.filter((move) => move.handIndex === selectedHand && move.take.length > 0);
                if (options.length === 1) {
                  onPlay(options[0]);
                  resetSelection();
                } else if (options.length > 1 && selectedTake.length === 0) {
                  setSelectedTake(options[0].take);
                }
              }}
            >
              {t("chkHintCapture")}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
