export const gardenPreviewBlobPrefix = 'garden-previews/';

export type GardenPreviewBlobCandidate = {
    pathname: string;
    uploadedAt: Date;
    url: string;
};

export function getNextGardenPreviewBlobScanCursor({
    cursor,
    hasMore,
}: {
    cursor?: string;
    hasMore: boolean;
}) {
    return hasMore && cursor ? cursor : null;
}

export function selectOrphanedGardenPreviewBlobUrls({
    blobs,
    orphanCutoff,
    queuedPathnames,
    referencedPathnames,
}: {
    blobs: GardenPreviewBlobCandidate[];
    orphanCutoff: number;
    queuedPathnames: ReadonlySet<string>;
    referencedPathnames: ReadonlySet<string>;
}) {
    return blobs
        .filter(
            (blob) =>
                blob.pathname.startsWith(gardenPreviewBlobPrefix) &&
                blob.uploadedAt.getTime() <= orphanCutoff &&
                !queuedPathnames.has(blob.pathname) &&
                !referencedPathnames.has(blob.pathname),
        )
        .map((blob) => blob.url);
}
