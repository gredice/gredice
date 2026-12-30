import {
    getPublicOutletOfferList,
    getPublicOutletOffers,
    getPublicOutletPlantSorts,
    publicOutletOfferResponse,
} from '@gredice/storage';
import { z } from 'zod';
import { publicSecurity } from '../../../lib/docs/security';
import {
    describeRoute,
    validator as zValidator,
} from '../../../lib/http/apiOpenApi';
import { defineApiRoute } from '../../../lib/http/apiRoute';
import { setCacheControl } from '../../../lib/http/cacheControl';
import {
    cursorCodec,
    cursorPage,
    paginationQuery,
    paginationResponse,
} from '../../../lib/http/pagination';
import { queryBooleanSchema } from '../../../lib/http/queryBoolean';

const route = defineApiRoute();

const outletCacheControl = {
    visibility: 'public',
    maxAgeSeconds: 0,
    sharedMaxAgeSeconds: 0,
    mustRevalidate: true,
} as const;

const outletOffersQuerySchema = z.object({
    includeSoldOut: queryBooleanSchema.optional().default(false),
    ...paginationQuery(),
});

export function createOutletRoutes({
    listOffers = getPublicOutletOffers,
    findOffer = async (offerId: number) =>
        (await listOffers()).find((offer) => offer.id === offerId) ?? null,
    loadPlantSorts = getPublicOutletPlantSorts,
} = {}) {
    return {
        getOffers: route(
            '/offers',
            describeRoute({
                description:
                    'List active discounted Outlet seedling offers, optionally including sold-out offers for the garden display.',
                security: publicSecurity,
                tags: ['Outlet'],
                responses: paginationResponse({
                    type: 'object',
                    properties: {
                        id: { type: 'integer' },
                        endAt: { type: 'string', format: 'date-time' },
                        plantSort: { type: 'object' },
                    },
                }),
            }),
            zValidator('query', outletOffersQuerySchema),
            async (context) => {
                const { includeSoldOut, cursor, limit } =
                    context.req.valid('query');
                const codec = cursorCodec(
                    `outlet-offers:${includeSoldOut}`,
                    z.object({
                        endAt: z.iso.datetime(),
                        id: z.number().int().positive(),
                    }),
                );
                const boundary =
                    cursor === undefined ? undefined : codec.decode(cursor);
                const items = await getPublicOutletOfferList({
                    includeSoldOut,
                    listOffers,
                    loadPlantSorts,
                });
                setCacheControl(context, outletCacheControl);
                const after = boundary
                    ? items.filter(
                          (offer) =>
                              offer.endAt > boundary.endAt ||
                              (offer.endAt === boundary.endAt &&
                                  offer.id < boundary.id),
                      )
                    : items;
                return context.json(
                    cursorPage(after, limit, (row) =>
                        codec.encode({ id: row.id, endAt: row.endAt }),
                    ),
                );
            },
        ),
        getOffersByOfferId: route(
            '/offers/:offerId',
            describeRoute({
                description: 'Get one active discounted Outlet seedling offer.',
                security: publicSecurity,
                tags: ['Outlet'],
            }),
            zValidator(
                'param',
                z.object({
                    offerId: z.coerce.number().int().positive(),
                }),
            ),
            async (context) => {
                const { offerId } = context.req.valid('param');
                const offer = await findOffer(offerId);
                if (!offer) {
                    return context.json(
                        { error: 'Outlet offer not found' },
                        { status: 404 },
                    );
                }

                const now = Date.now();
                if (
                    offer.status !== 'published' ||
                    offer.startAt.getTime() > now ||
                    offer.endAt.getTime() <= now ||
                    offer.remainingQuantity <= 0
                ) {
                    return context.json(
                        { error: 'Outlet offer not found' },
                        { status: 404 },
                    );
                }

                const plantSort = (await loadPlantSorts()).get(
                    offer.plantSortId,
                );
                if (!plantSort) {
                    return context.json(
                        { error: 'Outlet offer not found' },
                        { status: 404 },
                    );
                }

                setCacheControl(context, outletCacheControl);
                return context.json(
                    publicOutletOfferResponse(offer, plantSort),
                );
            },
        ),
    };
}

export default createOutletRoutes();
