import type { NewYearRecapContent } from './newYearRecapContent';

type ShareText = NewYearRecapContent['share'];

export type NewYearRecapShareMethod = 'image' | 'text';

function imageShareData(file: File, { text, title, url }: ShareText) {
    // The link goes into the text: with a separate one, some phones share
    // only the link and drop the picture.
    return { files: [file], text: `${text} ${url}`, title };
}

/** What this browser can share, or `null` when it can only save. */
export function getNewYearRecapShareMethod(
    file: File | null,
    share: ShareText,
): NewYearRecapShareMethod | null {
    if (typeof navigator === 'undefined' || !navigator.share) return null;
    if (file && navigator.canShare?.(imageShareData(file, share))) {
        return 'image';
    }
    return navigator.canShare && !navigator.canShare(share) ? null : 'text';
}

/**
 * Opens the share sheet. Call it straight from the press: browsers allow it
 * only then, so the picture has to be ready before.
 */
export async function shareNewYearRecap(
    file: File | null,
    share: ShareText,
): Promise<NewYearRecapShareMethod | 'cancelled' | 'unavailable'> {
    const method = getNewYearRecapShareMethod(file, share);
    if (!method) return 'unavailable';
    try {
        await navigator.share(
            method === 'image' && file ? imageShareData(file, share) : share,
        );
        return method;
    } catch (error) {
        // Closing the sheet is a choice, and so is a second press while it
        // is open.
        return error instanceof DOMException &&
            (error.name === 'AbortError' || error.name === 'InvalidStateError')
            ? 'cancelled'
            : 'unavailable';
    }
}

export function saveNewYearRecapImage(url: string, filename: string) {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
}
