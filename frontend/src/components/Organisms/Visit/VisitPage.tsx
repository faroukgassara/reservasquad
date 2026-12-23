import type { ReactNode } from 'react';
import type { Locale } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import Icon from '@/components/Primitives/Icon/Icon';
import { ESize, IconComponentsEnum } from '@/Enum/Enum';
import { Link } from '@/i18n/navigation';
import { toTunisInput } from '@/lib/format';
import { Routes } from '@/lib/routes';
import {
    hourText,
    priceText,
    sameHoursEveryDay,
    startingPrice,
    VISIT_PROFILES,
    visitDays,
    type VisitInfo,
    type VisitProfile,
} from '@/lib/visit';
import { businessData, localePath, pageData, siteOrigin } from '@/lib/visit-seo';
import VisitActionBar from './VisitActionBar';
import VisitFooter from './VisitFooter';
import VisitHero from './VisitHero';
import VisitPlace from './VisitPlace';
import VisitPrices from './VisitPrices';
import VisitRequestForm from './VisitRequestForm';
import VisitRooms from './VisitRooms';
import { VISIT_FORM_ID, VISIT_LINK, VISIT_NAVY, VISIT_ROOM_ID, VISIT_TEXT_ON_NAVY, VISIT_WIDTH } from './visitStyles';
import { sharePicture } from './visitMetadata';

function Section({ title, white, split, children }: Readonly<{ title: string; white?: boolean; split?: boolean; children: ReactNode }>) {
    return (
        <section className={`py-16 laptop:py-24 ${white ? 'bg-white' : ''}`}>
            <div className={`${VISIT_WIDTH} ${split ? 'laptop:grid laptop:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] laptop:gap-16' : ''}`}>
                <h2 className="ds-heading mb-8 text-balance font-heading text-[1.75rem] font-semibold leading-[1.15] text-gray-900 tablet:text-[2.5rem] laptop:mb-10 rtl:font-bold rtl:leading-[1.4]">
                    {title}
                </h2>
                {children}
            </div>
        </section>
    );
}

interface VisitPageProps {
    locale: Locale;
    /** The public this page speaks to. Null on the page for everyone. */
    profile: VisitProfile | null;
    info: VisitInfo | null;
    now: Date;
}

