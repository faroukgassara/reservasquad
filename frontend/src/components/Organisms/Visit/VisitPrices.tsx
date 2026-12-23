import type { Locale } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { dayLine, hourText, priceText, type PublicPass, type VisitInfo } from '@/lib/visit';
import VisitWhatsAppLink from './VisitWhatsAppLink';
import { VISIT_BUTTON, VISIT_FORM_ID, VISIT_LINK } from './visitStyles';

const NAMES = { MORNING: 'morning', EVENING: 'evening', DAY: 'day' } as const;
/** A week is where most people can start: long enough to take the habit. */
const START_DAYS = 7;

/** What a pass costs: one day as a line of hours, then the longer ones with the price of a day. */
export default async function VisitPrices({ locale, info }: Readonly<{ locale: Locale; info: VisitInfo | null }>) {
    const t = await getTranslations({ locale, namespace: 'visit' });
    const passes = info?.passes ?? [];
    if (!passes.length) {
        return (
            <p className="max-w-[40rem] text-lg text-gray-600">
                {t('prices.unavailable')}{' '}
                <VisitWhatsAppLink className={VISIT_LINK}>{t('hero.whatsapp')}</VisitWhatsAppLink>
            </p>
        );
    }

    const price = (value: number) => priceText(value, locale);
    const long = passes.filter((pass) => pass.kind === 'LONG');
    const others = passes.filter((pass) => pass.kind === 'OTHER');
    const lengthOf = ({ duration, unit }: PublicPass) => (duration && unit ? t(`prices.length${unit}`, { count: duration }) : '');

    return (
        <>
            <div className="grid grid-cols-1 gap-x-16 gap-y-12 laptop:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
                <div>
                    <ul className="flex flex-col gap-6">
                        {dayLine(passes).map(({ pass, start, length }) => (
                            <li key={pass.id}>
                                <div className="flex items-baseline justify-between gap-4">
                                    <span className="text-lg font-medium text-gray-900">
                                        {pass.kind in NAMES ? t(`prices.${NAMES[pass.kind as keyof typeof NAMES]}`) : pass.name}
                                    </span>
                                    <span className="ds-heading whitespace-nowrap font-heading text-display-sm text-gray-900">{price(pass.price)}</span>
                                </div>
                                <div className="relative mt-2 h-10 overflow-hidden rounded-lg bg-gray-50 dark:bg-[#ffffff1f]">
                                    <span
                                        className="absolute inset-y-0 flex items-center rounded-lg bg-primary-500 px-3.5 text-sm font-medium text-white"
                                        style={{ insetInlineStart: `${start}%`, width: `${length}%` }}
                                    >
                                        {pass.hours &&
                                            t('prices.hours', { from: hourText(pass.hours.from, locale), to: hourText(pass.hours.to, locale) })}
                                    </span>
                                </div>
                            </li>
                        ))}
                    </ul>
                    {others.length > 0 && (
                        <ul className="mt-6 flex flex-col gap-3">
                            {others.map((pass) => (
                                <li key={pass.id} className="flex items-baseline justify-between gap-4 text-lg text-gray-900">
                                    <span>{pass.name}</span>
                                    <span className="whitespace-nowrap font-semibold">{price(pass.price)}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                    <div className="mt-6 flex max-w-[34rem] flex-col gap-1 text-md text-gray-600">
                        {info?.nightExtra != null && <p>{t('prices.night', { price: price(info.nightExtra) })}</p>}
                        <p>{t('prices.pay')}</p>
                    </div>
                </div>

                {long.length > 0 && (
                    <div>
                        <h3 id="visit-long" className="ds-heading font-heading text-display-xs text-gray-900">
                            {t('prices.longTitle')}
                        </h3>
                        <table aria-labelledby="visit-long" className="mt-2 w-full border-collapse text-start">
                            <tbody>
                                {long.map((pass) => (
                                    <tr key={pass.id} className="border-b border-gray-100 last:border-0">
                                        <th scope="row" className="py-3 pe-3 text-start text-lg font-medium text-gray-900">
                                            {lengthOf(pass)}
                                            {pass.unit === 'DAY' && pass.duration === START_DAYS && (
                                                <span className="block text-sm font-semibold text-accent-600 dark:text-accent-700">{t('prices.start')}</span>
                                            )}
                                        </th>
                                        <td className="py-3 pe-3 text-end text-lg font-semibold text-gray-900">{price(pass.price)}</td>
                                        <td className="py-3 text-end text-md text-gray-600">
                                            {pass.perDay != null && t('prices.perDay', { price: price(pass.perDay) })}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
            <a href={`#${VISIT_FORM_ID}`} className={`mt-10 w-full sm:w-auto ${VISIT_BUTTON}`}>
                {t('hero.plan')}
            </a>
        </>
    );
}
