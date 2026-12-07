import { getServerGrediceApiOrigin } from '@gredice/js/apiOrigin';
import {
    openApiLink,
    publicApiProblem,
} from '../../../../lib/public-api/publicApi.ts';

const searchParameters = new Set([
    'q',
    'category',
    'entityType',
    'limit',
    'offset',
]);

export async function GET(request: Request) {
    const parameters = new URL(request.url).searchParams;
    if (!parameters.get('q')?.trim()) {
        return publicApiProblem(request, 'invalid_query');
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
            const headers = new Headers({
                'Content-Type': 'application/json',
                Link: openApiLink,
            });
            const cacheControl = upstream.headers.get('Cache-Control');
            if (cacheControl) headers.set('Cache-Control', cacheControl);
            return new Response(
                request.method === 'HEAD' ? null : JSON.stringify(result),
                { headers },
            );
        }

        await upstream.body?.cancel();
        if (upstream.status === 400) {
            return publicApiProblem(request, 'invalid_query');
        }
        if (upstream.status === 429) {
            const retryAfter = upstream.headers.get('Retry-After');
            return publicApiProblem(
                request,
                'rate_limit_exceeded',
                retryAfter ? { 'Retry-After': retryAfter } : undefined,
            );
        }
    } catch {
        // Network errors and unparseable upstream responses are temporary failures.
    }

    return publicApiProblem(request, 'search_unavailable');
}

export {
    publicApiOptions as OPTIONS,
    rejectPublicApiMethod as DELETE,
    rejectPublicApiMethod as PATCH,
    rejectPublicApiMethod as POST,
    rejectPublicApiMethod as PUT,
} from '../../../../lib/public-api/publicApi.ts';
export { GET as HEAD };
