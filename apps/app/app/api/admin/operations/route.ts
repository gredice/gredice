import {
    InvalidCursorError,
    readPaginationQuery,
} from '@gredice/js/pagination';
import { withAuth } from '../../../../lib/auth/auth';
import { getTimeFilterRange } from '../../../../lib/utils/timeFilters';
import {
    listOperationsPage,
    maxOperationsListPageSize,
    normalizeOperationsListSortDirection,
    normalizeOperationsListSortKey,
    operationsListPageSize,
} from '../../../admin/operations/operationsListData';
import {
    normalizeOperationsListRecordType,
    operationConditions,
    parseOperationsListOperationEntityIds,
} from '../../../admin/operations/operationsListQuery';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    return await withAuth(['admin'], async () => {
        const searchParams = new URL(request.url).searchParams;
        const pagination = readPaginationQuery(
            searchParams,
            operationsListPageSize,
            maxOperationsListPageSize,
        );
        const headers = { 'Cache-Control': 'no-store' };
        if (!pagination)
            return Response.json(
                { error: 'Invalid pagination query.' },
                { status: 400, headers },
            );
        try {
            const page = await listOperationsPage({
                ...getTimeFilterRange(
                    searchParams.get('from') || 'last-14-days',
                ),
                sort: {
                    key: normalizeOperationsListSortKey(
                        searchParams.get('sort'),
                    ),
                    direction: normalizeOperationsListSortDirection(
                        searchParams.get('direction'),
                    ),
                },
                operationEntityIds: parseOperationsListOperationEntityIds(
                    searchParams.get('operations')?.replace(/^!/, ''),
                ),
                recordType: normalizeOperationsListRecordType(
                    searchParams.get('type'),
                ),
                conditions: operationConditions(
                    Object.fromEntries(searchParams),
                ),
                ...pagination,
            });
            return Response.json(page, { headers });
        } catch (error) {
            if (!(error instanceof InvalidCursorError)) throw error;
            return Response.json(
                { error: error.message, code: 'INVALID_CURSOR' },
                { status: 400, headers },
            );
        }
    });
}
