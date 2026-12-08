import { PUBLIC_API_DOCS_PATH } from '../../src/publicPagePaths.ts';

export const openApiPath = '/openapi.json';
export const publicSearchPath = '/api/v1/search';
export const searchRateLimitRequests = 120;
export const searchRateLimitWindowSeconds = 60;
export const searchRateLimitPolicy = `directory-search;q=${searchRateLimitRequests};w=${searchRateLimitWindowSeconds}`;
export const publicApiInfo = {
    title: 'Gredice Public API',
    version: '1.0.0',
    description:
        'Read-only access to the published Gredice gardening directory for hobby projects and personal exploration. No authentication is required. Availability and compatibility may change within a version, and consumers maintain their own integrations.',
};
export const openApiLink = `<${openApiPath}>; rel="service-desc"; type="application/json", <${PUBLIC_API_DOCS_PATH}>; rel="service-doc"; type="text/html"`;

const allow = 'GET, HEAD, OPTIONS';
const problems = {
    invalid_query: {
        status: 400,
        title: 'Bad Request',
        detail: 'The directory search query is missing or invalid.',
        resolution:
            'Provide q with 2 to 200 characters. Use an integer limit from 1 to 50 and pass a cursor from the previous page when continuing.',
    },
    api_route_not_found: {
        status: 404,
        title: 'Not Found',
        detail: 'This public API route does not exist.',
        resolution: `Use ${openApiPath} to find available operations.`,
    },
    method_not_allowed: {
        status: 405,
        title: 'Method Not Allowed',
        detail: 'This public API endpoint is read-only.',
        resolution:
            'Use GET to retrieve the resource or HEAD for headers only.',
    },
    rate_limit_exceeded: {
        status: 429,
        title: 'Too Many Requests',
        detail: 'The directory search service is limiting requests.',
        resolution: 'Wait for the delay indicated by Retry-After and retry.',
    },
    search_unavailable: {
        status: 503,
        title: 'Service Unavailable',
        detail: 'The directory search service is temporarily unavailable.',
        resolution: 'Retry the search shortly.',
    },
};

export function publicApiProblem(
    request: Request,
    code: keyof typeof problems,
    headers?: HeadersInit,
) {
    const problem = { type: 'about:blank', ...problems[code], code };
    const responseHeaders = new Headers(headers);
    responseHeaders.set('Content-Type', 'application/problem+json');
    responseHeaders.set('Cache-Control', 'no-store');
    responseHeaders.set('Link', openApiLink);
    return new Response(
        request.method === 'HEAD' ? null : JSON.stringify(problem),
        { status: problem.status, headers: responseHeaders },
    );
}

export function rejectPublicApiMethod(request: Request) {
    return publicApiProblem(request, 'method_not_allowed', { Allow: allow });
}

export function publicApiOptions() {
    return new Response(null, { status: 204, headers: { Allow: allow } });
}
