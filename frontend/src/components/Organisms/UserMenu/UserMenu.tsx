'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { signOut, useSession } from 'next-auth/react';
import { useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import { usePathname } from '@/i18n/navigation';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import Avatar from '@/components/Primitives/Avatar/Avatar';
import Div from '@/components/Primitives/Div/Div';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import LanguageSwitcher from '@/components/Primitives/LanguageSwitcher/LanguageSwitcher';
import ThemeToggle from '@/components/Primitives/ThemeToggle/ThemeToggle';
import { ESize, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { getPwaServerSnapshot, getPwaSnapshot, isIosDevice, promptPwaInstall, subscribePwa } from '@/lib/pwa';

interface IUserMenu {
    name: string;
}

const subscribeNoop = () => () => undefined;

/** "Install the app" for staff: the browser's own prompt, or the Share-sheet steps on iOS (which has none). */
function InstallAppItem() {
    const tCommon = useTranslations('common');
    const pwa = useSyncExternalStore(subscribePwa, getPwaSnapshot, getPwaServerSnapshot);
    const ios = useSyncExternalStore(subscribeNoop, isIosDevice, () => false);

    if (pwa.isInstalled) return null;

    if (pwa.canPrompt) {
        return (
            <button
                type="button"
                id="user-menu-install"
                onClick={() => void promptPwaInstall()}
                className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-start transition-colors hover:bg-gray-100"
            >
                <Icon name={IconComponentsEnum.arrowDown} size={ESize.sm} color="text-gray-700" />
                <Label variant={EVariantLabel.bodySmall} color="text-gray-700" className="cursor-pointer font-medium">
                    {tCommon('installApp')}
                </Label>
            </button>
        );
    }

    if (ios) {
        return (
            <Div className="px-2 py-1.5">
                <Label variant={EVariantLabel.caption} color="text-gray-500">
                    {tCommon('installAppIos')}
                </Label>
            </Div>
        );
    }

    return null;
}

const UserMenu = ({ name }: IUserMenu) => {
    const tCommon = useTranslations('common');
    const tAuth = useTranslations('auth');
    const pathname = usePathname();
    const { data: session } = useSession();
    const menuRef = useRef<HTMLDivElement>(null);
    const [leaving, setLeaving] = useState(false);
    const [open, setOpen] = useState(false);
    const [prevPathname, setPrevPathname] = useState(pathname);
    if (prevPathname !== pathname) {
        setPrevPathname(pathname);
        setOpen(false);
    }

    useEffect(() => {
        if (!open) return;
        const handlePointerDown = (event: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
                setOpen(false);
            }
        };
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setOpen(false);
        };
        document.addEventListener('mousedown', handlePointerDown);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handlePointerDown);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [open]);

    return (
        <div ref={menuRef} className="relative shrink-0">
            <button
                type="button"
                id="user-menu-trigger"
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label={name}
                onClick={() => setOpen((value) => !value)}
                className={twMerge(
                    'flex min-h-11 cursor-pointer items-center gap-1 rounded-full p-0.5 transition-colors hover:bg-gray-100',
                    open && 'bg-gray-100',
                )}
            >
                <Avatar id="user-menu-avatar" name={name} size={ESize.md} />
                <Icon
                    name={IconComponentsEnum.chevronDown}
                    size={ESize.xs}
                    color="text-gray-500"
                    className={twMerge('transition-transform', open && 'rotate-180')}
                />
            </button>

            {open ? (
                <Div className="absolute end-0 top-full z-50 pt-1.5">
                    <Div className="flex w-72 flex-col gap-1 rounded-xl border border-gray-100 bg-white p-1.5 shadow-md">
                    <Div className="flex items-center gap-3 px-2 py-2">
                        <Avatar
                            id="user-menu-avatar-detail"
                            name={name}
                            email={session?.user?.email ?? undefined}
                            size={ESize.md}
                            className="min-w-0"
                        />
                    </Div>

                    <Div className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 hover:bg-gray-100">
                        <Label variant={EVariantLabel.bodySmall} color="text-gray-700" className="font-medium">
                            {tCommon('language')}
                        </Label>
                        <LanguageSwitcher inline />
                    </Div>

                    <Div className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 hover:bg-gray-100">
                        <Label variant={EVariantLabel.bodySmall} color="text-gray-700" className="font-medium">
                            {tCommon('theme')}
                        </Label>
                        <ThemeToggle />
                    </Div>

                    <InstallAppItem />

                    <button
                        type="button"
                        id="user-menu-logout"
                        disabled={leaving}
                        aria-busy={leaving || undefined}
                        onClick={() => {
                            setLeaving(true);
                            void signOut().catch(() => setLeaving(false));
                        }}
                        className="flex w-full cursor-pointer disabled:cursor-default disabled:opacity-60 items-center gap-3 rounded-lg border-t border-gray-100 px-2 pb-1 pt-2.5 text-start transition-colors hover:bg-gray-100"
                    >
                        {leaving ? (
                            <Spinner size={ESize.sm} color="text-primary-600" />
                        ) : (
                            <Icon name={IconComponentsEnum.logOut} size={ESize.sm} color="text-primary-600" />
                        )}
                        <Label variant={EVariantLabel.bodySmall} color="text-primary-600" className="cursor-pointer font-medium">
                            {leaving ? tCommon('signingOut') : tAuth('logout')}
                        </Label>
                    </button>
                    </Div>
                </Div>
            ) : null}
        </div>
    );
};

export default UserMenu;
