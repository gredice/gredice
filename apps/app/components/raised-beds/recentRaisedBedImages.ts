import type { getRaisedBedDiaryEntries } from '@gredice/storage';

const RECENT_RAISED_BED_IMAGE_LIMIT = 12;
const recentRaisedBedImageDateFormatter = new Intl.DateTimeFormat('hr-HR', {
    dateStyle: 'short',
});

export function recentRaisedBedImages(
    entries: Awaited<ReturnType<typeof getRaisedBedDiaryEntries>>,
    raisedBedId: number,
) {
    const seen = new Set<string>();

    return entries
        .flatMap((entry) =>
            (entry.imageUrls ?? []).flatMap((url, index) => {
                const trimmedUrl = url.trim();

                if (!trimmedUrl || seen.has(trimmedUrl)) {
                    return [];
                }

                seen.add(trimmedUrl);

                return {
                    src: trimmedUrl,
                    alt: `${entry.name || 'Slika gredice'} ${raisedBedId}-${
                        index + 1
                    }`,
                    dateLabel:
                        entry.timestamp instanceof Date
                            ? recentRaisedBedImageDateFormatter.format(
                                  entry.timestamp,
                              )
                            : undefined,
                };
            }),
        )
        .slice(0, RECENT_RAISED_BED_IMAGE_LIMIT);
}
