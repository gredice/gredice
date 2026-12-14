import type { EmbedEdit, EmbedImage } from '@retusha/embed';
import { fitPhotoEdit } from './fitPhotoEdit';

export type PhotoEdit = {
    file: File;
    adjustments?: EmbedEdit['adjustments'];
    // Keep a cutout's unadjusted PNG separately from the camera original.
    cutout?: File;
};

export type PendingPhoto = PhotoEdit & { id: string; original?: File };

export type PhotoEditOptions = Map<
    string,
    (PhotoEdit & { versionId: string })[]
>;

export function editorImage(photo: PendingPhoto): EmbedImage {
    return {
        id: photo.id,
        file: photo.cutout ?? photo.original ?? photo.file,
        adjustments: photo.adjustments,
    };
}

// One operation photo occupies exactly one slot, even when Retusha returns
// transparent copies. Resolve source links independently of filmstrip order.
export async function photoEditOptions(
    photos: PendingPhoto[],
    results: EmbedEdit[],
    maxFileBytes?: number,
) {
    const byId = new Map(results.map((result) => [result.id, result]));
    const copies = new Map<string, EmbedEdit[]>();
    for (const result of results) {
        if (!result.sourceId) continue;
        let source = byId.get(result.sourceId);
        const seen = new Set([result.id]);
        while (source?.sourceId) {
            if (seen.has(source.id)) throw new Error('Invalid photo source');
            seen.add(source.id);
            source = byId.get(source.sourceId);
        }
        if (!source) continue;
        const versions = copies.get(source.id) ?? [];
        versions.push(result);
        copies.set(source.id, versions);
    }

    const options: PhotoEditOptions = new Map();
    for (const photo of photos) {
        const result = byId.get(photo.id);
        if (!result) throw new Error('Missing photo result');
        const original = photo.original ?? photo.file;
        const variants = copies.get(photo.id) ?? [];
        const unchanged = photo.adjustments
            ? JSON.stringify(photo.adjustments) ===
              JSON.stringify(result.adjustments)
            : result.file === original;
        // Don't reset upload retries or replace an already approved file.
        if (unchanged && !variants.length && !photo.cutout) continue;

        const versions = [];
        if (photo.cutout)
            versions.push({ versionId: 'original', file: original });
        for (const version of [result, ...variants]) {
            const cutout =
                version.original === original ? undefined : version.original;
            const edit = {
                file: version.file,
                adjustments: version.adjustments,
                cutout,
            };
            versions.push({
                versionId: version.id,
                ...(unchanged && version === result
                    ? {
                          file: photo.file,
                          adjustments: photo.adjustments,
                          cutout: photo.cutout,
                      }
                    : await fitPhotoEdit(edit, original, maxFileBytes)),
            });
        }
        options.set(photo.id, versions);
    }
    return options;
}
