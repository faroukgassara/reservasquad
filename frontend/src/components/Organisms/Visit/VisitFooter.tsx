import Image from 'next/image';
import type { Locale } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import logo from '@/assets/images/bibliosquad-logo-dark.png';
import Icon from '@/components/Primitives/Icon/Icon';
import { ESize, IconComponentsEnum } from '@/Enum/Enum';
import { Link } from '@/i18n/navigation';
import { COMPANY } from '@/lib/company';
import { Routes } from '@/lib/routes';
import VisitWhatsAppLink from './VisitWhatsAppLink';
import {
    VISIT_BUTTON,
    VISIT_BUTTON_ON_NAVY,
    VISIT_ICON_ON_NAVY,
    VISIT_NAVY,
    VISIT_RING_ON_NAVY,
    VISIT_TEXT_ON_NAVY,
    VISIT_WIDTH,
    type VisitAction,
} from './visitStyles';

const TITLE = 'flex min-h-9 items-center text-md text-[#aab5e6] tablet:min-h-10';
const LINK =
    'inline-flex min-h-11 items-center rounded-lg underline decoration-transparent underline-offset-4 transition-colors duration-200 hover:decoration-current';

/** Two columns on tablets, for each half of the footer; on wider screens the halves stand side by side. */
const PAIR = 'grid grid-cols-1 gap-x-8 tablet:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] md:gap-x-12';

interface VisitFooterProps {
    locale: Locale;
    action: VisitAction;
    /** On the page of one public: adds the way to the page for everyone. */
    onProfile: boolean;
    year: string;
}

/** The page ends on the wall it started on: who we are, how to reach us, and the doors of the app. */
export default async function VisitFooter({ locale, action, onProfile, year }: Readonly<VisitFooterProps>) {
    const t = await getTranslations({ locale, namespace: 'visit' });
    const networks = [
        { href: COMPANY.instagramUrl, name: t('sources.instagram'), icon: IconComponentsEnum.instagram },
        { href: COMPANY.facebookUrl, name: t('sources.facebook'), icon: IconComponentsEnum.facebook },
    ];

    return (
        // On phones, the room at the bottom is for the bar that stays under the thumb.
        <footer className={`pb-28 pt-10 tablet:pb-6 tablet:pt-16 ${VISIT_NAVY} ${VISIT_RING_ON_NAVY}`}>
            <div className={VISIT_WIDTH}>
                <div className="grid grid-cols-1 gap-x-16 gap-y-8 laptop:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
                    <div className={`tablet:items-end laptop:flex laptop:flex-col laptop:items-start laptop:justify-between ${PAIR}`}>
                        <div>
                            <Link href={Routes.Visit.index} aria-label={t('header.home')} className="inline-flex min-h-11 items-center rounded-lg align-top tablet:min-h-10">
                                <Image src={logo} alt="" className="h-9 w-auto tablet:h-10" />
                            </Link>
                            <p className={`mt-2 max-w-[19rem] text-balance text-lg ${VISIT_TEXT_ON_NAVY}`}>{t('hero.title')}</p>
                        </div>
                        {/* On phones, the bar has this button already. */}
                        <div className="hidden tablet:flex">
                            <a href={action.href} className={VISIT_BUTTON}>
                                {action.text}
                            </a>
                        </div>
                    </div>
                    <div className={`gap-y-6 ${PAIR}`}>
                        <div>
                            <h2 className={TITLE}>{t('footer.contact')}</h2>
                            <address className="flex flex-col items-start text-md not-italic">
                                <a href={`tel:+216${COMPANY.phone}`} dir="ltr" className={`ds-heading font-heading text-display-md ${LINK}`}>
                                    {COMPANY.phone.replace(/^(\d{2})(\d{3})(\d{3})$/, '$1 $2 $3')}
                                </a>
                                <a href={`mailto:${COMPANY.email}`} dir="ltr" className={LINK}>
                                    {COMPANY.email}
                                </a>
                                <span className="mt-4 flex gap-2">
                                    <VisitWhatsAppLink className={VISIT_BUTTON_ON_NAVY}>
                                        <Icon name={IconComponentsEnum.whatsapp} size={ESize.sm} color="text-white" />
                                        {t('sources.whatsapp')}
                                    </VisitWhatsAppLink>
                                    {networks.map(
                                        ({ href, name, icon }) =>
                                            href && (
                                                <a
                                                    key={href}
                                                    href={href}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    aria-label={name}
                                                    className={VISIT_ICON_ON_NAVY}
                                                >
                                                    <Icon name={icon} size={ESize.sm} color="text-white" />
                                                </a>
                                            ),
                                    )}
                                </span>
                            </address>
                        </div>
                        <nav aria-labelledby="visit-links">
                            <h2 id="visit-links" className={TITLE}>
                                {t('footer.links')}
                            </h2>
                            <ul className="flex flex-wrap gap-x-6 text-md tablet:flex-col">
                                {[
                                    ...(onProfile ? [{ href: Routes.Visit.index, text: t('profiles.all') }] : []),
                                    { href: Routes.Menu, text: t('footer.menu') },
                                    { href: Routes.Espace.login, text: t('footer.student') },
                                ].map(({ href, text }) => (
                                    <li key={href}>
                                        <Link href={href} className={LINK}>
                                            {text}
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </nav>
                    </div>
                </div>
                <p className="mt-6 border-t border-[#ffffff33] pt-5 text-sm text-[#aab5e6] tablet:mt-12 tablet:pt-6">
                    <span dir="ltr">{`© ${year} ${COMPANY.name}`}</span>
                </p>
            </div>
        </footer>
    );
}
