import { useQuery } from '@tanstack/react-query';
import { IconComponentsEnum } from '@/Enum/Enum';
import { Routes } from '@/lib/routes';
import { fetchStudentCredit, STUDENT_CREDIT_QUERY_KEY } from '@/lib/student-api';

export const ESPACE_NAV_LINKS = [
    { href: Routes.Espace.index, labelKey: 'nav.home' as const, icon: IconComponentsEnum.home },
    { href: Routes.Espace.buvette, labelKey: 'nav.buvette' as const, icon: IconComponentsEnum.shoppingCart },
    { href: Routes.Espace.games, labelKey: 'nav.games' as const, icon: IconComponentsEnum.squaresFour },
    { href: Routes.Espace.classement, labelKey: 'nav.rewards' as const, icon: IconComponentsEnum.star },
    { href: Routes.Espace.messages, labelKey: 'nav.messages' as const, icon: IconComponentsEnum.message, sideOnly: true },
    { href: Routes.Espace.credit, labelKey: 'nav.credit' as const, icon: IconComponentsEnum.wallet, needsCredit: true, sideOnly: true },
    { href: Routes.Espace.profil, labelKey: 'nav.profile' as const, icon: IconComponentsEnum.user },
] as const;

/**
 * The phone's bottom bar: always the same five, so no tab moves under the thumb.
 * "Crédit" and "Messages" are reached from the home page there.
 */
export const ESPACE_TAB_LINKS = ESPACE_NAV_LINKS.filter((link) => !('sideOnly' in link));

/** The side menu's links: "Crédit" only appears when the student has credit on file. */
export function useEspaceNavLinks() {
    const { data } = useQuery({
        queryKey: STUDENT_CREDIT_QUERY_KEY,
        queryFn: fetchStudentCredit,
        staleTime: 5 * 60 * 1000,
    });
    const hasCredit = (data?.credits.length ?? 0) > 0;
    return ESPACE_NAV_LINKS.filter((link) => !('needsCredit' in link) || hasCredit);
}

export function isEspaceNavActive(pathname: string, href: string) {
    if (href === Routes.Espace.index) return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
}
