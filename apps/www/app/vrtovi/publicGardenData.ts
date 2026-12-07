import { clientPublic } from '@gredice/client';
import { getGardenActivePlantCounts } from '@gredice/storage';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { getBlocksData } from '../../lib/blocks/getBlocksData';
import { comparePublicGardensByPopularity } from './publicGardenFormatting';

export async function getPublicGardensForWww() {
    const response = await clientPublic().api.gardens.public.$get();
    if (!response.ok) {
        notFound();
    }

    const publicGardens = await response.json();
    const missingIds = publicGardens.items
        .filter((garden) => !Number.isFinite(garden.activePlantCount))
        .map((garden) => garden.id);
    // Older API deployments omitted the count. Fill it in with one query.
    const fallbackCounts = await getGardenActivePlantCounts(missingIds);
    const items = publicGardens.items.map((garden) => ({
        ...garden,
        activePlantCount: Number.isFinite(garden.activePlantCount)
            ? garden.activePlantCount
            : (fallbackCounts.get(garden.id) ?? 0),
        likeCount: Number.isFinite(garden.likeCount) ? garden.likeCount : 0,
    }));
    items.sort(comparePublicGardensByPopularity);

    return {
        ...publicGardens,
        items,
    };
}

export async function getPublicGardenBlockDataForWww() {
    return getBlocksData();
}

// Metadata and the page share a request, so one live read serves both.
export const getPublicGardenForWww = cache(async (gardenId: number) => {
    const response = await clientPublic().api.gardens[':gardenId'].public.$get({
        param: { gardenId: gardenId.toString() },
    });
    if (!response.ok) {
        notFound();
    }

    const garden = await response.json();
    return {
        ...garden,
        likeCount: Number.isFinite(garden.likeCount) ? garden.likeCount : 0,
    };
});
