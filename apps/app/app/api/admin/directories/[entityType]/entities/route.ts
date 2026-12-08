import {
    InvalidCursorError,
    readPaginationQuery,
} from '@gredice/js/pagination';
import {
    directoryEntityListPageSize,
    listDirectoryEntitiesPage,
    maxDirectoryEntityListPageSize,
    normalizeDirectoryEntitySortDirection,
    normalizeDirectoryEntitySortKey,
    parseDirectoryEntityOperationIds,
} from '../../../../../../app/admin/directories/[entityType]/directoryEntityListData';
import { withAuth } from '../../../../../../lib/auth/auth';

export const dynamic = 'force-dynamic';

export async function GET(
    request: Request,
    {
        params,
    }: {
        params: Promise<{ entityType: string }>;
    },
) {
    return await withAuth(['admin'], async () => {
        const { entityType } = await params;
        const searchParams = new URL(request.url).searchParams;
        const pagination = readPaginationQuery(
            searchParams,
            directoryEntityListPageSize,
            maxDirectoryEntityListPageSize,
        );
        if (!pagination) {
            return Response.json(
                { error: 'Invalid page limit or cursor.' },
                { status: 400 },
            );
        }

        try {
            const page = await listDirectoryEntitiesPage({
                entityTypeName: entityType,
                completion: searchParams.get('completion') ?? '',
                state: searchParams.get('state') ?? '',
                operationIds: parseDirectoryEntityOperationIds(
                    searchParams.get('operations') ?? undefined,
                ),
                search: searchParams.get('search') ?? '',
                sort: {
                    key: normalizeDirectoryEntitySortKey(
                        searchParams.get('sort'),
                    ),
                    direction: normalizeDirectoryEntitySortDirection(
                        searchParams.get('direction'),
                    ),
                },
                ...pagination,
            });

            return Response.json(page, {
                headers: {
                    'Cache-Control': 'no-store',
                },
            });
        } catch (error) {
            if (error instanceof InvalidCursorError) {
                return Response.json({ error: error.message }, { status: 400 });
            }
            throw error;
        }
    });
}
