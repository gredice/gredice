import {
    getEntitiesFormatted,
    normalizeDirectorySearchText,
} from '@gredice/storage';
import { z } from 'zod';
import {
    mcpListId,
    mcpListScope,
    paginateMcpList,
} from '../../../../../../lib/mcp/listPagination';
import { type McpToolInput, mcpToolInputs } from '../../../toolInputs';
import { handleSearchEntities } from '../../searchEntities';

type EntityStandardized = {
    id: number;
    information?: {
        name?: string;
        label?: string;
        alternativeName?: string[];
        shortDescription?: string;
        description?: string;
        plant?: EntityStandardized;
    };
    attributes?: Record<string, unknown>;
    images?: {
        cover?: { url?: string };
    };
    prices?: {
        perPlant?: number;
        perOperation?: number;
    };
    [key: string]: unknown;
};

const DIRECTORY_ENTITY_TYPES = {
    plant: 'plant',
    sort: 'plant-sort',
    operation: 'operation',
    seed: 'seed',
} as const;

function entityName(entity: EntityStandardized): string {
    return (
        entity.information?.name ||
        entity.information?.label ||
        `Entity ${entity.id}`
    );
}

function entityMatchesPlantSearch(entity: EntityStandardized, term: string) {
    return [
        entity.information?.name,
        entity.information?.label,
        ...(entity.information?.alternativeName ?? []),
    ].some((value) => normalizeDirectorySearchText(value).includes(term));
}

function extractPlantName(entity: EntityStandardized): string {
    const info = entity.information;
    if (!info) return '';
    if (typeof info.plant === 'object' && info.plant) {
        return entityName(info.plant);
    }
    const nestedPlantName = (info as Record<string, unknown>).plant;
    if (typeof nestedPlantName === 'object' && nestedPlantName) {
        const nestedInfo = (
            nestedPlantName as { information?: { name?: string } }
        ).information;
        return nestedInfo?.name ?? '';
    }
    return '';
}

function extractSeedSortName(seed: EntityStandardized): string {
    const plantSort = (
        seed.information as
            | { plantSort?: { information?: { name?: string } } }
            | undefined
    )?.plantSort;
    return plantSort?.information?.name ?? '';
}

const directoryListPosition = z.object({ name: z.string(), id: mcpListId });

function directoryListKey(entity: EntityStandardized) {
    return { name: entityName(entity), id: entity.id };
}

function compareDirectoryListKeys(
    a: z.infer<typeof directoryListPosition>,
    b: z.infer<typeof directoryListPosition>,
) {
    return a.name.localeCompare(b.name, 'hr') || a.id - b.id;
}

function pageDirectoryEntities(
    entities: EntityStandardized[],
    input: { cursor?: string; limit: number },
    name: string,
    ...filter: (string | null)[]
) {
    return paginateMcpList(
        entities,
        input,
        mcpListScope(name, ...filter),
        directoryListPosition,
        directoryListKey,
        compareDirectoryListKeys,
    );
}

async function getDirectoryEntities(
    entityTypeName: string,
    signal?: AbortSignal,
): Promise<EntityStandardized[]> {
    try {
        signal?.throwIfAborted();
        const entities =
            await getEntitiesFormatted<EntityStandardized>(entityTypeName);
        signal?.throwIfAborted();
        return entities ?? [];
    } catch {
        return [];
    }
}

export class DirectoryToolNotFoundError extends Error {
    constructor(name: string) {
        super(`Method not found: ${name}`);
        this.name = 'DirectoryToolNotFoundError';
    }
}

export async function executeDirectoryTool(
    name: string,
    args: unknown,
    options?: { signal?: AbortSignal },
) {
    options?.signal?.throwIfAborted();

    switch (name) {
        case 'directories/get-plants':
            return handleGetPlants(
                mcpToolInputs[name].parse(args),
                options?.signal,
            );
        case 'directories/get-plant':
            return handleGetPlant(
                mcpToolInputs[name].parse(args),
                options?.signal,
            );
        case 'directories/get-plant-sorts':
            return handleGetPlantSorts(
                mcpToolInputs[name].parse(args),
                options?.signal,
            );
        case 'directories/search-entities':
            return handleSearchEntities(
                mcpToolInputs[name].parse(args),
                options?.signal,
            );
        case 'directories/get-operations':
            return handleGetOperations(
                mcpToolInputs[name].parse(args),
                options?.signal,
            );
        case 'directories/get-seeds':
            return handleGetSeeds(
                mcpToolInputs[name].parse(args),
                options?.signal,
            );
        default:
            throw new DirectoryToolNotFoundError(name);
    }
}

async function handleGetPlants(
    input: McpToolInput<'directories/get-plants'>,
    signal?: AbortSignal,
) {
    const allPlants = await getDirectoryEntities(
        DIRECTORY_ENTITY_TYPES.plant,
        signal,
    );
    signal?.throwIfAborted();
    const filtered = input.category
        ? allPlants.filter((plant) =>
              `${plant.attributes?.category ?? ''}`
                  .toLowerCase()
                  .includes((input.category ?? '').toLowerCase()),
          )
        : allPlants;

    const page = pageDirectoryEntities(
        filtered,
        input,
        'directories/get-plants',
        input.category?.toLowerCase() || null,
    );
    return {
        ...page,
        items: page.items.map((plant) => ({
            id: plant.id.toString(),
            name: entityName(plant),
            nameLatin: plant.information?.shortDescription || '',
            description: plant.information?.description || '',
            category: plant.attributes?.category ?? null,
        })),
        total: filtered.length,
    };
}

