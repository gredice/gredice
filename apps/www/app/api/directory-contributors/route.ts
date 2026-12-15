import { publicCatalogTables, publicReadCached } from '@gredice/storage';
import type { NextRequest } from 'next/server';
import type { CommunityEditButtonProps } from '../../../components/community-edits/CommunityEditButton.types';
import { getEntityContributors } from '../../../lib/community/getEntityContributors';
import { getDirectoryEntitiesData } from '../../../lib/server/getDirectoryEntitiesData';

type DirectoryType = CommunityEditButtonProps['entityTypeName'];

const headers = {
    'Cache-Control': 'private, no-store',
    'X-Robots-Tag': 'noindex',
};

function isDirectoryType(value: string | null): value is DirectoryType {
    return (
        value === 'plant' ||
        value === 'plantSort' ||
        value === 'block' ||
        value === 'operation' ||
        value === 'plantDisease' ||
        value === 'plantPest'
    );
}

// Keep arbitrary IDs out of the contributor lookup. Cache only the small index
// of published targets, so a visit needn't transfer the full catalogue from Redis.
function publishedTargets(type: DirectoryType) {
    return publicReadCached(
        `www:directory-credit-targets:v1:${type}`,
        async () => {
            if (type !== 'plantSort') {
                const entities = await getDirectoryEntitiesData(type);
                return entities.map(({ id }) => ({ id, plantId: null }));
            }

            const [sorts, plants] = await Promise.all([
                getDirectoryEntitiesData('plantSort'),
                getDirectoryEntitiesData('plant'),
            ]);
            const plantIds = new Set(plants.map(({ id }) => id));
            return sorts.flatMap(({ id, information }) => {
                const plantId = information.plant?.id;
                return plantIds.has(plantId) ? [{ id, plantId }] : [];
            });
        },
        publicCatalogTables,
    );
}

export async function GET(request: NextRequest) {
    const { searchParams } = request.nextUrl;
    const type = searchParams.get('type');
    const id = searchParams.get('id');
    if (
        !isDirectoryType(type) ||
        !id ||
        !/^[1-9]\d*$/u.test(id) ||
        !Number.isSafeInteger(Number(id))
    ) {
        return new Response(null, { status: 400, headers });
    }

    const targets = await publishedTargets(type);
    const target = targets.find((entity) => entity.id === Number(id));
    if (!target) return new Response(null, { status: 404, headers });

    const [page, plant] = await Promise.all([
        getEntityContributors(target.id),
        target.plantId ? getEntityContributors(target.plantId) : null,
    ]);
    if (!plant) return Response.json(page, { headers });

    // A variety inherits only the plant's tips and health sections.
    return Response.json(
        {
            ...page,
            sections: {
                ...page.sections,
                'new-plant-tip': plant.sections['new-plant-tip'],
                'new-disease': plant.sections['new-disease'],
                'new-pest': plant.sections['new-pest'],
            },
        },
        { headers },
    );
}
