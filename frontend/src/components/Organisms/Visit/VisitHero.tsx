import Image from 'next/image';
import type { Locale } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import logo from '@/assets/images/bibliosquad-logo-dark.png';
import Icon from '@/components/Primitives/Icon/Icon';
import LanguageSwitcher from '@/components/Primitives/LanguageSwitcher/LanguageSwitcher';
import { ESize, IconComponentsEnum } from '@/Enum/Enum';
import { Link } from '@/i18n/navigation';
import { formatGridDay } from '@/lib/format';
import { dateFromKey } from '@/lib/opening-calendar-api';
import { Routes } from '@/lib/routes';
import { hourText, nearDay, openingStatus, skyAt, type VisitHours } from '@/lib/visit';
import VisitScene, { SCENE_LIGHT } from './VisitScene';
import VisitWhatsAppLink from './VisitWhatsAppLink';
import {
    VISIT_BUTTON,
    VISIT_BUTTON_ON_NAVY,
    VISIT_HERO_ID,
    VISIT_RING_ON_NAVY,
    VISIT_TEXT_ON_NAVY,
    VISIT_WIDTH,
    type VisitAction,
} from './visitStyles';

interface VisitHeroProps {
    locale: Locale;
    title: string;
    lead: string;
    action: VisitAction;
    hours: VisitHours | null;
    now: Date;
    today: string;
}

export default async function VisitHero({ locale, title, lead, action, hours, now, today }: Readonly<VisitHeroProps>) {
    const t = await getTranslations({ locale, namespace: 'visit' });
    const sky = skyAt(now);
    const status = openingStatus(hours, now);

    const statusText = () => {
        if (!status) return null;
        if (status.kind === 'OPEN') return t('status.open', { time: hourText(status.until, locale) });
        if (status.kind === 'TODAY') return t('status.today', { time: hourText(status.at, locale) });
        const day =
            nearDay(status.date, today) === 'tomorrow'
                ? t('status.tomorrow')
                : formatGridDay(dateFromKey(status.date), locale, { weekday: 'long', day: 'numeric', month: 'long' });
        return status.at ? t('status.later', { day, time: hourText(status.at, locale) }) : t('status.laterDay', { day });
    };
    const line = statusText();

    return (
        <header id={VISIT_HERO_ID} className={`overflow-hidden text-white ${VISIT_RING_ON_NAVY}`} style={{ background: SCENE_LIGHT[sky].wall }}>
            <div className={VISIT_WIDTH}>
                <div className="flex items-center justify-between gap-4 pt-4 tablet:pt-6">
                    <Link href={Routes.Visit.index} aria-label={t('header.home')} className="rounded-lg">
                        <Image src={logo} alt="" className="h-9 w-auto tablet:h-10" priority />
                    </Link>
                    <div className="flex items-center gap-1 tablet:gap-3">
                        <Link
                            href={Routes.Espace.login}
                            className="inline-flex min-h-11 items-center rounded-lg px-3 text-md font-semibold text-white underline decoration-transparent underline-offset-4 transition-colors duration-200 hover:decoration-current"
                        >
                            {t('header.account')}
                        </Link>
                        <LanguageSwitcher compact menuPlacement="top" />
                    </div>
                </div>

                <div className="grid laptop:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] laptop:gap-10">
                    <div className="pb-8 pt-9 tablet:pt-14 laptop:self-center laptop:pb-20 laptop:pt-16">
                        <h1 className="ds-heading text-balance font-heading text-[2.35rem] font-bold leading-[1.08] tablet:text-[3.25rem] laptop:text-[3.5rem] xl:text-[4rem] rtl:text-[2rem] rtl:leading-[1.35] rtl:tablet:text-[2.75rem] rtl:xl:text-[3.25rem]">
                            {title}
                        </h1>
                        <p className={`mt-5 max-w-[34rem] text-pretty text-lg tablet:text-xl tablet:font-normal ${VISIT_TEXT_ON_NAVY}`}>{lead}</p>
                        <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                            <a href={action.href} className={VISIT_BUTTON}>
                                {action.text}
                            </a>
                            <VisitWhatsAppLink className={VISIT_BUTTON_ON_NAVY}>
                                <Icon name={IconComponentsEnum.whatsapp} size={ESize.sm} color="text-white" />
                                {t('hero.whatsapp')}
                            </VisitWhatsAppLink>
                        </div>
                        {line && (
                            <p className="mt-6 flex items-center gap-2.5 text-md font-medium text-white">
                                <span
                                    aria-hidden="true"
                                    className={`size-2.5 shrink-0 rounded-full ${status?.kind === 'OPEN' ? 'bg-[#4ade80]' : 'bg-[#ffffff80]'}`}
                                />
                                {line}
                            </p>
                        )}
                    </div>
                    <VisitScene
                        sky={sky}
                        rtl={locale === 'ar'}
                        label={t('meta.imageAlt')}
                        className="mx-auto block w-full max-w-[40rem] self-end laptop:w-[calc(100%+2.5rem)] laptop:max-w-none lg:w-[calc(100%+5rem)] xl:w-[calc(100%+8rem)]"
                    />
                </div>
            </div>
            {/* The desk runs across the whole wall. */}
            <div aria-hidden="true" className="h-3.5 bg-[#f7f8fc] dark:bg-[#c9cfe4]" />
        </header>
    );
}
