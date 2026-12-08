import {
    normalizeDirectorySearchText,
    searchDirectoryEntities,
} from '@gredice/storage';
import { directorySearchPositionSchema } from '../../../../lib/http/directoryPagination';
import { cursorCodec, cursorPage } from '../../../../lib/http/pagination';
import { mcpListScope } from '../../../../lib/mcp/listPagination';

export type SearchEntitiesInput = {
    query: string;
    entityTypes?: string[];
    limit: number;
    cursor?: string;
};

function normalizeEntityTypeName(entityTypeName: string) {
    switch (entityTypeName) {
        case 'sort':
        case 'plant-sort':
        case 'plant_sort':
            return 'plantSort';
        default:
            return entityTypeName;
    }
}

export async function handleSearchEntities(
    input: SearchEntitiesInput,
    signal?: AbortSignal,
) {
    signal?.throwIfAborted();
    const entityTypeNames = [
        ...new Set(
            (input.entityTypes ?? [])
                .map((type) => normalizeEntityTypeName(type.trim()))
                .filter(Boolean),
        ),
    ].sort();
    const codec = cursorCodec(
        mcpListScope(
            'directories/search-entities',
            normalizeDirectorySearchText(input.query),
            ...entityTypeNames,
        ),
        directorySearchPositionSchema,
    );
    const rows = await searchDirectoryEntities({
        query: input.query,
        entityTypeNames,
        limit: input.limit + 1,
        after:
            input.cursor === undefined ? undefined : codec.decode(input.cursor),
    });
    signal?.throwIfAborted();

    const page = cursorPage(rows, input.limit, (row) =>
        codec.encode(row.position),
    );
    const items = page.items.map((row) => ({
        id: row.entityId.toString(),
        type: row.entityTypeName,
        publicCategory: row.publicCategory,
        publicCategoryLabel: row.publicCategoryLabel,
        name: row.title,
        description: row.summary ?? '',
        url: row.publicUrl,
        imageUrl: row.imageUrl,
        imageAlt: row.imageAlt,
        visualKey: row.visualKey,
        relevance: row.score,
    }));

    return {
        ...page,
        items,
        query: input.query,
        entityTypes: input.entityTypes ?? null,
    };
}