async function handleGetPlant(
    input: McpToolInput<'directories/get-plant'>,
    signal?: AbortSignal,
) {
    const allPlants = await getDirectoryEntities(
        DIRECTORY_ENTITY_TYPES.plant,
        signal,
    );
    signal?.throwIfAborted();
    const term = normalizeDirectorySearchText(input.plantName);
    const plant = allPlants
        .filter((item) => entityMatchesPlantSearch(item, term))
        .sort((a, b) =>
            compareDirectoryListKeys(directoryListKey(a), directoryListKey(b)),
        )[0];

    if (!plant) {
        return { error: `Biljka "${input.plantName}" nije pronađena` };
    }

    const result = {
        id: plant.id.toString(),
        name: entityName(plant),
        nameLatin: plant.information?.shortDescription || '',
        description: plant.information?.description || '',
        category: plant.attributes?.category ?? null,
    };

    if (!input.includeSorts) return result;

    const allSorts = await getDirectoryEntities(
        DIRECTORY_ENTITY_TYPES.sort,
        signal,
    );
    signal?.throwIfAborted();
    const sorts = allSorts
        .filter((sort) => {
            const sortPlantId = sort.attributes?.plantId;
            const sortPlantName = sort.information?.plant?.information?.name;
            return (
                sortPlantId === plant.id ||
                sortPlantName === plant.information?.name
            );
        })
        .sort((a, b) =>
            compareDirectoryListKeys(directoryListKey(a), directoryListKey(b)),
        )
        .map((sort) => ({
            id: sort.id.toString(),
            name: entityName(sort),
            description:
                sort.information?.description ||
                sort.information?.shortDescription ||
                '',
        }));

    return { ...result, sorts };
}

async function handleGetPlantSorts(
    input: McpToolInput<'directories/get-plant-sorts'>,
    signal?: AbortSignal,
) {
    const allSorts = await getDirectoryEntities(
        DIRECTORY_ENTITY_TYPES.sort,
        signal,
    );
    signal?.throwIfAborted();
    const filtered = input.plant_type
        ? allSorts.filter((sort) =>
              extractPlantName(sort)
                  .toLowerCase()
                  .includes((input.plant_type ?? '').toLowerCase()),
          )
        : allSorts;

    const page = pageDirectoryEntities(
        filtered,
        input,
        'directories/get-plant-sorts',
        input.plant_type?.toLowerCase() || null,
    );
    return {
        ...page,
        items: page.items.map((sort) => ({
            id: sort.id.toString(),
            name: entityName(sort),
            description: sort.information?.description || '',
        })),
        total: filtered.length,
    };
}

async function handleGetOperations(
    input: McpToolInput<'directories/get-operations'>,
    signal?: AbortSignal,
) {
    const allOperations = await getDirectoryEntities(
        DIRECTORY_ENTITY_TYPES.operation,
        signal,
    );
    signal?.throwIfAborted();
    const filtered = input.category
        ? allOperations.filter(
              (op) =>
                  `${op.attributes?.application ?? op.attributes?.frequency ?? ''}`.toLowerCase() ===
                  (input.category ?? '').toLowerCase(),
          )
        : allOperations;

    const page = pageDirectoryEntities(
        filtered,
        input,
        'directories/get-operations',
        input.category?.toLowerCase() || null,
    );
    return {
        ...page,
        items: page.items.map((operation) => ({
            id: operation.id.toString(),
            name: entityName(operation),
            category:
                operation.attributes?.application ??
                operation.attributes?.frequency ??
                null,
            description: operation.information?.description || '',
            steps: operation.attributes?.steps ?? [],
            tools: operation.attributes?.tools ?? [],
        })),
        total: filtered.length,
    };
}

async function handleGetSeeds(
    input: McpToolInput<'directories/get-seeds'>,
    signal?: AbortSignal,
) {
    const allSeeds = await getDirectoryEntities(
        DIRECTORY_ENTITY_TYPES.seed,
        signal,
    );
    signal?.throwIfAborted();
    let filtered = allSeeds;
    if (input.plant_type) {
        filtered = filtered.filter((seed) =>
            extractPlantName(seed)
                .toLowerCase()
                .includes((input.plant_type ?? '').toLowerCase()),
        );
    }
    if (input.variety) {
        filtered = filtered.filter((seed) =>
            extractSeedSortName(seed)
                .toLowerCase()
                .includes((input.variety ?? '').toLowerCase()),
        );
    }

    const page = pageDirectoryEntities(
        filtered,
        input,
        'directories/get-seeds',
        input.plant_type?.toLowerCase() || null,
        input.variety?.toLowerCase() || null,
    );
    return {
        ...page,
        items: page.items.map((seed) => ({
            id: seed.id.toString(),
            name: entityName(seed),
            plant_type: extractPlantName(seed) || null,
            variety: extractSeedSortName(seed) || null,
            description: seed.information?.description || '',
        })),
        total: filtered.length,
    };
}
