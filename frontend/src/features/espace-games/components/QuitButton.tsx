"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import ConfirmationModal from "@/components/Modals/ConfirmationModal/ConfirmationModal";
import { IconComponentsEnum } from "@/Enum/Enum";
import { useTranslation } from "@/features/espace-games/hooks/useTranslation";
import { useGameUnderWay } from "./GameProgress";

interface QuitButtonProps {
  label: string;
  onQuit: () => void;
  /** A game is under way: ask before throwing it away. */
  confirm?: boolean;
  className?: string;
}

/** The quiet way out of a game (give up, change settings, leave the room). */
export function QuitButton({ label, onQuit, confirm = true, className = "" }: QuitButtonProps) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  // This button is only there while a game is being played.
  useGameUnderWay(confirm);

  return (
    <>
      <button
        type="button"
        onClick={() => (confirm ? setAsking(true) : onQuit())}
        className={`min-h-11 cursor-pointer rounded-xl px-4 text-sm font-semibold text-gray-600 underline underline-offset-4 transition hover:text-gray-900 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-500 ${className}`}
      >
        {label}
      </button>
      {/* In the body: the animated game cards would otherwise trap a fixed overlay inside them. */}
      {asking && confirm
        ? createPortal(
            <ConfirmationModal
              overlay
              danger
              icon={IconComponentsEnum.alert}
              title={t("quitTitle")}
              description={t("quitBody")}
              cancelBtnText={t("keepPlaying")}
              submitBtnText={label}
              onCancel={() => setAsking(false)}
              onSubmit={() => {
                setAsking(false);
                onQuit();
              }}
            />,
            document.body,
          )
        : null}
    </>
  );
}
