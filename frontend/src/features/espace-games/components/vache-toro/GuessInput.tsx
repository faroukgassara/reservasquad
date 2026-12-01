"use client";

import { useEffect, useId, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from "react";
import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import type { GuessError } from "@/features/espace-games/lib/game";
import type { MessageKey } from "@/features/espace-games/lib/i18n";
import { Button } from "../Button";
import { Card } from "../Card";

const errorMessages: Record<GuessError, MessageKey> = {
  digits: "errorDigits",
  length: "errorLength",
  repeat: "errorRepeat",
  duplicate: "errorDuplicate",
};

interface GuessInputProps {
  length: number;
  /** Returns an error to display, or `null` when the guess was accepted. */
  onSubmit: (guess: string) => GuessError | null;
  label?: string;
  submitLabel?: string;
  /** Digits can still be typed, but submitting is blocked and `disabledNote` is shown. */
  submitDisabled?: boolean;
  disabledNote?: string;
}

export function GuessInput({ length, onSubmit, label, submitLabel, submitDisabled = false, disabledNote }: GuessInputProps) {
  const { t } = useTranslation();
  const [digits, setDigits] = useState<string[]>(() => Array(length).fill(""));
  const [error, setError] = useState<GuessError | null>(null);
  const [shaking, setShaking] = useState(false);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const errorId = useId();

  useEffect(() => {
    inputs.current?.[0]?.focus();
  }, []);

  function focusAt(index: number) {
    const input = inputs.current?.[Math.max(0, Math.min(index, length - 1))];
    input?.focus();
    input?.select();
  }

  function showError(next: GuessError) {
    setError(next);
    setShaking(true);
  }

  function updateDigit(index: number, value: string) {
    setDigits((current) => current.map((digit, i) => (i === index ? value : digit)));
  }

  /** Writes `value` into the boxes starting at `index`, then advances focus. */
  function fillFrom(index: number, value: string) {
    if (!/^\d+$/.test(value)) {
      showError("digits");
      return;
    }
    const chars = value.slice(0, length - index).split("");
    setDigits((current) => current.map((digit, i) => (i >= index && i < index + chars.length ? chars[i - index] : digit)));
    setError(null);
    focusAt(index + chars.length);
  }

  function handleChange(index: number, raw: string) {
    if (raw === "") {
      updateDigit(index, "");
      return;
    }
    // If the caret was after an existing digit, the box now holds both; keep the new one.
    const typed = raw.length > 1 && raw.includes(digits[index]) ? raw.replace(digits[index], "") : raw;
    fillFrom(index, typed);
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    switch (event.key) {
      case "Backspace":
        if (digits[index] === "" && index > 0) {
          event.preventDefault();
          updateDigit(index - 1, "");
          focusAt(index - 1);
        }
        break;
      case "ArrowLeft":
        event.preventDefault();
        focusAt(index - 1);
        break;
      case "ArrowRight":
        event.preventDefault();
        focusAt(index + 1);
        break;
      case "Home":
        event.preventDefault();
        focusAt(0);
        break;
      case "End":
        event.preventDefault();
        focusAt(length - 1);
        break;
    }
  }

  function handlePaste(index: number, event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault();
    const text = event.clipboardData.getData("text").replace(/\s/g, "");
    if (text) fillFrom(index, text);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitDisabled) return;
    const result = onSubmit(digits.join(""));
    if (result) {
      showError(result);
      const firstEmpty = digits.indexOf("");
      focusAt(firstEmpty === -1 ? 0 : firstEmpty);
      return;
    }
    setDigits(Array(length).fill(""));
    setError(null);
    focusAt(0);
  }

  return (
    <Card>
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <fieldset>
          <legend className="mb-3 text-sm font-medium text-stone-600 dark:text-stone-400">{label ?? t("yourGuess")}</legend>
          {/* Digit positions are always read left to right, even in RTL languages. */}
          <div
            dir="ltr"
            className={`flex justify-center gap-2 sm:gap-3 ${shaking ? "motion-safe:animate-shake" : ""}`}
            onAnimationEnd={() => setShaking(false)}
          >
            {digits.map((digit, index) => (
              <input
                key={index}
                ref={(element) => {
                  if (inputs.current) inputs.current[index] = element;
                }}
                value={digit}
                onChange={(event) => handleChange(index, event.target.value)}
                onKeyDown={(event) => handleKeyDown(index, event)}
                onPaste={(event) => handlePaste(index, event)}
                onFocus={(event) => event.target.select()}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                enterKeyHint="go"
                aria-label={t("digitLabel", { position: index + 1, length })}
                aria-invalid={error !== null}
                aria-describedby={error ? errorId : undefined}
                className={`size-12 rounded-xl border-2 bg-stone-50 text-center font-mono text-2xl font-bold caret-transparent transition selection:bg-transparent focus:border-amber-500 focus:outline-none focus:ring-4 focus:ring-amber-500/30 sm:size-16 sm:text-3xl dark:bg-stone-950 ${
                  error ? "border-rose-400 dark:border-rose-700" : digit ? "border-stone-400 dark:border-stone-500" : "border-stone-200 dark:border-stone-700"
                }`}
              />
            ))}
          </div>
        </fieldset>
        <p id={errorId} role="alert" className="min-h-5 text-center text-sm font-medium text-rose-600 dark:text-rose-400">
          {error ? t(errorMessages[error], { length }) : ""}
        </p>
        <Button type="submit" disabled={submitDisabled} className="w-full text-lg">
          {submitLabel ?? t("submitGuess")}
        </Button>
        {submitDisabled && disabledNote && (
          <p className="text-center text-sm text-stone-500">{disabledNote}</p>
        )}
      </form>
    </Card>
  );
}
