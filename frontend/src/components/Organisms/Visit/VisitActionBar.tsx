'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import Icon from '@/components/Primitives/Icon/Icon';
import { ESize, IconComponentsEnum } from '@/Enum/Enum';
import VisitWhatsAppLink from './VisitWhatsAppLink';
import { VISIT_BUTTON, VISIT_FORM_ID, VISIT_HERO_ID, type VisitAction } from './visitStyles';

/** On phones, keeps the two ways to reach us under the thumb, except where the page already shows them. */
export default function VisitActionBar({ href, text }: Readonly<VisitAction>) {
    const t = useTranslations('visit.hero');
    const [shown, setShown] = useState(false);

    useEffect(() => {
        const onScreen = new Set<Element>();
        const observer = new IntersectionObserver((entries) => {
            entries.forEach((entry) => (entry.isIntersecting ? onScreen.add(entry.target) : onScreen.delete(entry.target)));
            setShown(onScreen.size === 0);
        });
        [VISIT_HERO_ID, VISIT_FORM_ID].forEach((id) => {
            const section = document.getElementById(id);
            if (section) observer.observe(section);
        });
        return () => observer.disconnect();
    }, []);

    return (
        <div
            inert={!shown}
            className={`fixed inset-x-0 bottom-0 z-40 flex gap-2 border-t border-gray-100 bg-white px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 transition-transform duration-200 ease-out motion-reduce:transition-none tablet:hidden ${shown ? '' : 'translate-y-full'}`}
        >
            <a href={href} className={`flex-1 ${VISIT_BUTTON}`}>
                {text}
            </a>
            <VisitWhatsAppLink
                label={t('whatsapp')}
                className="ds-btn inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-gray-200 text-gray-900"
            >
                <Icon name={IconComponentsEnum.whatsapp} size={ESize.md} color="text-gray-900" />
            </VisitWhatsAppLink>
        </div>
    );
}
