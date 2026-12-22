'use client';

import type { ComponentProps } from 'react';
import type { Session } from 'next-auth';
import { SessionProvider } from 'next-auth/react';
import { ModalsProvider } from '@/contexts/ModalsContext';
import { routing } from '@/i18n/routing';
import { NextIntlClientProvider } from 'next-intl';
import QueryProvider from './QueryProvider';
import LoadErrorBanner from './LoadErrorBanner';
import { ToastContainer } from 'react-toastify';
import { ThemeProvider } from 'next-themes';
import NextTopLoader from 'nextjs-toploader';
import ToastProvider from '@/contexts/ToastContext';
import AuthSessionListener from '@/components/providers/AuthSessionListener';
import PwaInit from '@/components/providers/PwaInit';
import WithChildren from '@/types/WithChildren';
import 'react-toastify/dist/ReactToastify.css';
import { TIME_ZONE } from '@/lib/format';

// The theme script only has to run from the server HTML; on the client React 19 warns about any executable <script>.
const themeScriptProps = typeof window === 'undefined' ? undefined : ({ type: 'application/json', suppressHydrationWarning: true } as const);

interface RouteProvidersProps extends WithChildren {
    session?: Session | null;
    locale: (typeof routing.locales)[number];
    messages: ComponentProps<typeof NextIntlClientProvider>['messages'];
}

export default function RouteProviders({ children, session, locale, messages }: Readonly<RouteProvidersProps>) {
    return (
        <NextIntlClientProvider locale={locale} messages={messages} timeZone={TIME_ZONE}>
            <ThemeProvider
                attribute='class'
                defaultTheme='system'
                enableSystem
                disableTransitionOnChange
                scriptProps={themeScriptProps}
            >
                <QueryProvider>
                    <SessionProvider session={session}>
                        <NextTopLoader
                            color="#253165"
                            height={3}
                            showSpinner={false}
                            crawl
                            speed={200}
                            zIndex={13000}
                        />
                        <AuthSessionListener />
                        <PwaInit />
                        <LoadErrorBanner />
                        <ToastProvider>
                            <ToastContainer style={{ zIndex: 12000 }} />
                            <ModalsProvider>
                                {children}
                            </ModalsProvider>
                        </ToastProvider>
                    </SessionProvider>
                </QueryProvider>
            </ThemeProvider>
        </NextIntlClientProvider>
    );
}
