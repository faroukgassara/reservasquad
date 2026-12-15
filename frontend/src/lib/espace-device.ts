/** What the student space keeps on this device, and how it is cleared at sign-out. */

import { signOut } from 'next-auth/react';
import { disablePush } from '@/lib/push-notifications';
import { Routes } from '@/lib/routes';

// Read by public/offline.html: keep the key and the field names in step with it.
const OFFLINE_PASS_KEY = 'espace-offline-pass';
export const BUVETTE_CART_KEY = 'espace-buvette-cart';

/** Only what the offline page needs to show the access card and know when it expires. */
export interface OfflinePass {
    name: string;
    plan: string;
    /** Calendar day the pass stays valid until, as the server sends it. */
    endDate: string;
    /** The exact end, when the pass stops before midnight of its last day. */
    closesAt: string | null;
    /** The door QR already drawn, as a data URL. */
    qr: string;
    lang: string;
}

function removeStored(key: string) {
    try {
        localStorage.removeItem(key);
    } catch {
        // Storage can be unavailable (private mode): there is then nothing to clear.
    }
}

export function saveOfflinePass(pass: OfflinePass) {
    try {
        localStorage.setItem(OFFLINE_PASS_KEY, JSON.stringify(pass));
    } catch {
        // Full or unavailable storage only costs the offline copy.
    }
}

export function clearOfflinePass() {
    removeStored(OFFLINE_PASS_KEY);
}

export function clearEspaceDeviceData() {
    removeStored(OFFLINE_PASS_KEY);
    removeStored(BUVETTE_CART_KEY);
}

/** Never waits long: signing out must not hang on a slow or missing push service. */
const PUSH_OFF_TIMEOUT_MS = 3000;

/** `passwordChanged` makes the sign-in page say why the student is back there. */
export async function signOutStudent(notice?: 'passwordChanged') {
    clearEspaceDeviceData();
    // Before the session ends, so this phone stops receiving the signed-out student's notifications.
    await Promise.race([
        disablePush().catch(() => undefined),
        new Promise((resolve) => setTimeout(resolve, PUSH_OFF_TIMEOUT_MS)),
    ]);
    await signOut({ callbackUrl: notice ? `${Routes.Espace.login}?notice=${notice}` : Routes.Espace.login });
}
