/** After a refused submit, puts the cursor in the first field marked invalid. */
export function focusFirstInvalid(form: HTMLElement | null) {
    // Next frame: the errors set by the submit have to be on screen first.
    requestAnimationFrame(() => {
        form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    });
}
