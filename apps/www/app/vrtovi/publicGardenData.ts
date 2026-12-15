import { clientPublic } from '@gredice/client';
import { collectCursorPages } from '@gredice/js/paginationClient';
import { getGardenActivePlantCounts } from '@gredice/storage';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { comparePublicGardensByPopularity } from './publicGardenFormatting';

async function readPublicGardenSummaries(gardenId?: number) {
    const gardens = await collectCursorPages(async (cursor) => {
        const response = await clientPublic().api.gardens.public.$get(
            { query: { limit: '100', cursor, gardenId: gardenId?.toString() } },
            { init: { cache: 'no-store' } },
        );
        if (!response.ok) throw new Error('Vrtovi trenutačno nisu dostupni.');
        const page = await response.json();
        if (gardenId === undefined) return page;
        // An older API may ignore the filter. Follow its cursors only until
        // the exact ID is found, and never substitute a different garden.
        const items = page.items.filter((garden) => garden.id === gardenId);
        return { items, nextCursor: items.length ? null : page.nextCursor };
    });

    const missingIds = gardens
        .filter((garden) => !Number.isFinite(garden.activePlantCount))
        .map((garden) => garden.id);
    // Older API deployments omitted the count. Fill it in with one query.
    const fallbackCounts = missingIds.length
        ? await getGardenActivePlantCounts(missingIds)
        : undefined;
    return gardens.map((garden) => ({
        ...garden,
        activePlantCount: Number.isFinite(garden.activePlantCount)
            ? garden.activePlantCount
            : (fallbackCounts?.get(garden.id) ?? 0),
        likeCount: Number.isFinite(garden.likeCount) ? garden.likeCount : 0,
    }));
}

export async function getPublicGardensForWww() {
    const items = await readPublicGardenSummaries();
    items.sort(comparePublicGardensByPopularity);
    return { items };
}

// Metadata and the page share only the current request's public summary.
export const getPublicGardenForWww = cache(async (value: string) => {
    const id = Number(value);
    if (!/^[1-9]\d{0,9}$/.test(value) || id > 2_147_483_647) notFound();
    const [garden] = await readPublicGardenSummaries(id);
    if (!garden) notFound();
    return garden;
});
