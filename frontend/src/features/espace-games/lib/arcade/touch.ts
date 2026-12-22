/** The player has a finger rather than a mouse. */
export function hasTouch(): boolean {
    return window.matchMedia('(pointer: coarse)').matches;
}

/** A short vibration, on the phones that can. Browsers complain when nobody has touched the page yet. */
export function buzz(ms: number) {
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms);
}
