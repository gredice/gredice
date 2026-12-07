import { publicApiProblem } from '../../../../lib/public-api/publicApi.ts';

function unknownRoute(request: Request) {
    return publicApiProblem(request, 'api_route_not_found');
}

export {
    unknownRoute as DELETE,
    unknownRoute as GET,
    unknownRoute as HEAD,
    unknownRoute as OPTIONS,
    unknownRoute as PATCH,
    unknownRoute as POST,
    unknownRoute as PUT,
};
