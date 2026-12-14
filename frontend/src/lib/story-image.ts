const MAX_WIDTH = 1080;
const MAX_HEIGHT = 1920;

/**
 * The photo as it will be posted: upright, at most 1080 x 1920, JPEG. Redrawing it also leaves out
 * the place and phone details the camera writes in the file (the server checks that again).
 */
export async function prepareStoryPhoto(file: File): Promise<Blob> {
    const url = URL.createObjectURL(file);
    try {
        // An <img> follows the camera's rotation and opens every type the phone can show.
        const image = new Image();
        image.src = url;
        await image.decode();
        const scale = Math.min(1, MAX_WIDTH / image.naturalWidth, MAX_HEIGHT / image.naturalHeight);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext('2d');
        if (!context) throw new Error('No canvas');
        // JPEG has no transparency: without this, a transparent picture turns black.
        context.fillStyle = '#fff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const photo = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
        if (photo?.type !== 'image/jpeg') throw new Error('Not converted');
        return photo;
    } finally {
        URL.revokeObjectURL(url);
    }
}
