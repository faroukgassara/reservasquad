'use client';

/**
 * Which sign-in page a visitor of the shared password and activation pages came from, and the email
 * they typed there. The email is kept in the tab's storage, never in a URL (history, logs, Referer).
 */

import { useSyncExternalStore } from 'react';
import { Routes } from '@/lib/routes';

export type AuthOrigin = 'espace' | 'staff';

// localStorage: an emailed reset or activation link opens in a new tab.
const ORIGIN_KEY = 'auth-origin';
const EMAIL_KEY = 'auth-email';

export function rememberAuthOrigin(origin: AuthOrigin) {
    try {
        localStorage.setItem(ORIGIN_KEY, origin);
    } catch {
        // Without storage the pages fall back to the staff sign-in, which accepts students too.
    }
}

export function carryLoginEmail(email: string) {
    const value = email.trim();
    if (!value) return;
    try {
        sessionStorage.setItem(EMAIL_KEY, value);
    } catch {
        // The email is only a convenience.
    }
}

export function carriedLoginEmail(): string {
    try {
        return sessionStorage.getItem(EMAIL_KEY) ?? '';
    } catch {
        return '';
    }
}

/** Once signed in, the email must not wait in this tab for the next person. */
export function forgetLoginEmail() {
    try {
        sessionStorage.removeItem(EMAIL_KEY);
    } catch {
        // Nothing stored, nothing to forget.
    }
}

function readIsStudent(): boolean {
    if (new URLSearchParams(window.location.search).get('from') === 'espace') return true;
    try {
        return localStorage.getItem(ORIGIN_KEY) === 'espace';
    } catch {
        return false;
    }
}

const subscribe = () => () => {};

export function useAuthOrigin(): { isStudent: boolean; loginPath: string } {
    const isStudent = useSyncExternalStore(subscribe, readIsStudent, () => false);
    return { isStudent, loginPath: isStudent ? Routes.Espace.login : Routes.Login };
}
