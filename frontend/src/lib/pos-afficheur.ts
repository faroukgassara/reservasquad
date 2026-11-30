/**
 * Customer-facing pole display (afficheur client) via Web Serial API.
 * Typical VFD protocol: ESC Q A + amount + CR at 2400 8N1.
 *
 * Chrome never lets a site open a COM port by name (e.g. "COM2") without
 * a one-time user pick. After that grant, getPorts() reconnects silently.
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
    getPorts(): Promise<AfficheurSerialPort[]>;
}

const OPEN_OPTIONS = {
    baudRate: 2400,
    dataBits: 8 as const,
    stopBits: 1 as const,
    parity: 'none' as const,
    flowControl: 'none' as const,
};

function getSerial(): AfficheurSerial | null {
    if (typeof navigator === 'undefined') return null;
    return (navigator as Navigator & { serial?: AfficheurSerial }).serial ?? null;
}

async function ouvrirPort(port: AfficheurSerialPort): Promise<void> {
    await port.open(OPEN_OPTIONS);
    portAfficheur = port;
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

/**
 * Reopen a port Chrome already authorized (no picker).
 * Call on register mount so COM2 comes back without another click.
 */
export async function reconnecterAfficheur(): Promise<boolean> {
    if (portAfficheur) return true;

    const serial = getSerial();
    if (!serial) return false;

    const ports = await serial.getPorts();
    if (ports.length === 0) return false;

    // Prefer the first granted port (usually the display after the cashier picked COM2 once).
    for (const port of ports) {
        try {
            await ouvrirPort(port);
            return true;
        } catch {
            // Port busy or already open elsewhere — try the next one.
        }
    }
    return false;
}

/**
 * Connect to the customer display.
 * 1) Silent reopen via getPorts() if COM2 was already authorized.
 * 2) Otherwise show Chrome’s picker (required once by the browser).
 */
export async function connecterAfficheur(): Promise<void> {
    if (portAfficheur) return;

    const serial = getSerial();
    if (!serial) {
        throw new Error('SERIAL_UNSUPPORTED');
    }

    const dejaAutorise = await reconnecterAfficheur();
    if (dejaAutorise) return;

    // First time only: cashier must pick « Port de communication (COM2) associé ».
    const port = await serial.requestPort();
    await ouvrirPort(port);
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
