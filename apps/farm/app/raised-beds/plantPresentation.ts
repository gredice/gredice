import { plantFieldStatusLabel } from '@gredice/js/plants';
import type {
    EntityStandardized,
    RaisedBedPlantOccupancy,
} from '@gredice/storage';
import { getTaskImage } from '../schedule/scheduleEntry';

export function plantStatusLabel(status: string | null | undefined) {
    return status === 'pendingVerification'
        ? 'Čeka potvrdu'
        : plantFieldStatusLabel(status ?? undefined).shortLabel;
}

export function positionLabel(positions: number[]) {
    return `${positions.length === 1 ? 'Polje' : 'Polja'} ${positions.join(', ')}`;
}

export function getPlantPreview(
    plant: RaisedBedPlantOccupancy,
    sort: EntityStandardized | undefined,
    inGreenhouse: boolean,
    offset: number,
) {
    const parent = sort?.information?.plant;
    const name =
        sort?.information?.label?.trim() ||
        sort?.information?.name?.trim() ||
        `Sorta #${plant.plantSortId}`;
    const crop =
        parent?.information?.label?.trim() ||
        parent?.information?.name?.trim() ||
        name;
    // Do not link a replaced crop at the same field to a previous cycle's observation.
    const version =
        plant.planting?.lifecycleVersionEventId ??
        plant.legacyField?.plantCycles.find((cycle) => cycle.active)
            ?.plantPlaceEventId;
    return {
        key: `${plant.key}-${plant.plantSortId}-${version ?? ''}`,
        name,
        crop,
        coverUrl: getTaskImage(sort),
        positionNumbers: plant.positionNumbers.map(
            (position) => position + offset,
        ),
        status: plant.plantStatus,
        inGreenhouse,
    };
}
export type PlantPreview = ReturnType<typeof getPlantPreview>;

export function normalizeSearch(text: string) {
    return text
        .trim()
        .toLocaleLowerCase('hr')
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .replaceAll('đ', 'd')
        .replace(/^(?:#|gredica\s+)/, '');
}

export function matchesBed(
    id: string | null,
    name: string | null,
    query: string,
) {
    if (!query) return true;
    if (/^\d+$/.test(query)) return id === query;
    return normalizeSearch(`${id ?? ''} ${name ?? ''}`).includes(query);
}

export function matchesPlant(plant: PlantPreview, query: string) {
    return (
        !/^\d+$/.test(query) &&
        normalizeSearch(`${plant.crop} ${plant.name}`).includes(query)
    );
}

export function bedIndicator(plant: PlantPreview) {
    if (plant.inGreenhouse) return 'greenhouse';
    switch (plant.status) {
        case 'ready':
            return 'ready';
        case 'died':
        case 'notSprouted':
            return 'failed';
        case 'harvested':
            return 'harvested';
        default:
            return null;
    }
}

export const bedIndicators = {
    ready: {
        label: 'Za berbu',
        surface: 'bg-[#deecd9] dark:bg-green-900/50',
        badge: 'bg-green-700',
    },
    failed: {
        label: 'Neuspjela',
        surface: 'bg-red-100 dark:bg-red-900/50',
        badge: 'bg-red-700',
    },
    harvested: {
        label: 'Ubrana',
        surface: 'bg-[#e5e2dc] dark:bg-stone-700',
        badge: 'bg-stone-500',
    },
    greenhouse: {
        label: 'Staklenik',
        surface: 'bg-[#dcebf8] dark:bg-blue-900/50',
        badge: 'bg-blue-700',
    },
};

export type BedSearchParams = Record<string, string | string[] | undefined>;

export function bedFilters(params: BedSearchParams) {
    const filters: Record<string, string> = {};
    for (const key of ['view', 'q', 'status', 'order']) {
        const value = params[key];
        if (typeof value === 'string' && value)
            filters[key] = value.slice(0, 100);
    }
    return filters;
}
