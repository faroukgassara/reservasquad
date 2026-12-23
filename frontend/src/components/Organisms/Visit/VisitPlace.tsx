import type { Locale } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { formatGridDay } from '@/lib/format';
import { dateFromKey, ltrHours } from '@/lib/opening-calendar-api';
import type { VisitHours } from '@/lib/visit';
import { MAP_URL } from '@/lib/visit-seo';
import { VISIT_LINK } from './visitStyles';

/** Where to come, and the hours of the seven days ahead. */
interface VisitPlaceProps {
    locale: Locale;
    hours: VisitHours | null;
    today: string;
    /** "de 8 h à minuit", when the seven days have the same hours. */
    everyDay?: string;
}

/** Where to come, and when: one line for a regular week, otherwise the seven days ahead. */
export default async function VisitPlace({ locale, hours, today, everyDay }: Readonly<VisitPlaceProps>) {
    const t = await getTranslations({ locale, namespace: 'visit.place' });
    return (
        <div className="grid grid-cols-1 gap-x-16 gap-y-10 laptop:grid-cols-2">
            <div>
                <p className="text-xl text-gray-900">{t('address')}</p>
                <p className="mt-2 text-lg text-gray-600">{t('landmark')}</p>
                {everyDay && <p className="mt-2 text-lg text-gray-600">{t('everyDay', { hours: everyDay })}</p>}
                <a href={MAP_URL} target="_blank" rel="noopener noreferrer" className={`mt-4 inline-flex min-h-11 items-center text-lg ${VISIT_LINK}`}>
                    {t('map')}
                </a>
            </div>
            {hours && !everyDay && (
                <div>
                    <h3 id="visit-week" className="text-lg font-semibold text-gray-900">
                        {t('week')}
                    </h3>
                    <table aria-labelledby="visit-week" className="mt-2 w-full max-w-[28rem] border-collapse">
                        <tbody>
                            {hours.days.map((day) => (
                                <tr
                                    key={day.date}
                                    className={`border-b border-gray-100 text-md last:border-0 ${day.date === today ? 'font-semibold text-gray-900' : 'font-normal text-gray-600'}`}
                                >
                                    <th scope="row" className="py-2.5 pe-4 text-start [font-weight:inherit]">
                                        {day.date === today
                                            ? t('today')
                                            : formatGridDay(dateFromKey(day.date), locale, { weekday: 'long', day: 'numeric', month: 'long' })}
                                    </th>
                                    <td className="py-2.5 text-end">{day.ranges.length ? ltrHours(day.ranges) : t('closed')}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
