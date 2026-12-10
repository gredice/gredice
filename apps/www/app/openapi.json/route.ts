import { maximumCursorLength } from '@gredice/js/pagination';
import {
    openApiPath,
    publicApiInfo,
    publicSearchPath,
    searchRateLimitPolicy,
} from '../../lib/public-api/publicApi.ts';
import { PUBLIC_SITE_ORIGIN } from '../../lib/seo/publicMetadata.ts';
import {
    PUBLIC_API_DOCS_PATH,
    PUBLIC_API_VERSION_POLICY_PATH,
} from '../../src/publicPagePaths.ts';

const nullableText = { type: ['string', 'null'] };
const searchResultProperties = {
    entityId: { type: 'integer' },
    entityType: { type: 'string' },
    category: { type: 'string' },
    categoryLabel: { type: 'string' },
    title: { type: 'string' },
    summary: nullableText,
    imageUrl: { ...nullableText, format: 'uri' },
    imageAlt: nullableText,
    visualKey: nullableText,
    href: { type: 'string', format: 'uri', description: 'Public Gredice page' },
    rank: { type: 'number' },
    publishedAt: { ...nullableText, format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' },
};

const directorySearchSchema = {
    type: 'object',
    required: ['query', 'items', 'nextCursor'],
    properties: {
        query: { type: 'string' },
        nextCursor: {
            type: ['string', 'null'],
            description:
                'Pass this token as cursor on the next request. Null means the collection is exhausted.',
        },
        items: {
            type: 'array',
            items: {
                $ref: '#/components/schemas/DirectorySearchResult',
            },
        },
    },
};

const problemContent = {
    'application/problem+json': {
        schema: { $ref: '#/components/schemas/Problem' },
    },
};

const searchQuotaHeaders = {
    'RateLimit-Policy': {
        description: 'Directory search quota per client IP address.',
        schema: { type: 'string' },
        example: searchRateLimitPolicy,
    },
    RateLimit: {
        description:
            'Available requests (a) and seconds left in the current window (w).',
        schema: { type: 'string' },
        example: 'directory-search;a=119;w=42',
    },
};

const spec = {
    openapi: '3.1.1',
    info: {
        ...publicApiInfo,
        description: `${publicApiInfo.description}\n\n[Versioning, support and deprecation policy](${PUBLIC_SITE_ORIGIN}${PUBLIC_API_VERSION_POLICY_PATH}).`,
    },
    servers: [{ url: PUBLIC_SITE_ORIGIN }],
    security: [],
    externalDocs: {
        description: 'Gredice API quickstart, rate limits and version policy',
        url: `${PUBLIC_SITE_ORIGIN}${PUBLIC_API_DOCS_PATH}`,
    },
    paths: {
        '/api': {
            get: {
                operationId: 'discoverPublicApi',
                summary: 'Discover the Gredice Public API',
                description:
                    'Get the current public API version and URLs for its OpenAPI document and directory search. Call with no arguments and resolve the returned URLs against the API server origin.',
                responses: {
                    200: {
                        description: 'API discovery information',
                        content: {
                            'application/json': {
                                schema: {
                                    type: 'object',
                                    required: [
                                        'name',
                                        'version',
                                        'authentication',
                                        'openApiUrl',
                                        'searchUrl',
                                    ],
                                    properties: {
                                        name: { type: 'string' },
                                        version: { type: 'string' },
                                        authentication: {
                                            type: 'string',
                                            const: 'none',
                                            description:
                                                'The public API requires no credentials.',
                                        },
                                        openApiUrl: {
                                            type: 'string',
                                            format: 'uri-reference',
                                            example: openApiPath,
                                        },
                                        searchUrl: {
                                            type: 'string',
                                            format: 'uri-reference',
                                            example: publicSearchPath,
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
            },
        },
        [publicSearchPath]: {
            get: {
                operationId: 'searchPublishedDirectory',
                summary: 'Search the published gardening directory',
                description:
                    'Find published plants, varieties, seeds, gardening operations and other directory entries. Pass a Croatian search term such as rajčica in q for best results. Follow the returned href links for details. Pass nextCursor as cursor for the next page.',
                parameters: [
                    {
                        name: 'q',
                        in: 'query',
                        required: true,
                        description: 'Search term, trimmed before matching.',
                        schema: {
                            type: 'string',
                            minLength: 2,
                            maxLength: 200,
                        },
                        example: 'rajčica',
                    },
                    {
                        name: 'category',
                        in: 'query',
                        description:
                            'Filter by public category. Repeat the parameter to include multiple categories.',
                        schema: { type: 'array', items: { type: 'string' } },
                        style: 'form',
                        explode: true,
                        example: ['plants', 'sorts'],
                    },
                    {
                        name: 'entityType',
                        in: 'query',
                        description:
                            'Filter by directory entity type. Repeat the parameter to include multiple types.',
                        schema: { type: 'array', items: { type: 'string' } },
                        style: 'form',
                        explode: true,
                        example: ['plant', 'plantSort'],
                    },
                    {
                        name: 'limit',
                        in: 'query',
                        description: 'Maximum number of matches to return.',
                        schema: {
                            type: 'integer',
                            minimum: 1,
                            maximum: 50,
                            default: 20,
                        },
                    },
                    {
                        name: 'cursor',
                        in: 'query',
                        description:
                            'Continuation token from nextCursor. Omit for the first page and keep the same search filters while paging.',
                        schema: {
                            type: 'string',
                            minLength: 1,
                            maxLength: maximumCursorLength,
                            pattern: '^[A-Za-z0-9_-]+$',
                        },
                    },
                ],
                responses: {
                    200: {
                        description: 'Ranked matches, or an empty result list',
                        headers: searchQuotaHeaders,
                        content: {
                            'application/json': {
                                // Keep the response type visible to tool importers.
                                schema: directorySearchSchema,
                            },
                        },
                    },
                    400: {
                        description: 'Missing or invalid search parameters',
                        headers: searchQuotaHeaders,
                        content: problemContent,
                    },
                    429: {
                        description: 'The search service is limiting requests',
                        headers: {
                            ...searchQuotaHeaders,
                            'Retry-After': {
                                description:
                                    'Delay in seconds or HTTP date indicating when to retry.',
                                schema: { type: 'string' },
                            },
                        },
                        content: problemContent,
                    },
                    503: {
                        description: 'Search is temporarily unavailable',
                        headers: searchQuotaHeaders,
                        content: problemContent,
                    },
                },
            },
        },
    },
    components: {
        schemas: {
            DirectorySearch: directorySearchSchema,
            DirectorySearchResult: {
                type: 'object',
                properties: searchResultProperties,
                required: Object.keys(searchResultProperties),
            },
            Problem: {
                type: 'object',
                required: [
                    'type',
                    'title',
                    'status',
                    'detail',
                    'code',
                    'resolution',
                ],
                properties: {
                    type: { type: 'string', format: 'uri-reference' },
                    title: { type: 'string' },
                    status: { type: 'integer' },
                    detail: { type: 'string' },
                    code: {
                        type: 'string',
                        description: 'Stable Gredice error code',
                    },
                    resolution: {
                        type: 'string',
                        description: 'Recovery instructions',
                    },
                },
            },
        },
    },
};

// This representation changes only when WWW is deployed.
export const dynamic = 'force-static';

export function GET() {
    return Response.json(spec, {
        headers: {
            'Cache-Control':
                'public, max-age=0, s-maxage=86400, must-revalidate',
        },
    });
}
