import Image from 'next/image';
import { twMerge } from 'tailwind-merge';
import Label from '@/components/Primitives/Label/Label';
import { EVariantLabel } from '@/Enum/Enum';
import { getMediaUrl } from '@/lib/media-url';

type EspaceAvatarTone = 'navy' | 'soft' | 'light';
export type EspaceAvatarSize = 'sm' | 'md' | 'lg';

interface IEspaceAvatar {
    firstName: string;
    lastName?: string;
    imageUrl?: string | null;
    tone?: EspaceAvatarTone;
    size?: EspaceAvatarSize;
    className?: string;
}

const TONE_CLASS: Record<EspaceAvatarTone, string> = {
    navy: 'bg-primary-500',
    soft: 'bg-primary-25',
    light: 'bg-white',
};

const TONE_TEXT: Record<EspaceAvatarTone, 'text-white' | 'text-primary-600' | 'text-primary-500'> = {
    navy: 'text-white',
    soft: 'text-primary-600',
    light: 'text-primary-500',
};

const SIZE_CLASS: Record<EspaceAvatarSize, string> = {
    sm: 'size-9',
    md: 'size-12',
    lg: 'size-20',
};

const SIZE_VARIANT: Record<EspaceAvatarSize, EVariantLabel> = {
    sm: EVariantLabel.caption,
    md: EVariantLabel.h6,
    lg: EVariantLabel.h4,
};

export default function EspaceAvatar({
    firstName,
    lastName = '',
    imageUrl,
    tone = 'soft',
    size = 'md',
    className,
}: Readonly<IEspaceAvatar>) {
    const initials = `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
    const src = getMediaUrl(imageUrl);

    return (
        <span
            aria-hidden
            className={twMerge(
                'relative flex shrink-0 items-center justify-center overflow-hidden rounded-full',
                SIZE_CLASS[size],
                // Grey until the photo is there, rather than an empty circle.
                src ? 'bg-gray-100' : TONE_CLASS[tone],
                className,
            )}
        >
            {src ? (
                <Image src={src} alt="" fill sizes="80px" className="object-cover" unoptimized />
            ) : (
                <Label variant={SIZE_VARIANT[size]} color={TONE_TEXT[tone]}>
                    {initials || '·'}
                </Label>
            )}
        </span>
    );
}
