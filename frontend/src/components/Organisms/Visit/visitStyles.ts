/** The red of the brand on both themes: the one action of these pages. White text on it is 4.7:1. */
const RED = 'bg-[#E4191D] text-white hover:bg-[#C5151A] active:bg-[#A81216]';

const LINK_BUTTON =
    'ds-btn inline-flex h-12 items-center justify-center gap-2 rounded-xl px-6 text-lg font-semibold transition-colors duration-200';

export const VISIT_BUTTON = `${LINK_BUTTON} ${RED}`;
/** The same red on a <Button>, which brings its own shape. */
export const VISIT_SUBMIT = `${RED} disabled:bg-gray-100 disabled:text-gray-400`;
// The theme's white turns dark in dark mode, and the wall stays navy: what is written on it has its own colours.
export const VISIT_NAVY = 'bg-[#253165] text-white';
export const VISIT_TEXT_ON_NAVY = 'text-[#e3e7f6]';
const ON_NAVY = 'border border-[#ffffff80] text-white hover:border-[#fff] hover:bg-[#ffffff1f]';
export const VISIT_BUTTON_ON_NAVY = `${LINK_BUTTON} ${ON_NAVY}`;
/** The same button, with only an icon in it. */
export const VISIT_ICON_ON_NAVY = `ds-btn inline-flex size-12 shrink-0 items-center justify-center rounded-xl transition-colors duration-200 ${ON_NAVY}`;
/** The ring of the keyboard is navy in the light theme, so on the wall it has to be white. */
export const VISIT_RING_ON_NAVY = '[--ds-focus:#fff]';

export const VISIT_WIDTH = 'mx-auto w-full max-w-[74rem] px-5 tablet:px-8';

export const VISIT_LINK =
    'font-semibold text-primary-500 underline decoration-primary-200 underline-offset-4 transition-colors duration-200 hover:decoration-current';

/** The request form, and the same form opened for a room. */
export const VISIT_FORM_ID = 'visite';
export const VISIT_ROOM_ID = 'salle';
export const VISIT_HERO_ID = 'accueil';

/** The one thing a page asks for. */
export interface VisitAction {
    href: string;
    text: string;
}
