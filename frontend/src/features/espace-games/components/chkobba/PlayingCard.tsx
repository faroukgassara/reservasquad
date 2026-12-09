"use client";

import { twMerge } from "tailwind-merge";
import type { Card, Rank, Suit } from "@/features/espace-games/lib/chkobba";

/**
 * Tunisian Chkobba deck (fr.wikipedia.org/wiki/Chkobba):
 * French suits ♠♥♦♣, ranks 1–7 + D/V/R (Dame=8, Valet=9, Roi=10).
 * Faces stay paper-white even in app dark mode (--ds-white remaps).
 */

type FrenchSuit = "carreau" | "coeur" | "pique" | "trefle";

const TO_FRENCH: Record<Suit, FrenchSuit> = {
  denari: "carreau",
  coppe: "coeur",
  spade: "pique",
  bastoni: "trefle",
};

/** Literal ink — not theme tokens (those flip in .dark). */
const SUIT_INK: Record<FrenchSuit, string> = {
  carreau: "text-[oklch(0.55_0.22_25)]",
  coeur: "text-[oklch(0.55_0.22_25)]",
  pique: "text-[oklch(0.22_0.02_265)]",
  trefle: "text-[oklch(0.22_0.02_265)]",
};

const PAPER = "bg-[oklch(1_0_0)]";
const PAPER_BORDER = "border-[oklch(0.22_0.02_265)]";

function rankLabel(rank: Rank): string {
  if (rank === 8) return "D";
  if (rank === 9) return "V";
  if (rank === 10) return "R";
  return String(rank);
}

function courtTitle(rank: Rank): string | null {
  if (rank === 8) return "DAME";
  if (rank === 9) return "VALET";
  if (rank === 10) return "ROI";
  return null;
}

function DiamondPip({ className }: Readonly<{ className?: string }>) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <path d="M16 2.5 L29 16 L16 29.5 L3 16 Z" fill="currentColor" />
    </svg>
  );
}

function HeartPip({ className }: Readonly<{ className?: string }>) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <path
        d="M16 28 C16 28 3.5 18 3.5 11 C3.5 6.2 7.2 3.5 11 3.5 C13.6 3.5 15.3 5 16 6.8 C16.7 5 18.4 3.5 21 3.5 C24.8 3.5 28.5 6.2 28.5 11 C28.5 18 16 28 16 28 Z"
        fill="currentColor"
      />
    </svg>
  );
}

function SpadePip({ className }: Readonly<{ className?: string }>) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <path
        d="M16 2 C16 2 28.5 13.5 28.5 19.2 C28.5 23.2 25.2 25.8 21.8 25.8 C19.5 25.8 17.8 24.4 16 22 C14.2 24.4 12.5 25.8 10.2 25.8 C6.8 25.8 3.5 23.2 3.5 19.2 C3.5 13.5 16 2 16 2 Z"
        fill="currentColor"
      />
      <path d="M16 21.5 L12.8 30 H19.2 Z" fill="currentColor" />
    </svg>
  );
}

function ClubPip({ className }: Readonly<{ className?: string }>) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <circle cx="16" cy="8.5" r="6.2" fill="currentColor" />
      <circle cx="9.2" cy="16.2" r="6.2" fill="currentColor" />
      <circle cx="22.8" cy="16.2" r="6.2" fill="currentColor" />
      <path d="M16 17 L13.2 30 H18.8 Z" fill="currentColor" />
    </svg>
  );
}

function SuitPip({ suit, className }: Readonly<{ suit: FrenchSuit; className?: string }>) {
  const ink = SUIT_INK[suit];
  if (suit === "carreau") return <DiamondPip className={twMerge(ink, className)} />;
  if (suit === "coeur") return <HeartPip className={twMerge(ink, className)} />;
  if (suit === "pique") return <SpadePip className={twMerge(ink, className)} />;
  return <ClubPip className={twMerge(ink, className)} />;
}

