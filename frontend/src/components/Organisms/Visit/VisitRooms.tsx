import type { Locale } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { getMediaUrl } from '@/lib/media-url';
import { listText, priceText, type PublicRoom } from '@/lib/visit';
import { VISIT_LINK, VISIT_ROOM_ID } from './visitStyles';

/** The rooms rented by the hour: one mark for each place, and the photo of the room when it has one. */
export default async function VisitRooms({ locale, rooms }: Readonly<{ locale: Locale; rooms: PublicRoom[] }>) {
    const t = await getTranslations({ locale, namespace: 'visit.rooms' });
    return (
        <ul className="grid grid-cols-1 gap-x-16 gap-y-10 tablet:grid-cols-2">
            {rooms.map((room) => (
                <li key={room.id}>
                    {room.imageUrl && (
                        // eslint-disable-next-line @next/next/no-img-element -- stored by the API, whose address changes with the installation
                        <img src={getMediaUrl(room.imageUrl)} alt="" loading="lazy" className="mb-5 aspect-[16/10] w-full rounded-xl object-cover" />
                    )}
                    <h3 className="ds-heading font-heading text-display-sm text-gray-900">{room.name}</h3>
                    <p className="mt-1 text-lg text-gray-600">
                        {listText(
                            [t('places', { count: room.capacity }), t('perHour', { price: priceText(room.pricePerHour, locale) })],
                            locale,
                        )}
                    </p>
                    <div aria-hidden="true" className="mt-4 flex max-w-[17rem] flex-wrap gap-1.5">
                        {Array.from({ length: Math.min(room.capacity, 60) }, (_, seat) => (
                            <span key={seat} className="size-4 rounded-b-xs rounded-t-md bg-primary-400" />
                        ))}
                    </div>
                    <a href={`#${VISIT_ROOM_ID}`} className={`mt-3 inline-flex min-h-11 items-center text-md ${VISIT_LINK}`}>
                        {t('ask')}
                    </a>
                </li>
            ))}
        </ul>
    );
}
