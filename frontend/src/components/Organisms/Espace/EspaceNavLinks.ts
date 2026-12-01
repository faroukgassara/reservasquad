import { IconComponentsEnum } from '@/Enum/Enum';
import { Routes } from '@/lib/routes';

export const ESPACE_NAV_LINKS = [
    { href: Routes.Espace.index, labelKey: 'nav.home' as const, icon: IconComponentsEnum.home },
    { href: Routes.Espace.buvette, labelKey: 'nav.buvette' as const, icon: IconComponentsEnum.shoppingCart },
    { href: Routes.Espace.games, labelKey: 'nav.games' as const, icon: IconComponentsEnum.squaresFour },
    { href: Routes.Espace.classement, labelKey: 'nav.rewards' as const, icon: IconComponentsEnum.star },
    { href: Routes.Espace.profil, labelKey: 'nav.profile' as const, icon: IconComponentsEnum.user },
] as const;

export function isEspaceNavActive(pathname: string, href: string) {
    if (href === Routes.Espace.index) return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
}
