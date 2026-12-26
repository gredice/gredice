import { randomUUID } from 'node:crypto';
import { slugify } from '@gredice/js/slug';

const imageContentTypeExtensions: Record<string, string> = {
    'image/avif': 'avif',
    'image/bmp': 'bmp',
    'image/gif': 'gif',
    'image/heic': 'heic',
    'image/heif': 'heif',
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/svg+xml': 'svg',
    'image/tiff': 'tiff',
    'image/webp': 'webp',
};

const safeImageExtensions = new Set([
    'avif',
    'bmp',
    'gif',
    'heic',
    'heif',
    'jpeg',
    'jpg',
    'png',
    'svg',
    'tif',
    'tiff',
    'webp',
]);

function sanitizeUploadedImageFileName(file: File) {
    const trimmedName = file.name.trim();
    const extensionSeparatorIndex = trimmedName.lastIndexOf('.');
    const hasExtension =
        extensionSeparatorIndex > 0 &&
        extensionSeparatorIndex < trimmedName.length - 1;
    const rawName = hasExtension
        ? trimmedName.slice(0, extensionSeparatorIndex)
        : trimmedName;
    const rawExtension = hasExtension
        ? trimmedName.slice(extensionSeparatorIndex + 1)
        : '';

    const readableName =
        slugify(rawName).slice(0, 80).replace(/-+$/u, '') || 'image';
    const fileExtension = rawExtension
        .toLowerCase()
        .replace(/[^a-z0-9]/gu, '')
        .slice(0, 12);
    const contentTypeExtension = imageContentTypeExtensions[file.type];
    const extension = safeImageExtensions.has(fileExtension)
        ? fileExtension
        : contentTypeExtension;

    return extension ? `${readableName}.${extension}` : readableName;
}

// Replacement images must get fresh URLs, including when filenames repeat.
// Vercel uses this source lifetime when caching the optimized variants.
export function entityImageUploadMetadata(file: File) {
    return {
        Key: `entity-attributes/${randomUUID()}-${sanitizeUploadedImageFileName(file)}`,
        IfNoneMatch: '*',
        ContentType: file.type,
        CacheControl: 'public, max-age=2678400, immutable',
    };
}
