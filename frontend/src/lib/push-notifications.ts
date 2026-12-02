import { Api } from '@/common/StandardApi/api';
import { CommonFunction } from '@/common/Function/Function';
import { HttpStatus } from '@/common/StandardApi/interfaces/EHttpStatus';

const api = new Api();

/**
 * Web Push for the signed-in user's current device. Notifications then arrive even when the app
 * is closed. The service worker (public/sw.js) shows them; it is only registered in production.
 */
export type PushStatus =
    | 'unsupported' // browser can't do Web Push
    | 'ios-install-first' // iPhone/iPad: only works from the home-screen app (iOS 16.4+)
    | 'no-worker' // service worker not registered (dev build) or not ready
    | 'denied' // the user blocked notifications in the browser settings
    | 'off'
    | 'on';

export class PushSetupError extends Error {
    constructor(readonly reason: 'denied' | 'no-worker' | 'not-configured' | 'failed') {
        super(reason);
    }
}

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = () =>
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;

function supportsPush() {
    return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

/** The app's service worker; waits up to `waitMs` when it is still registering (first app open). */
async function getRegistration(waitMs = 0): Promise<ServiceWorkerRegistration | null> {
    if (!('serviceWorker' in navigator)) return null;
    const current = await navigator.serviceWorker.getRegistration();
    if (current || waitMs <= 0) return current ?? null;
    return Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), waitMs)),
    ]);
}

export async function getPushStatus(): Promise<PushStatus> {
    if (typeof window === 'undefined') return 'unsupported';
    if (isIos() && !isStandalone()) return 'ios-install-first';
    if (!supportsPush()) return 'unsupported';
    if (Notification.permission === 'denied') return 'denied';
    const registration = await getRegistration(4_000);
    if (!registration) return 'no-worker';
    const subscription = await registration.pushManager.getSubscription();
    return subscription && Notification.permission === 'granted' ? 'on' : 'off';
}

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
    const padded = `${value}${'='.repeat((4 - (value.length % 4)) % 4)}`.replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(padded);
    const bytes = new Uint8Array(new ArrayBuffer(raw.length));
    for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
    return bytes;
}

async function post(path: string, body: unknown) {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    return api.post(`/api/student/push/${path}`, body, headers);
}

/** Asks permission (must follow a tap), subscribes this device and saves it on the server. */
export async function enablePush(): Promise<void> {
    const registration = await getRegistration();
    if (!registration) throw new PushSetupError('no-worker');

    const permission = await Notification.requestPermission();
    if (permission !== 'granted') throw new PushSetupError('denied');

    await subscribeAndSave(registration);
}

let syncedThisLoad = false;

/**
 * Silent: when this device already allowed notifications, make sure the server knows it belongs
 * to the account now signed in (re-login, another account on a shared phone, lost subscription).
 * Never prompts and never throws; runs once per app load.
 */
export async function syncPushSubscription(): Promise<void> {
    if (syncedThisLoad || typeof window === 'undefined' || !supportsPush()) return;
    if (Notification.permission !== 'granted') return;
    syncedThisLoad = true;
    try {
        // Right after the app opens, the worker may still be registering (see initPwa): wait a bit.
        const registration = await getRegistration(10_000);
        if (registration) await subscribeAndSave(registration);
    } catch {
        // Offline, server without keys, …: the next app load tries again.
        syncedThisLoad = false;
    }
}

async function subscribeAndSave(registration: ServiceWorkerRegistration): Promise<void> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const keyRes = await api.get('/api/student/push/public-key', headers);
    const publicKey = (keyRes.data as { data?: { publicKey?: string | null } })?.data?.publicKey;
    if (keyRes.status !== HttpStatus.SuccessOK || !publicKey) throw new PushSetupError('not-configured');

    const subscription =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: base64UrlToBytes(publicKey),
        }));

    const res = await post('subscribe', subscription.toJSON());
    if (res.status !== HttpStatus.SuccessOK && res.status !== HttpStatus.SuccessCreated) {
        throw new PushSetupError(res.status === 503 ? 'not-configured' : 'failed');
    }
}

/** Stops notifications on this device (browser side and server side). */
export async function disablePush(): Promise<void> {
    const registration = await getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return;
    const endpoint = subscription.endpoint;
    await subscription.unsubscribe();
    await post('unsubscribe', { endpoint });
}
