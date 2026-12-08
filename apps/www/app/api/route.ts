import {
    openApiLink,
    openApiPath,
    publicApiInfo,
    publicSearchPath,
} from '../../lib/public-api/publicApi.ts';

export function GET() {
    return Response.json(
        {
            name: publicApiInfo.title,
            version: publicApiInfo.version,
            authentication: 'none',
            openApiUrl: openApiPath,
            searchUrl: publicSearchPath,
        },
        { headers: { Link: openApiLink } },
    );
}

export {
    publicApiOptions as OPTIONS,
    rejectPublicApiMethod as DELETE,
    rejectPublicApiMethod as PATCH,
    rejectPublicApiMethod as POST,
    rejectPublicApiMethod as PUT,
} from '../../lib/public-api/publicApi.ts';
