import { z } from 'zod';
import { authSecurity } from '../../../lib/docs/security';
import {
    type GardenPackCatalogueOffer,
    readGardenPackOffers,
} from '../../../lib/garden/gardenPackCatalogueRead';
import {
    getGardenPackStorageReadiness,
    isGardenPackSalesEnabled,
    isGardenPackStorageEnabled,
} from '../../../lib/garden/gardenPackRollout';
import { describeRoute, validator } from '../../../lib/http/apiOpenApi';
import {
    defineApiRoute,
    type MiddlewareHandler,
} from '../../../lib/http/apiRoute';
import {
    type AuthVariables,
    authValidator,
} from '../../../lib/http/authValidator';

import {
    cursorCodec,
    cursorPage,
    InvalidCursorError,
    paginationQuery,
    paginationResponse,
} from '../../../lib/http/pagination';

const route = defineApiRoute<{ Variables: AuthVariables }>();

export function createGardenPackCatalogueRoutes(
    dependencies: {
        auth: (
            roles: string[],
        ) => MiddlewareHandler<{ Variables: AuthVariables }>;
        storageEnabled: () => boolean;
        salesEnabled: () => boolean;
        ready: () => Promise<boolean>;
        offers: () => Promise<GardenPackCatalogueOffer[]>;
    } = {
        auth: authValidator,
        storageEnabled: isGardenPackStorageEnabled,
        salesEnabled: isGardenPackSalesEnabled,
        ready: getGardenPackStorageReadiness,
        offers: readGardenPackOffers,
    },
) {
    return {
        getRoot: route(
            '/',
            describeRoute({
                description:
                    'Get trusted garden-pack offers for the current authenticated account. Exact fixed contents and quotes are resolved on the server. Disabled storage/sales or incomplete guards return an empty disabled catalogue; owned inventory remains separate. Individual-price comparison is omitted when invalid.',
                security: authSecurity,
                tags: ['Garden packs'],
                responses: {
                    ...paginationResponse(
                        {
                            type: 'object',
                            properties: {
                                productId: { type: 'string' },
                                productVersionId: { type: 'string' },
                            },
                        },
                        {
                            enabled: { type: 'boolean' },
                            accountId: { type: ['string', 'null'] },
                        },
                    ),
                    401: { description: 'Authentication required.' },
                    503: { description: 'Catalogue temporarily unavailable.' },
                },
            }),
            dependencies.auth(['user', 'admin']),
            validator('query', z.object(paginationQuery(50))),
            async (context) => {
                context.header('Cache-Control', 'private, no-store');
                const items: GardenPackCatalogueOffer[] = [];
                const { cursor, limit } = context.req.valid('query');
                try {
                    if (
                        !dependencies.storageEnabled() ||
                        !dependencies.salesEnabled() ||
                        !(await dependencies.ready())
                    )
                        return context.json({
                            enabled: false,
                            accountId: null,
                            items,
                            nextCursor: null,
                        });
                    const accountId = context.get('authContext').accountId;
                    const offers = await dependencies.offers();
                    const codec = cursorCodec(
                        JSON.stringify([
                            'garden-pack-catalogue',
                            accountId,
                            offers.map((offer) => offer.productVersionId),
                        ]),
                        z.string(),
                    );
                    const previousProduct =
                        cursor === undefined ? undefined : codec.decode(cursor);
                    const previousIndex =
                        previousProduct === undefined
                            ? -1
                            : offers.findIndex(
                                  (offer) =>
                                      offer.productId === previousProduct,
                              );
                    if (previousProduct !== undefined && previousIndex === -1)
                        throw new InvalidCursorError();
                    return context.json({
                        enabled: true,
                        accountId,
                        ...cursorPage(
                            offers.slice(previousIndex + 1),
                            limit,
                            (offer) => codec.encode(offer.productId),
                        ),
                    });
                } catch (error) {
                    if (error instanceof InvalidCursorError) throw error;
                    return context.json(
                        {
                            error: 'Ponudu paketa trenutačno nije moguće učitati.',
                        },
                        503,
                    );
                }
            },
        ),
    };
}
export default createGardenPackCatalogueRoutes();
