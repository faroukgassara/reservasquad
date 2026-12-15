import type { ReactNode } from 'react';
import type { Locale, Messages } from 'next-intl';
import { getMessages } from 'next-intl/server';
import ExtraTexts from './ExtraTexts';

type Part = keyof Messages | { [K in keyof Messages]: `${K & string}.${keyof Messages[K] & string}` }[keyof Messages];

/** Only these texts: a whole part ("espace") or one section of it ("espace.login"). */
export function pickTexts(all: Messages, parts: readonly Part[]): Partial<Messages> {
    const picked: Record<string, unknown> = {};
    for (const part of parts) {
        const [name, section] = part.split('.') as [keyof Messages, string | undefined];
        if (section) {
            const texts = all[name] as Record<string, unknown>;
            picked[name] = { ...(picked[name] as object | undefined), [section]: texts[section] };
        } else {
            picked[name] = all[name];
        }
    }
    return picked as Partial<Messages>;
}

/** Every page has these: they come from the locale layout. */
export const SHARED_TEXTS = ['common', 'auth'] as const satisfies readonly Part[];

/**
 * The texts one area of the app needs in the browser, added to SHARED_TEXTS. A component whose
 * texts are missing here shows the name of the text and logs MISSING_MESSAGE: add its part.
 */
export default async function RouteTexts({
    params,
    parts,
    children,
}: Readonly<{ params: Promise<{ locale: string }>; parts: readonly Part[]; children: ReactNode }>) {
    const { locale } = await params;
    return <ExtraTexts messages={pickTexts(await getMessages({ locale: locale as Locale }), parts)}>{children}</ExtraTexts>;
}
