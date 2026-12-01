"use client";

import { useEffect, useRef } from "react";
import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import type { SecretLength } from "@/features/espace-games/lib/game";
import { Button } from "../Button";
import { Card } from "../Card";
import { DifficultyPicker } from "./DifficultyPicker";

interface EndScreenProps {
  won: boolean;
  secret: string;
  attempts: number;
  hintsUsed: number;
  score: number;
  length: SecretLength;
  onLengthChange: (length: SecretLength) => void;
  onPlayAgain: () => void;
}

export function EndScreen({ won, secret, attempts, hintsUsed, score, length, onLengthChange, onPlayAgain }: EndScreenProps) {
  const { t } = useTranslation();
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  const results = [
    { label: t("attempts"), value: attempts },
    ...(won && hintsUsed > 0 ? [{ label: t("hintsUsed"), value: hintsUsed }] : []),
    ...(won ? [{ label: t("score"), value: score }] : []),
  ];

  return (
    <Card
      aria-labelledby="end-title"
      className={`flex flex-col items-center gap-5 text-center motion-safe:animate-pop-in ${
        won ? "border-amber-300 dark:border-amber-800" : ""
      }`}
    >
      <span aria-hidden="true" className="text-6xl motion-safe:animate-celebrate">
        {won ? "🎉" : "🐄"}
      </span>
      <h2 id="end-title" ref={heading} tabIndex={-1} className="text-2xl font-extrabold focus:outline-none">
        {won ? t("wonTitle") : t("lostTitle")}
      </h2>
      <div>
        <p className="text-sm text-stone-600 dark:text-stone-400">{t("secretWas")}</p>
        <p dir="ltr" className="font-mono text-4xl font-bold tracking-[0.3em] text-amber-600 dark:text-amber-400">
          {secret}
        </p>
      </div>
      <dl className="flex justify-center gap-8">
        {results.map(({ label, value }) => (
          <div key={label} className="flex flex-col">
            <dt className="text-sm text-stone-600 dark:text-stone-400">{label}</dt>
            <dd className="font-mono text-2xl font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="w-full text-start">
        <DifficultyPicker value={length} onChange={onLengthChange} />
      </div>
      <Button onClick={onPlayAgain} className="w-full text-lg">
        {t("playAgain")}
      </Button>
    </Card>
  );
}
