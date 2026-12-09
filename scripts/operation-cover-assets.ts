import { readdirSync } from 'node:fs';
import { getImageAssetVersion } from './block-image-version.ts';

const coverDirectory = new URL(
    '../apps/www/public/assets/operation-icons/',
    import.meta.url,
);
const illustratedDirectory = new URL('illustrated/', coverDirectory);

function readCoverFiles(directory: URL) {
    return readdirSync(directory, { withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith('.webp'))
        .map((entry) => entry.name);
}

export function getOperationCoverAssets() {
    const files = [
        ...readCoverFiles(coverDirectory),
        ...readCoverFiles(illustratedDirectory).map(
            (file) => `illustrated/${file}`,
        ),
    ].sort();
    const version = getImageAssetVersion([coverDirectory, illustratedDirectory]);
    const search = `?v=${version}`;
    return {
        env: {
            NEXT_PUBLIC_OPERATION_COVER_FILES: files.join(','),
            NEXT_PUBLIC_OPERATION_COVER_VERSION: version,
        },
        localPatterns: [
            { pathname: '/assets/operation-icons/*.webp', search },
            { pathname: '/assets/operation-icons/illustrated/*.webp', search },
        ],
    };
}
