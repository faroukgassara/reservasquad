import type { GameIconName } from "../components/GameIcon";
import type { MessageKey } from "./i18n";

export type GameModeId = "solo" | "local" | "duel";

export interface GameInfo {
  slug: string;
  icon: GameIconName;
  title: MessageKey;
  tagline: MessageKey;
  description: MessageKey;
  modes: readonly GameModeId[];
}

/** Every game in the hub. Each one also needs a page at `app/[locale]/(espace)/espace/games/<slug>/page.tsx`. */
export const GAMES = [
  {
    slug: "vache-toro",
    icon: "numbers",
    title: "appTitle",
    tagline: "tagline",
    description: "vacheToroDescription",
    modes: ["solo", "duel"],
  },
  {
    slug: "tic-tac-toe",
    icon: "grid",
    title: "tttTitle",
    tagline: "tttTagline",
    description: "tttDescription",
    modes: ["solo", "duel"],
  },
  {
    slug: "tiki-taka-toe",
    icon: "ball",
    title: "tikiTitle",
    tagline: "tikiTagline",
    description: "tikiDescription",
    modes: ["local", "duel"],
  },
  {
    slug: "chkobba",
    icon: "cards",
    title: "chkTitle",
    tagline: "chkTagline",
    description: "chkDescription",
    modes: ["local", "duel"],
  },
] as const satisfies readonly GameInfo[];

export type GameSlug = (typeof GAMES)[number]["slug"];

export function getGame(slug: GameSlug): GameInfo {
  return GAMES.find((game) => game.slug === slug)!;
}
