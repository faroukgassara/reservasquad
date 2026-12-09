import AppSpinner from "@/components/Primitives/Spinner/Spinner";
import { ESize } from "@/Enum/Enum";
import type { ELabelColor } from "@/theme/labelColors";

// Takes the colour of the text around it, like the old loader did.
const INHERIT = "text-current" as ELabelColor;

/** The app's own loader, so a wait looks the same in a game as anywhere else. */
export function Spinner() {
  return <AppSpinner size={ESize.sm} color={INHERIT} />;
}
