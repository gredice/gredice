import {
    openApiLink,
    openApiPath,
    publicApiInfo,
    publicSearchPath,
} from '../../lib/public-api/publicApi.ts';

// This representation changes only when WWW is deployed.
export const dynamic = 'force-static';

export function GET() {
    return Response.json(
        {
            name: publicApiInfo.title,
            version: publicApiInfo.version,
            authentication: 'none',
            openApiUrl: openApiPath,
            searchUrl: publicSearchPath,
        },
        {
            headers: {
                Link: openApiLink,
                'Cache-Control':
                    'public, max-age=0, s-maxage=86400, must-revalidate',
            },
        },
    );
}

export {
    publicApiOptions as OPTIONS,
    rejectPublicApiMethod as DELETE,
    rejectPublicApiMethod as PATCH,
    rejectPublicApiMethod as POST,
    rejectPublicApiMethod as PUT,
} from '../../lib/public-api/publicApi.ts';
