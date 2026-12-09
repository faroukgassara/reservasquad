import EspaceAvatar from '@/components/Organisms/Espace/EspaceAvatar';
import Div from '@/components/Primitives/Div/Div';

/** A client's photo in a table, or their initials when they have none. */
export default function PosPhotoCell({
    firstName,
    lastName,
    imageUrl,
}: Readonly<{ firstName: string; lastName?: string; imageUrl?: string | null }>) {
    return (
        <Div className="flex py-1 md:px-4 md:py-2">
            <EspaceAvatar firstName={firstName} lastName={lastName} imageUrl={imageUrl} />
        </Div>
    );
}
