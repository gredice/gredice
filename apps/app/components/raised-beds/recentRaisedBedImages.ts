import type { getRaisedBedDiaryEntriesFromOperations } from '@gredice/storage';

const RECENT_RAISED_BED_IMAGE_LIMIT = 12;
const recentRaisedBedImageDateFormatter = new Intl.DateTimeFormat('hr-HR', {
    dateStyle: 'short',
    timeZone: 'Europe/Zagreb',
});

export function recentRaisedBedImages(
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