/** The page for someone who has never come: what the place is, what it costs, and how to come. */
export default async function VisitPage({ locale, profile, info, now }: Readonly<VisitPageProps>) {
    const t = await getTranslations({ locale, namespace: 'visit' });
    const today = toTunisInput(now).slice(0, 10);
    const hours = info?.hours ?? null;
    const rooms = info?.rooms ?? [];
    const packs = info?.companyPacks ?? [];
    const price = (value: number) => priceText(value, locale);
    const lowest = startingPrice(info?.passes ?? []);
    const slug = VISIT_PROFILES.find(({ key }) => key === profile)?.slug;
    const action =
        profile === 'trainers'
            ? { href: `#${VISIT_ROOM_ID}`, text: t('rooms.ask') }
            : { href: `#${VISIT_FORM_ID}`, text: t('hero.plan') };

    const prices = (
        <Section title={t('prices.title')} white>
            <VisitPrices locale={locale} info={info} />
        </Section>
    );
    const roomRental = rooms.length > 0 && (
        <Section title={t('rooms.title')} white={profile === 'trainers'}>
            <p className="-mt-3 mb-10 max-w-[40rem] text-lg text-gray-600 laptop:-mt-5">{t('rooms.text')}</p>
            <VisitRooms locale={locale} rooms={rooms} />
        </Section>
    );
    const weekHours = sameHoursEveryDay(hours)
        ?.map(({ opens, closes }) => t('prices.hours', { from: hourText(opens, locale), to: hourText(closes, locale) }))
        .join(t('faq.hoursAnd'));

    const questions: { name: string; answer: ReactNode }[] = [
        { name: 'book', answer: t('faq.book') },
        ...(hours ? [{ name: 'hours', answer: weekHours ? t('faq.hours', { hours: weekHours }) : t('faq.hoursVary') }] : []),
        { name: 'commit', answer: t('faq.commit') },
        { name: 'wifi', answer: t('faq.wifi') },
        {
            name: 'cafe',
            answer: (
                <>
                    {t('faq.cafe')}{' '}
                    <Link href={Routes.Menu} className={VISIT_LINK}>
                        {t('faq.cafeLink')}
                    </Link>
                </>
            ),
        },
        { name: 'print', answer: t('faq.print') },
        { name: 'app', answer: t('faq.app') },
    ];

    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{
                    __html: pageData(
                        businessData({
                            url: `${siteOrigin()}${localePath(locale, slug ? Routes.Visit.profile(slug) : Routes.Visit.index)}`,
                            description: t('meta.descriptionPlain'),
                            image: `${siteOrigin()}${sharePicture(locale)}`,
                            hours,
                            priceRange: lowest == null ? null : `${price(lowest)}+`,
                        }),
                    ),
                }}
            />
            <VisitHero
                locale={locale}
                title={profile ? t(`profiles.${profile}.title`) : t('hero.title')}
                lead={
                    profile
                        ? t(`profiles.${profile}.lead`)
                        : lowest == null
                          ? t('hero.leadPlain')
                          : t('hero.lead', { price: price(lowest) })
                }
                action={action}
                hours={hours}
                now={now}
                today={today}
            />

            <main>
                {profile ? (
                    <>
                        <section className="py-16 laptop:py-24">
                            <ul className={`grid grid-cols-1 gap-x-12 gap-y-10 tablet:grid-cols-3 ${VISIT_WIDTH}`}>
                                {(['one', 'two', 'three'] as const).map((point) => (
                                    <li key={point}>
                                        <h2 className="ds-heading text-balance font-heading text-display-sm text-gray-900">
                                            {t(`profiles.${profile}.${point}Title`)}
                                        </h2>
                                        <p className="mt-2 text-lg text-gray-600">{t(`profiles.${profile}.${point}`)}</p>
                                    </li>
                                ))}
                            </ul>
                        </section>
                        {profile === 'companies' && packs.length > 0 && (
                            <Section title={t('profiles.packsTitle')} white>
                                <p className="-mt-3 mb-8 max-w-[40rem] text-lg text-gray-600 laptop:-mt-5">{t('profiles.packsText')}</p>
                                <ul className="max-w-[44rem]">
                                    {packs.map((pack) => (
                                        <li key={pack.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-gray-100 py-5 last:border-0">
                                            <span className="ds-heading font-heading text-display-sm text-gray-900">{pack.name}</span>
                                            <span className="text-lg text-gray-600">
                                                {t.rich('profiles.packPrice', {
                                                    month: price(pack.perMonth),
                                                    year: price(pack.price),
                                                    strong: (text) => <span className="font-semibold text-gray-900">{text}</span>,
                                                })}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            </Section>
                        )}
                        {profile !== 'trainers' && profile !== 'companies' && prices}
                        {profile !== 'students' && roomRental}
                    </>
                ) : (
                    <>
                        <Section title={t('what.title')} split>
                            <div>
                                <p className="max-w-[40rem] text-pretty text-xl font-normal text-gray-900">{t('what.text')}</p>
                                <dl className="mt-10">
                                    {(['home', 'cafe', 'here'] as const).map((place) => (
                                        <div key={place} className="border-t border-gray-200 py-5 last:pb-0">
                                            <dt className={`ds-heading font-heading text-display-xs ${place === 'here' ? 'text-accent-600' : 'text-gray-900'}`}>
                                                {t(`what.${place}Title`)}
                                            </dt>
                                            <dd className={`mt-1 max-w-[36rem] text-pretty text-lg ${place === 'here' ? 'text-gray-900' : 'text-gray-600'}`}>
                                                {t(`what.${place}`)}
                                            </dd>
                                        </div>
                                    ))}
                                </dl>
                            </div>
                        </Section>
                        {prices}
                        <Section title={t('audiences.title')} split>
                            <ul>
                                {VISIT_PROFILES.map(({ key, slug: address }) => (
                                    <li key={key} className="border-t border-gray-200 last:border-b">
                                        <Link
                                            href={Routes.Visit.profile(address)}
                                            className="group flex items-center justify-between gap-6 py-5 text-xl text-gray-900"
                                        >
                                            <span className="underline decoration-transparent underline-offset-4 transition-colors duration-200 group-hover:decoration-current">
                                                {t(`audiences.${key}`)}
                                            </span>
                                            <Icon name={IconComponentsEnum.arrowRight} size={ESize.md} color="text-primary-500" className="rtl:-scale-x-100" />
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </Section>
                        {roomRental}
                    </>
                )}

                <section className={`py-16 laptop:py-24 ${VISIT_NAVY}`}>
                    <div className={`grid grid-cols-1 gap-x-16 gap-y-12 laptop:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] ${VISIT_WIDTH}`}>
                        <div>
                            <h2 className="ds-heading text-balance font-heading text-[1.75rem] font-semibold leading-[1.15] tablet:text-[2.5rem] rtl:font-bold rtl:leading-[1.4]">
                                {t('first.title')}
                            </h2>
                            <ol className="mt-8 flex flex-col gap-8 laptop:mt-10">
                                {(['tell', 'see', 'start'] as const).map((step, index) => (
                                    <li key={step} className="flex gap-5">
                                        <span aria-hidden="true" className="ds-heading w-6 shrink-0 font-heading text-display-md leading-[1.1] text-[#aab5e6]">
                                            {index + 1}
                                        </span>
                                        <div>
                                            <h3 className="ds-heading font-heading text-display-xs">{t(`first.${step}Title`)}</h3>
                                            <p className={`mt-1 max-w-[28rem] text-lg ${VISIT_TEXT_ON_NAVY}`}>{t(`first.${step}`)}</p>
                                        </div>
                                    </li>
                                ))}
                            </ol>
                        </div>
                        <div id={VISIT_ROOM_ID} className="scroll-mt-4">
                            <div id={VISIT_FORM_ID} className="scroll-mt-4 rounded-xxl bg-white p-5 tablet:p-10">
                                <VisitRequestForm
                                    days={visitDays(hours, now)}
                                    today={today}
                                    hours={hours}
                                    profile={profile}
                                    defaultKind={profile === 'trainers' ? 'ROOM' : 'VISIT'}
                                    requestsOpen={info?.requestsOpen ?? false}
                                />
                            </div>
                        </div>
                    </div>
                </section>

                {!profile && (
                    <Section title={t('faq.title')} split>
                        <div>
                            {questions.map(({ name, answer }) => (
                                <details key={name} className="group border-t border-gray-200 last:border-b">
                                    <summary className="flex cursor-pointer list-none items-center justify-between gap-6 rounded-lg py-5 text-lg font-semibold text-gray-900 [&::-webkit-details-marker]:hidden">
                                        {t(`faq.${name}Q` as 'faq.bookQ')}
                                        <Icon
                                            name={IconComponentsEnum.chevronDown}
                                            size={ESize.sm}
                                            color="text-gray-600"
                                            className="transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
                                        />
                                    </summary>
                                    <p className="max-w-[40rem] pb-6 text-lg text-gray-600">{answer}</p>
                                </details>
                            ))}
                        </div>
                    </Section>
                )}

                <Section title={t('place.title')} white>
                    <VisitPlace locale={locale} hours={hours} today={today} everyDay={weekHours} />
                </Section>
            </main>

            <VisitFooter locale={locale} action={action} onProfile={profile !== null} year={today.slice(0, 4)} />
            <VisitActionBar {...action} />
        </>
    );
}
