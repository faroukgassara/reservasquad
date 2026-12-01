import type { Mark } from "@/features/espace-games/lib/tic-tac-toe";

export const markColor: Record<Mark, string> = {
  X: "text-rose-500 dark:text-rose-400",
  O: "text-sky-500 dark:text-sky-400",
};

interface MarkIconProps {
  mark: Mark;
  className?: string;
}

export function MarkIcon({ mark, className = "" }: MarkIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth={3.2}
      strokeLinecap="round"
      className={`${markColor[mark]} ${className}`}
    >
      {mark === "X" ? <path d="M5 5l14 14M19 5L5 19" /> : <circle cx="12" cy="12" r="7.5" />}
    </svg>
  );
}
