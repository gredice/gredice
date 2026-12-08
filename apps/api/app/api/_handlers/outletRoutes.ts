import {
    type EntityStandardized,
    getEntitiesFormatted,
    getOutletOffer,
    getOutletOffers,
    grediceCached,
    grediceCacheKeys,
    type OutletOfferWithAvailability,
    publicOutletOffersCacheTtlSeconds,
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

function wwwOrigin() {
    return (
        process.env.NEXT_PUBLIC_GREDICE_WWW_ORIGIN?.replace(/\/+$/u, '') ??
        'https://www.gredice.com'
    );
}

function plantSortImageUrl(plantSort: EntityStandardized) {
    return (
        plantSort.image?.cover?.url ??
        plantSort.images?.cover?.url ??
        plantSort.information?.plant?.image?.cover?.url ??
        plantSort.information?.plant?.images?.cover?.url ??
        null
    );
}

function outletOfferResponse(
    offer: OutletOfferWithAvailability,
    plantSort: EntityStandardized,
) {
    const imageUrls =
        offer.imageUrls.length > 0
            ? offer.imageUrls
            : plantSortImageUrl(plantSort)
              ? [plantSortImageUrl(plantSort) ?? '']
              : [];

    return {
        id: offer.id,
        plantSort: {
            id: plantSort.id,
            name:
                plantSort.information?.label ??
                plantSort.information?.name ??
                'Sadnica',
            description:
                plantSort.information?.shortDescription ??
                plantSort.information?.description ??
                null,
            imageUrl: plantSortImageUrl(plantSort),
            plant: plantSort.information?.plant
                ? {
                      id: plantSort.information.plant.id,
                      name:
                          plantSort.information.plant.information?.label ??
                          plantSort.information.plant.information?.name ??
                          null,
                  }
                : null,
        },
        sowingDate: offer.sowingDate.toISOString(),
        initialPlantStatus: offer.initialPlantStatus,
        imageUrls,
        outletPrice: offer.outletPriceCents / 100,
        comparePrice:
            typeof offer.comparePriceCents === 'number'
                ? offer.comparePriceCents / 100
                : null,
        quantity: offer.quantity,
        remainingQuantity: offer.remainingQuantity,
        reservedQuantity: offer.reservedQuantity,
        soldQuantity: offer.soldQuantity,
        startAt: offer.startAt.toISOString(),
        endAt: offer.endAt.toISOString(),
        url: `${wwwOrigin()}/outlet?offer=${offer.id}`,
    };
}

async function getPlantSortsById() {
    const plantSorts =
        await getEntitiesFormatted<EntityStandardized>('plantSort');
    return new Map(plantSorts.map((plantSort) => [plantSort.id, plantSort]));
}

export function createOutletRoutes({
    listOffers = getOutletOffers,
    findOffer = getOutletOffer,
    loadPlantSorts = getPlantSortsById,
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
                const items = await grediceCached(
                    grediceCacheKeys.publicOutletOffers(includeSoldOut),
                    async () => {
                        const offers = await listOffers({ includeSoldOut });
                        if (offers.length === 0) return [];

                        const plantSortsById = await loadPlantSorts();
                        return offers.flatMap((offer) => {
                            const plantSort = plantSortsById.get(
                                offer.plantSortId,
                            );
                            return plantSort
                                ? [outletOfferResponse(offer, plantSort)]
                                : [];
                        });
                    },
                    publicOutletOffersCacheTtlSeconds,
                );

                const now = Date.now();
                setCacheControl(context, outletCacheControl);
                const after = items
                    .filter(
                        (offer) =>
                            Date.parse(offer.endAt) > now &&
                            (!boundary ||
                                offer.endAt > boundary.endAt ||
                                (offer.endAt === boundary.endAt &&
                                    offer.id < boundary.id)),
                    )
                    .sort(
                        (left, right) =>
                            left.endAt.localeCompare(right.endAt) ||
                            right.id - left.id,
                    );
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
                return context.json(outletOfferResponse(offer, plantSort));
            },
        ),
    };
}

export default createOutletRoutes();
