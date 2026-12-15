'use client';

import { motion } from 'framer-motion';
import { useTranslations } from 'next-intl';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import { ESPACE_TAB_LINKS, isEspaceNavActive } from '@/components/Organisms/Espace/EspaceNavLinks';
import { EspaceYearEndTabSparkles } from '@/components/Organisms/Espace/EspaceYearEnd';
import { ESize, EVariantLabel } from '@/Enum/Enum';
import { Link, usePathname } from '@/i18n/navigation';

export default function EspaceBottomNav() {
    const t = useTranslations('espace');
    const pathname = usePathname();

    return (
        <nav
            aria-label={t('nav.label')}
            className="border-t border-gray-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md"
        >
            <ul className="mx-auto flex max-w-lg">
                {ESPACE_TAB_LINKS.map((link) => {
                    const active = isEspaceNavActive(pathname, link.href);
                    const tone = active ? 'text-primary-500' : 'text-gray-500';

                    return (
                        <li key={link.href} className="flex-1">
                            <Link
                                href={link.href}
                                aria-current={active ? 'page' : undefined}
                                className="relative flex min-h-16 flex-col items-center justify-center gap-1 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-primary-500"
                            >
                                {active ? (
                                    <motion.span
                                        layoutId="espace-nav-indicator"
                                        className="absolute top-0 h-0.5 w-10 rounded-full bg-accent-500"
                                        transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                                    />
                                ) : null}
                                {active ? <EspaceYearEndTabSparkles /> : null}
                                <Icon name={link.icon} size={ESize.md} color={tone} />
                                <Label variant={EVariantLabel.caption} color={tone}>
                                    {t(link.labelKey)}
                                </Label>
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </nav>
    );
}
