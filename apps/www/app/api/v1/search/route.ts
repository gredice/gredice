import { getServerGrediceApiOrigin } from '@gredice/js/apiOrigin';
import {
    openApiLink,
    publicApiProblem,
    searchRateLimitWindowSeconds,
} from '../../../../lib/public-api/publicApi.ts';
import { searchRateLimitHeaders } from '../../../../lib/public-api/searchRateLimit.ts';

const searchParameters = new Set([
    'q',
    'category',
    'entityType',
    'limit',
    'cursor',
]);

export async function GET(request: Request) {
    const headers = await searchRateLimitHeaders(request);
    if (headers.has('Retry-After')) {
        return publicApiProblem(request, 'rate_limit_exceeded', headers);
    }

    const parameters = new URL(request.url).searchParams;
    if (!parameters.get('q')?.trim()) {
        return publicApiProblem(request, 'invalid_query', headers);
    }

    try {
        const upstreamUrl = new URL(
            '/api/directories/search',
            getServerGrediceApiOrigin(),
        );
        for (const [name, value] of parameters) {
            if (searchParameters.has(name)) {
                upstreamUrl.searchParams.append(name, value);
            }
        }
        const upstream = await fetch(upstreamUrl, {
            headers: { Accept: 'application/json' },
            redirect: 'error',
            signal: AbortSignal.any([
                request.signal,
                AbortSignal.timeout(10000),
            ]),
        });
        const contentType = upstream.headers.get('Content-Type');
        if (upstream.ok && contentType?.split(';')[0] === 'application/json') {
            const result: unknown = await upstream.json();
            headers.set('Content-Type', 'application/json');
            // The upstream may cache results. This response also carries the
            // current client's quota and must be generated for each request.
            headers.set('Cache-Control', 'no-store');
            headers.set('Link', openApiLink);
            return new Response(
                request.method === 'HEAD' ? null : JSON.stringify(result),
                { headers },
            );
        }

        await upstream.body?.cancel();
        if (upstream.status === 400) {
            return publicApiProblem(request, 'invalid_query', headers);
        }
        if (upstream.status === 429) {
            headers.set(
                'Retry-After',
                upstream.headers.get('Retry-After') ||
                    searchRateLimitWindowSeconds.toString(),
            );
            return publicApiProblem(request, 'rate_limit_exceeded', headers);
        }
    } catch {
        // Network errors and unparseable upstream responses are temporary failures.
    }

    return publicApiProblem(request, 'search_unavailable', headers);
}

export {
    publicApiOptions as OPTIONS,
    rejectPublicApiMethod as DELETE,
    rejectPublicApiMethod as PATCH,
    rejectPublicApiMethod as POST,
    rejectPublicApiMethod as PUT,
} from '../../../../lib/public-api/publicApi.ts';
export { GET as HEAD };
