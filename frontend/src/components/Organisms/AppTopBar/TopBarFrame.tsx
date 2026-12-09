'use client';

import type { ReactNode, Ref } from 'react';
import { useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import { Link } from '@/i18n/navigation';
import BrandLogo from '@/components/Primitives/BrandLogo/BrandLogo';
import Div from '@/components/Primitives/Div/Div';

export interface ITopBarFrame {
    /**
     * `app`: one row on every screen. `till`: on phones the account joins the module switcher on the
     * first row and the controls spread across a second one; from tablet up it is the same single row.
     */
    variant?: 'app' | 'till';
    homeHref: string;
    headerRef?: Ref<HTMLElement>;
    /** Before the logo, e.g. the menu button of the phone drawer. */
    menuButton?: ReactNode;
    /** Right of the logo (the module switcher). */
    switcher?: ReactNode;
    /** The section links, laptop and up. Stretched over the full bar height. */
    nav?: ReactNode;
    /** Icon controls before the account. */
    actions?: ReactNode;
    account: ReactNode;
}

/**
 * The one top bar of the staff app: same height, padding, logo and spacing on every screen.
 * The back office and the till differ only by what they put in the slots, and `variant` for phones.
 */
export default function TopBarFrame({
    variant = 'app',
    homeHref,
    headerRef,
    menuButton,
    switcher,
    nav,
    actions,
    account,
}: Readonly<ITopBarFrame>) {
    const tCommon = useTranslations('common');
    const stacked = variant === 'till';

    return (
        <header
            ref={headerRef}
            className={twMerge(
                'w-full shrink-0 border-b border-gray-200 bg-white px-4 sm:flex sm:h-18 sm:items-center sm:px-6',
                stacked ? 'flex flex-wrap items-center gap-2 py-2 sm:flex-nowrap sm:py-0' : 'py-3 sm:py-0',
            )}
        >
            <Div
                className={twMerge(
                    'items-center gap-2 sm:gap-4 tablet:gap-6',
                    stacked ? 'contents sm:flex sm:h-full sm:w-full' : 'flex w-full sm:h-full',
                )}
            >
                <Div className="flex shrink-0 items-center gap-2 sm:gap-4 tablet:gap-6">
                    {menuButton}
                    <Link href={homeHref} className="flex shrink-0 items-center">
                        <BrandLogo
                            alt={tCommon('brandLogoAlt')}
                            height={28}
                            className="h-6 w-6 overflow-hidden object-cover object-left sm:h-7 sm:w-auto"
                            priority
                        />
                    </Link>
                    {switcher ? (
                        <>
                            <Div className="hidden h-6 w-px bg-gray-200 sm:block" />
                            {switcher}
                        </>
                    ) : null}
                </Div>

                {nav}

                <Div className={stacked ? 'contents sm:ms-auto sm:flex sm:shrink-0 sm:items-center sm:gap-3' : 'ms-auto flex shrink-0 items-center gap-2 sm:gap-3'}>
                    {actions ? (
                        <Div
                            className={
                                stacked
                                    ? 'order-3 flex w-full items-center justify-between gap-1 sm:order-none sm:w-auto sm:justify-start sm:gap-2'
                                    : 'flex items-center gap-2 sm:gap-3'
                            }
                        >
                            {actions}
                        </Div>
                    ) : null}
                    <Div className={stacked ? 'order-2 ms-auto sm:order-none sm:ms-0' : undefined}>{account}</Div>
                </Div>
            </Div>
        </header>
    );
}
