'use client';

import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import { ESize } from '@/Enum/Enum';
import { fetchStoryPhoto, type StoryPhotoScope } from '@/lib/story-api';

interface IBlobImage {
    blob: Blob;
    alt: string;
    className?: string;
    onLoad?: () => void;
}

/** A picture held in memory; its temporary address is freed with the element. */
export function BlobImage({ blob, alt, className, onLoad }: Readonly<IBlobImage>) {
    const show = useCallback(
        (node: HTMLImageElement | null) => {
            if (!node) return undefined;
            const url = URL.createObjectURL(blob);
            node.src = url;
            return () => URL.revokeObjectURL(url);
        },
        [blob],
    );
    // eslint-disable-next-line @next/next/no-img-element -- in memory, nothing to optimise
    return <img ref={show} alt={alt} draggable={false} onLoad={onLoad} className={className} />;
}

export const storyPhotoQuery = (scope: StoryPhotoScope, id: string) => ({
    queryKey: ['story-photo', scope, id],
    queryFn: () => fetchStoryPhoto(scope, id),
    staleTime: Infinity,
    gcTime: 5 * 60 * 1000,
    retry: 1,
});

interface IStoryPhoto {
    scope: StoryPhotoScope;
    id: string;
    alt: string;
    errorText: string;
    className?: string;
    onReady?: () => void;
}

/** Photos of stories are private: fetched with the session, never by a plain address. */
export default function StoryPhoto({ scope, id, alt, errorText, className, onReady }: Readonly<IStoryPhoto>) {
    const tCommon = useTranslations('common');
    const { data, isError } = useQuery(storyPhotoQuery(scope, id));
    if (data) return <BlobImage blob={data} alt={alt} className={className} onLoad={onReady} />;
    return (
        <span role="status" className={twMerge(className, 'flex items-center justify-center p-4 text-center text-sm text-[#fff]/80')}>
            {isError ? (
                errorText
            ) : (
                <>
                    <Spinner size={ESize.lg} color="text-white" />
                    <span className="sr-only">{tCommon('loading')}</span>
                </>
            )}
        </span>
    );
}
