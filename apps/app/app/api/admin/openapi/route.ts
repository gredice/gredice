import {
    cursorDescription,
    maximumCursorLength,
    paginationSchema,
} from '@gredice/js/pagination';
import { withAuth } from '../../../../lib/auth/auth';
import {
    automationQueuePageSize,
    maxAutomationQueuePageSize,
} from '../../../admin/automations/automationRunsData';
import {
    directoryEntityListPageSize,
    maxDirectoryEntityListPageSize,
} from '../../../admin/directories/[entityType]/directoryEntityListData';
import {
    maxOperationsListPageSize,
    operationsListPageSize,
} from '../../../admin/operations/operationsListData';

const string = { type: 'string' };
const integer = { type: 'integer' };
const objectArray = { type: 'array', items: { type: 'object' } };

function queryParameter(name: string, schema: object = string) {
    return { name, in: 'query', schema };
}

function pageOperation({
    summary,
    operationId,
    defaultLimit,
    maxLimit,
    properties,
    metadata,
    parameters,
}: {
    summary: string;
    operationId: string;
    defaultLimit: number;
    maxLimit: number;
    properties: Record<string, object>;
    metadata?: Record<string, object>;
    parameters: object[];
}) {
    return {
        get: {
            summary,
            operationId,
            parameters: [
                ...parameters,
                queryParameter('limit', {
                    type: 'integer',
                    minimum: 1,
                    maximum: maxLimit,
                    default: defaultLimit,
                }),
                {
                    ...queryParameter('cursor', {
                        type: 'string',
                        maxLength: maximumCursorLength,
                    }),
                    description: cursorDescription,
                },
            ],
            responses: {
                200: {
                    description: 'One page of results.',
                    content: {
                        'application/json': {
                            schema: paginationSchema(
                                { type: 'object', properties },
                                { pageSize: integer, ...metadata },
                            ),
                        },
                    },
                },
                400: { description: 'Invalid page limit or cursor.' },
                401: { description: 'Authentication required.' },
                403: { description: 'Administrator role required.' },
            },
        },
    };
}

const document = {
    openapi: '3.1.0',
    info: { title: 'Gredice admin lists', version: '1.0.0' },
    paths: {
        '/api/admin/operations': pageOperation({
            summary: 'List operations and sowing tasks',
            operationId: 'listAdminOperations',
            defaultLimit: operationsListPageSize,
            maxLimit: maxOperationsListPageSize,
            properties: { rowId: string, kind: string, label: string },
            metadata: { totalCount: integer },
            parameters: ['from', 'sort', 'direction', 'operations', 'type'].map(
                (name) => queryParameter(name),
            ),
        }),
        '/api/admin/automations/runs': pageOperation({
            summary: 'List automation runs',
            operationId: 'listAdminAutomationRuns',
            defaultLimit: automationQueuePageSize,
            maxLimit: maxAutomationQueuePageSize,
            properties: { id: integer, status: string, createdAt: string },
            parameters: ['failedOnly', 'runStatus'].map((name) =>
                queryParameter(name),
            ),
        }),
        '/api/admin/directories/{entityType}/entities': pageOperation({
            summary: 'List directory entities and their completion state',
            operationId: 'listAdminDirectoryEntities',
            defaultLimit: directoryEntityListPageSize,
            maxLimit: maxDirectoryEntityListPageSize,
            properties: { id: integer },
            metadata: { totalCount: integer, inventoryItems: objectArray },
            parameters: [
                {
                    name: 'entityType',
                    in: 'path',
                    required: true,
                    schema: string,
                },
                ...[
                    'completion',
                    'state',
                    'operations',
                    'search',
                    'sort',
                    'direction',
                ].map((name) => queryParameter(name)),
            ],
        }),
    },
};

export async function GET() {
    return withAuth(['admin'], async () =>
        Response.json(document, {
            headers: { 'Cache-Control': 'private, no-store' },
        }),
    );
}
