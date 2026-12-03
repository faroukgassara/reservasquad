import { Routes } from '@/lib/routes';

export const ENTRANCE_QR_FILENAME = 'biblio-squad-entree-qr.png';

/**
 * Public link printed at reception: students scan it to create / claim an account.
 * After register they return to /espace/enter to choose a pass (callbackUrl).
 * Uses the configured public site address, so a QR made from a staff machine on another
 * address (localhost, a LAN IP) still points students to the real site.
 */
export function entranceUrl(): string {
    const configured = process.env.NEXT_PUBLIC_FRONT_URL?.trim().replace(/\/$/, '');
    const origin = configured || window.location.origin;
    const callback = encodeURIComponent(Routes.Espace.enter);
    return `${origin}${Routes.Espace.register}?callbackUrl=${callback}`;
}

/** Generates the entrance QR (print quality) and downloads it as biblio-squad-entree-qr.png. */
export async function downloadEntranceQr(): Promise<void> {
    const mod = await import('qrcode');
    const QRCode = mod.default || mod;
    const dataUrl = await QRCode.toDataURL(entranceUrl(), {
        width: 1024,
        margin: 2,
        // High error correction: still scans when printed small, creased or partly covered.
        errorCorrectionLevel: 'H',
    });

    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = ENTRANCE_QR_FILENAME;
    document.body.appendChild(link);
    link.click();
    link.remove();
}
