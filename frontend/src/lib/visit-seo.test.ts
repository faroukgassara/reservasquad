import { describe, expect, it } from 'vitest';
import { businessData, cardLanguage, languageLinks, pageData, siteOrigin } from './visit-seo';
import type { VisitHours } from './visit';

const hours: VisitHours = {
    before: { date: '2026-12-21', ranges: [] },
    days: [
        { date: '2026-12-22', closed: false, note: null, ranges: [{ opens: '08:00', closes: '00:00' }] },
        { date: '2026-12-23', closed: true, note: 'Férié', ranges: [] },
        { date: '2026-12-24', closed: false, note: null, ranges: [{ opens: '08:00', closes: '17:00' }, { opens: '19:00', closes: '03:00' }] },
    ],
    nextOpen: null,
};

describe('what search engines read', () => {
    it('gives the address of a page in each language, English without a prefix', () => {
        expect(languageLinks('/visite')).toEqual({
            fr: '/fr/visite',
            en: '/visite',
            ar: '/ar/visite',
            'x-default': '/visite',
        });
    });

    it('knows the public address of the site, without a slash at the end', () => {
        expect(siteOrigin({ NEXT_PUBLIC_FRONT_URL: 'https://workspace.example.com/', NEXTAUTH_URL: 'http://localhost:3000' })).toBe(
            'https://workspace.example.com',
        );
        expect(siteOrigin({ NEXTAUTH_URL: 'http://localhost:3000' })).toBe('http://localhost:3000');
        expect(siteOrigin({ NEXT_PUBLIC_FRONT_URL: '' })).toBe('http://localhost:3000');
    });

    it('gives the card of a shared link in French, and leaves everyone else their language', () => {
        const asks = (userAgent: string, language?: string) =>
            cardLanguage(new Headers({ 'user-agent': userAgent, ...(language && { 'accept-language': language }) }));
        for (const robot of ['WhatsApp/2.24.8.78 A', 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)', 'TelegramBot (like TwitterBot)']) {
            expect(asks(robot)).toBe('fr');
            expect(asks(robot, 'ar-TN')).toBeNull();
        }
        expect(asks('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)')).toBeNull();
        expect(asks('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 [FBAN/FBIOS]', 'ar')).toBeNull();
        expect(cardLanguage(new Headers())).toBeNull();
    });

    it('describes the business, with the hours of each date', () => {
        const data = businessData({ url: 'https://workspace.example.com/fr/visite', description: 'Une place au calme', image: 'https://workspace.example.com/visite/fr.png', hours, priceRange: 'À partir de 5 DT' });
        expect(data).toMatchObject({
            '@context': 'https://schema.org',
            '@type': 'LocalBusiness',
            name: 'Biblio Squad',
            url: 'https://workspace.example.com/fr/visite',
            telephone: '+21690606616',
            priceRange: 'À partir de 5 DT',
            address: { '@type': 'PostalAddress', addressLocality: 'Sfax', postalCode: '3011', addressCountry: 'TN' },
        });
        expect(data.openingHoursSpecification).toEqual([
            { '@type': 'OpeningHoursSpecification', validFrom: '2026-12-22', validThrough: '2026-12-22', opens: '08:00', closes: '00:00' },
            // Closed all day is written 00:00–00:00.
            { '@type': 'OpeningHoursSpecification', validFrom: '2026-12-23', validThrough: '2026-12-23', opens: '00:00', closes: '00:00' },
            { '@type': 'OpeningHoursSpecification', validFrom: '2026-12-24', validThrough: '2026-12-24', opens: '08:00', closes: '17:00' },
            { '@type': 'OpeningHoursSpecification', validFrom: '2026-12-24', validThrough: '2026-12-24', opens: '19:00', closes: '03:00' },
        ]);
    });

    it('says nothing of the hours or prices nobody has set', () => {
        const data = businessData({ url: 'https://x.example/visite', description: '', image: '', hours: null, priceRange: null });
        expect(data).not.toHaveProperty('openingHoursSpecification');
        expect(data).not.toHaveProperty('priceRange');
    });

    it('cannot close the script it is written in', () => {
        expect(pageData({ name: '</script><script>alert(1)</script>' })).toBe(
            '{"name":"\\u003c/script>\\u003cscript>alert(1)\\u003c/script>"}',
        );
    });
});
