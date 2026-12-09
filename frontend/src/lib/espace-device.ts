/** What the student space keeps on this device, and how it is cleared at sign-out. */

import { signOut } from 'next-auth/react';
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

export function signOutStudent() {
    clearEspaceDeviceData();
    void signOut({ callbackUrl: Routes.Espace.login });
}
