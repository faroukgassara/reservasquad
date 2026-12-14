import Image from 'next/image';
import { twMerge } from 'tailwind-merge';
import type { StoryGroup } from '@/lib/story-api';
import EspaceAvatar from './EspaceAvatar';

/** The face of a bubble: the student, or the logo for the centre. */
export default function EspaceStoryAvatar({
    group,
    size = 'md',
    className,
}: Readonly<{ group: Pick<StoryGroup, 'kind' | 'name' | 'imageUrl'>; size?: 'sm' | 'md'; className?: string }>) {
    if (group.kind === 'centre') {
        return (
            <span
                aria-hidden
                className={twMerge(
                    'relative flex shrink-0 overflow-hidden rounded-full bg-[#fff]',
                    size === 'sm' ? 'size-9' : 'size-12',
                    className,
                )}
            >
                <Image src="/company-logo.png" alt="" fill sizes="64px" className="object-contain p-1" />
            </span>
        );
    }
    const [firstName, ...rest] = (group.name ?? '').split(' ');
    return (
        <EspaceAvatar
            firstName={firstName}
            lastName={rest.at(-1)}
            imageUrl={group.imageUrl}
            size={size}
            className={className}
        />
    );
}
