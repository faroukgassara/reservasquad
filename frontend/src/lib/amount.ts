/** Reads an amount typed either way: "12,5" and "12.5". NaN when it is not a number. */
export function parseAmount(value: string): number {
    const cleaned = value.replace(/\s/g, '').replace(',', '.');
    return cleaned ? Number(cleaned) : Number.NaN;
}