/** Drawn glyphs so rotated corners stay readable (esp. V ≠ “A”). */
function RankMark({ rank, className }: Readonly<{ rank: Rank; className?: string }>) {
  const label = rankLabel(rank);
  if (label.length === 1 && /[DVR]/.test(label)) {
    const path =
      label === "D"
        ? "M6 4 H16 C22 4 26 8 26 16 C26 24 22 28 16 28 H6 Z M11 9 V23 H15.5 C18.8 23 21 20.2 21 16 C21 11.8 18.8 9 15.5 9 Z"
        : label === "V"
          ? "M5 4 H11 L16 22 L21 4 H27 L18.5 28 H13.5 Z"
          : "M6 4 H26 V9 H21 V23 H26 V28 H6 V23 H11 V9 H6 Z";
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden>
        <path d={path} fill="currentColor" />
      </svg>
    );
  }
  return (
    <span className={twMerge("font-serif font-black tabular-nums leading-none", className)}>{label}</span>
  );
}

function pipSlots(rank: Rank): Array<{ x: number; y: number; flip?: boolean }> {
  switch (rank) {
    case 1:
      return [{ x: 50, y: 50 }];
    case 2:
      return [
        { x: 50, y: 22 },
        { x: 50, y: 78, flip: true },
      ];
    case 3:
      return [
        { x: 50, y: 18 },
        { x: 50, y: 50 },
        { x: 50, y: 82, flip: true },
      ];
    case 4:
      return [
        { x: 30, y: 22 },
        { x: 70, y: 22 },
        { x: 30, y: 78, flip: true },
        { x: 70, y: 78, flip: true },
      ];
    case 5:
      return [
        { x: 30, y: 20 },
        { x: 70, y: 20 },
        { x: 50, y: 50 },
        { x: 30, y: 80, flip: true },
        { x: 70, y: 80, flip: true },
      ];
    case 6:
      return [
        { x: 30, y: 18 },
        { x: 70, y: 18 },
        { x: 30, y: 50 },
        { x: 70, y: 50 },
        { x: 30, y: 82, flip: true },
        { x: 70, y: 82, flip: true },
      ];
    case 7:
      return [
        { x: 30, y: 16 },
        { x: 70, y: 16 },
        { x: 50, y: 34 },
        { x: 30, y: 52 },
        { x: 70, y: 52 },
        { x: 30, y: 84, flip: true },
        { x: 70, y: 84, flip: true },
      ];
    default:
      return [{ x: 50, y: 50 }];
  }
}

function CourtFigure({ suit, rank, size }: Readonly<{ suit: FrenchSuit; rank: Rank; size: "sm" | "md" }>) {
  const title = courtTitle(rank)!;
  const ink = SUIT_INK[suit];
  const crown =
    rank === 10
      ? "M8 14 L12 8 L16 12 L20 8 L24 14 V22 H8 Z"
      : rank === 8
        ? "M10 10 H22 V14 C22 18 19 21 16 21 C13 21 10 18 10 14 Z"
        : "M11 9 H21 L23 22 H9 Z";

  return (
    <div
      className={twMerge(
        "absolute inset-[14%_10%] flex flex-col items-center justify-center gap-1 rounded-sm border border-[#d6d3d1]",
        PAPER,
      )}
    >
      <svg viewBox="0 0 32 32" className={twMerge(ink, size === "sm" ? "size-7" : "size-10 sm:size-11")} aria-hidden>
        <path d={crown} fill="currentColor" opacity={0.92} />
        <circle cx="16" cy="24" r="2.2" fill="currentColor" />
      </svg>
      <span
        className={twMerge(
          "font-serif font-bold tracking-wide",
          ink,
          size === "sm" ? "text-[0.45rem]" : "text-[0.55rem] sm:text-[0.65rem]",
        )}
      >
        {title}
      </span>
      <SuitPip suit={suit} className={size === "sm" ? "size-3" : "size-4"} />
    </div>
  );
}

