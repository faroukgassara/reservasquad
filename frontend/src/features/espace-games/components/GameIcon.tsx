import type { ReactNode } from "react";

const paths = {
  numbers: <path d="M9 4 7 20M17 4l-2 16M5 9h15M4 15h15" />,
  grid: <path d="M9 3v18M15 3v18M3 9h18M3 15h18" />,
  ball: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m12 8 3.5 2.6-1.3 4.1H9.8l-1.3-4.1zM12 8V3.2M15.5 10.6l4.6-1.5M14.2 14.7l2.8 3.9M9.8 14.7 7 18.600M8.5 10.600 3.9 9.100" />
    </>
  ),
  cards: (
    <>
      <rect x="3.5" y="6" width="11" height="14.5" rx="2" transform="rotate(-8 9 13)" />
      <rect x="9.5" y="3.5" width="11" height="14.5" rx="2" transform="rotate(8 15 11)" />
    </>
  ),
  trophy: <path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3.5 4M17 6h3a3 3 0 0 1-3.500 4M12 14v4M8.500 20h7" />,
  shield: <path d="M12 3 4.500 6v5.500c0 4.600 3.100 8 7.500 9.500 4.400-1.500 7.500-4.900 7.500-9.500V6z" />,
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.700 2.600 4 5.600 4 9s-1.300 6.400-4 9c-2.700-2.600-4-5.600-4-9s1.300-6.400 4-9z" />
    </>
  ),
  medal: (
    <>
      <circle cx="12" cy="15" r="5.500" />
      <path d="M9 10.400 6 3h4l2 5 2-5h4l-3 7.400" />
    </>
  ),
  shirt: <path d="M8.500 3.500 3 7l2 4 2-1v10.500h10V10l2 1 2-4-5.500-3.500a3.600 3.600 0 0 1-7 0z" />,
} satisfies Record<string, ReactNode>;

export type GameIconName = keyof typeof paths;

/** Line drawings for the games, in the current text colour. Decorative: the text beside them says it. */
export function GameIcon({ name, className = "size-6" }: { name: GameIconName; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
    >
      {paths[name]}
    </svg>
  );
}
