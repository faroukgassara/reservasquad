import { afterEach, describe, expect, it, vi } from 'vitest';
import { getMediaUrl, isOwnMedia } from './media-url';

afterEach(() => vi.unstubAllEnvs());

describe('a stored picture', () => {
    it('is served by the media server, or by this site when none is set', () => {
        vi.stubEnv('NEXT_PUBLIC_MEDIA_URL', 'https://media.example.com/');
        expect(getMediaUrl('/pos-products/a.jpg')).toBe('https://media.example.com/pos-products/a.jpg');
        vi.stubEnv('NEXT_PUBLIC_MEDIA_URL', '');
        expect(getMediaUrl('pos-products/a.jpg')).toBe('/pos-products/a.jpg');
        expect(getMediaUrl(null)).toBe('');
    });

    it('is fetched by the web server only when it is one of ours', () => {
        vi.stubEnv('NEXT_PUBLIC_MEDIA_URL', 'https://media.example.com/backend');
        expect(isOwnMedia('/pos-products/a.jpg')).toBe(true);
        expect(isOwnMedia('https://media.example.com/backend/pos-products/a.jpg')).toBe(true);
        for (const other of [
            'https://media.example.com/elsewhere/a.jpg',
            'https://media.example.com.evil.test/backend/a.jpg',
            'http://192.168.1.1/a.jpg',
            '//evil.test/a.jpg',
            'data:image/png;base64,AAAA',
            'blob:https://media.example.com/1',
            '',
        ]) {
            expect(isOwnMedia(other)).toBe(false);
        }
    });

    it('trusts no other server when none is set', () => {
        vi.stubEnv('NEXT_PUBLIC_MEDIA_URL', '');
        expect(isOwnMedia('/a.jpg')).toBe(true);
        expect(isOwnMedia('https://elsewhere.test/a.jpg')).toBe(false);
    });
});