function FaceArt({ suit, rank, size }: Readonly<{ suit: FrenchSuit; rank: Rank; size: "sm" | "md" }>) {
  const pipSize = size === "sm" ? "size-3.5" : "size-5 sm:size-6";

  if (courtTitle(rank)) {
    return <CourtFigure suit={suit} rank={rank} size={size} />;
  }

  return (
    <>
      {pipSlots(rank).map((slot, index) => (
        <span
          key={index}
          className={twMerge("absolute -translate-x-1/2 -translate-y-1/2", slot.flip && "rotate-180")}
          style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
        >
          <SuitPip suit={suit} className={pipSize} />
        </span>
      ))}
    </>
  );
}

interface PlayingCardProps {
  card?: Card | null;
  faceDown?: boolean;
  selected?: boolean;
  dimmed?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  label?: string;
  size?: "sm" | "md";
}

export function PlayingCard({
  card,
  faceDown = false,
  selected = false,
  dimmed = false,
  onClick,
  disabled = false,
  label,
  size = "md",
}: Readonly<PlayingCardProps>) {
  const interactive = Boolean(onClick) && !disabled;
  // Wikimedia Chkobba cards are 89×131 (~2:3)
  const sizeClass = size === "sm" ? "h-[4.5rem] w-[3.05rem]" : "h-[7.25rem] w-[4.9rem] sm:h-32 sm:w-[5.4rem]";

  if (faceDown || !card) {
    return (
      <div
        aria-hidden={!label}
        aria-label={label}
        className={twMerge(
          "relative overflow-hidden rounded-md border-2 shadow-md",
          PAPER_BORDER,
          "bg-[repeating-linear-gradient(45deg,oklch(0.35_0.06_255)_0_5px,oklch(0.42_0.07_255)_5px_10px)]",
          sizeClass,
          dimmed && "opacity-50",
        )}
      >
        <div className="absolute inset-1 rounded-[0.2rem] border border-white/25" />
        <div className="absolute inset-[30%] rounded-sm border border-white/40 bg-white/10" />
      </div>
    );
  }

  const french = TO_FRENCH[card.suit];
  const ink = SUIT_INK[french];
  const isCourt = Boolean(courtTitle(card.rank));
  const markClass = isCourt
    ? size === "sm"
      ? "size-3.5"
      : "size-4 sm:size-5"
    : size === "sm"
      ? "text-[0.7rem]"
      : "text-sm sm:text-base";
  const pipCorner = size === "sm" ? "size-2.5" : "size-3 sm:size-3.5";

  const index = (
    <div className={twMerge("flex flex-col items-center gap-0.5 leading-none", ink)}>
      <RankMark rank={card.rank} className={markClass} />
      <SuitPip suit={french} className={pipCorner} />
    </div>
  );

  const className = twMerge(
    "relative overflow-hidden rounded-md border-2 shadow-md transition",
    PAPER,
    PAPER_BORDER,
    sizeClass,
    selected && "ring-4 ring-accent-500 -translate-y-1 border-accent-500",
    dimmed && "opacity-40",
    interactive && "cursor-pointer hover:-translate-y-0.5 hover:border-accent-600",
    disabled && "cursor-default",
  );

  const body = (
    <>
      <div className="absolute start-1 top-1 z-10">{index}</div>
      <div className="absolute end-1 bottom-1 z-10 rotate-180">{index}</div>
      <FaceArt suit={french} rank={card.rank} size={size} />
    </>
  );

  const aria = label ?? `${rankLabel(card.rank)} ${french}`;

  if (interactive) {
    return (
      <button type="button" aria-label={aria} aria-pressed={selected} disabled={disabled} onClick={onClick} className={className} style={{ colorScheme: "light" }}>
        {body}
      </button>
    );
  }

  return (
    <div aria-label={aria} className={className} style={{ colorScheme: "light" }}>
      {body}
    </div>
  );
}
