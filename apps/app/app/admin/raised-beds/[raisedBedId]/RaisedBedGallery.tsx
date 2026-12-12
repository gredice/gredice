import { getRaisedBedDiaryEntriesFromOperations } from '@gredice/storage';
import { ImageGallery } from '@gredice/ui/ImageGallery';
import {
    getBedOperationDefinitions,
    getGardenBedOperations,
    type RaisedBedDetail,
} from '../../../../components/raised-beds/raisedBedDetailData';

const RECENT_RAISED_BED_IMAGE_LIMIT = 12;
const recentRaisedBedImageDateFormatter = new Intl.DateTimeFormat('hr-HR', {
    dateStyle: 'short',
});

function recentRaisedBedImages(
    entries: Awaited<ReturnType<typeof getRaisedBedDiaryEntriesFromOperations>>,
    raisedBedId: number,
) {
    const seen = new Set<string>();

    const images = [];
    for (const entry of entries) {
        for (const [index, url] of (entry.imageUrls ?? []).entries()) {
            const src = url.trim();
            if (!src || seen.has(src)) continue;
            seen.add(src);
            images.push({
                src,
                alt: `${entry.name || 'Slika gredice'} ${raisedBedId}-${index + 1}`,
                dateLabel:
                    entry.timestamp instanceof Date
                        ? recentRaisedBedImageDateFormatter.format(
                              entry.timestamp,
                          )
                        : undefined,
            });
            if (images.length === RECENT_RAISED_BED_IMAGE_LIMIT) return images;
        }
    }
    return images;
}

export async function RaisedBedGallery({
    raisedBed,
}: {
    raisedBed: RaisedBedDetail;
}) {
    const { id, accountId, gardenId } = raisedBed;
    const entries = await getRaisedBedDiaryEntriesFromOperations({
        raisedBedId: id,
        operations:
            accountId && gardenId
                ? getGardenBedOperations(accountId, gardenId, id)
                : Promise.resolve([]),
        definitions: getBedOperationDefinitions(),
    });
    const images = recentRaisedBedImages(entries, id);
    return images.length ? (
        <ImageGallery
            images={images}
            previewWidth={240}
            previewHeight={160}
            previewVariant="carousel"
        />
    ) : null;
}
