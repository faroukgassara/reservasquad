/**
 * Customer-facing pole display (afficheur client) via Web Serial API.
 * Typical VFD protocol: ESC Q A + amount + CR at 2400 8N1.
 */

interface AfficheurSerialPort {
    open(options: {
        baudRate: number;
        dataBits: 7 | 8;
        stopBits: 1 | 2;
        parity: 'none' | 'even' | 'odd';
        flowControl: 'none' | 'hardware';
    }): Promise<void>;
    close(): Promise<void>;
    readonly writable: WritableStream<Uint8Array> | null;
}

interface AfficheurSerial {
    requestPort(): Promise<AfficheurSerialPort>;
}

function getSerial(): AfficheurSerial | null {
    if (typeof navigator === 'undefined') return null;
    return (navigator as Navigator & { serial?: AfficheurSerial }).serial ?? null;
}

let portAfficheur: AfficheurSerialPort | null = null;
let envoiEnCours: Promise<void> = Promise.resolve();
let onConnectionLost: (() => void) | null = null;

/** Register a handler shown when the serial link drops mid-write. */
export function setAfficheurConnectionLostHandler(handler: (() => void) | null): void {
    onConnectionLost = handler;
}

export function isAfficheurConnected(): boolean {
    return portAfficheur !== null;
}

export async function connecterAfficheur(): Promise<void> {
    if (portAfficheur) return;

    const serial = getSerial();
    if (!serial) {
        throw new Error('SERIAL_UNSUPPORTED');
    }

    // Cashier picks COM2 (or the display port) in Chrome’s picker.
    const port = await serial.requestPort();
    await port.open({
        baudRate: 2400,
        dataBits: 8,
        stopBits: 1,
        parity: 'none',
        flowControl: 'none',
    });

    portAfficheur = port;
}

/**
 * Sends the cart total to the customer display.
 * Queues writes so rapid scans still show totals in order.
 */
export function afficherTotal(totalEnDinars: number): void {
    if (!portAfficheur || !Number.isFinite(totalEnDinars)) return;

    const montant = totalEnDinars.toFixed(3);
    const commande = new TextEncoder().encode(`\x1BQA${montant}\r`);
    const port = portAfficheur;

    envoiEnCours = envoiEnCours
        .then(async () => {
            if (port !== portAfficheur || !port.writable) return;

            const writer = port.writable.getWriter();
            try {
                await writer.write(commande);
            } finally {
                writer.releaseLock();
            }
        })
        .catch(async (erreur: unknown) => {
            console.error('Erreur de l’afficheur client :', erreur);
            if (portAfficheur === port) portAfficheur = null;
            await port.close().catch(() => {});
            onConnectionLost?.();
        });
}
