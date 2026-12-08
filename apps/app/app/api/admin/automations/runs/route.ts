import {
    InvalidCursorError,
    readPaginationQuery,
} from '@gredice/js/pagination';
import { withAuth } from '../../../../../lib/auth/auth';
import {
    normalizeAutomationRunStatusFilter,
    statusesForAutomationRunFilter,
} from '../../../../admin/automations/automationRunFilters';
import {
    automationQueuePageSize,
    listAutomationRunsPage,
    maxAutomationQueuePageSize,
} from '../../../../admin/automations/automationRunsData';

export const dynamic = 'force-dynamic';

function parseAutomationRunStatus(value: string | null) {
    if (!value) {
        return undefined;
    }

    return statusesForAutomationRunFilter(
        normalizeAutomationRunStatusFilter(value),
    );
}

export async function GET(request: Request) {
    return await withAuth(['admin'], async () => {
        const searchParams = new URL(request.url).searchParams;
        const pagination = readPaginationQuery(
            searchParams,
            automationQueuePageSize,
            maxAutomationQueuePageSize,
        );
        const headers = { 'Cache-Control': 'no-store' };
        if (!pagination)
            return Response.json(
                { error: 'Invalid pagination query.' },
                { status: 400, headers },
            );
        try {
            const page = await listAutomationRunsPage({
                ...pagination,
                failedOnly: searchParams.get('failedOnly') === '1',
                status: parseAutomationRunStatus(searchParams.get('runStatus')),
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
