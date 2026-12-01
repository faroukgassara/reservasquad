interface BeforeInstallPromptEvent extends Event {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface PwaInstallState {
    canPrompt: boolean;
    isInstalled: boolean;
}

const listeners = new Set<() => void>();
let deferredPrompt: BeforeInstallPromptEvent | null = null;
let isInstalled = false;
let initialized = false;
let snapshot: PwaInstallState = { canPrompt: false, isInstalled: false };

const SERVER_SNAPSHOT: PwaInstallState = { canPrompt: false, isInstalled: false };

function publish() {
    snapshot = { canPrompt: deferredPrompt !== null, isInstalled };
    listeners.forEach((listener) => listener());
}

export function initPwa() {
    if (initialized || typeof window === 'undefined') return;
    initialized = true;

    isInstalled =
        window.matchMedia('(display-mode: standalone)').matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true;

    window.addEventListener('beforeinstallprompt', (event) => {
        event.preventDefault();
        deferredPrompt = event as BeforeInstallPromptEvent;
        publish();
    });

    window.addEventListener('appinstalled', () => {
        deferredPrompt = null;
        isInstalled = true;
        publish();
    });

    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
        navigator.serviceWorker.register('/sw.js').catch((error: unknown) => {
            console.error('Service worker registration failed', error);
        });
    }

    publish();
}

export function subscribePwa(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

export const getPwaSnapshot = () => snapshot;
export const getPwaServerSnapshot = () => SERVER_SNAPSHOT;

export async function promptPwaInstall() {
    if (!deferredPrompt) return;
    const prompt = deferredPrompt;
    deferredPrompt = null;
    publish();
    await prompt.prompt();
    await prompt.userChoice;
}

export function isIosDevice() {
    return /iphone|ipad|ipod/i.test(navigator.userAgent);
}
