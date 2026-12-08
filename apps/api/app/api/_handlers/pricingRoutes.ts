import { getPublicPriceCatalog } from '@gredice/storage';
import { z } from 'zod';
import { publicSecurity } from '../../../lib/docs/security';
import {
    describeRoute,
    resolver,
    validator,
} from '../../../lib/http/apiOpenApi';
import { defineApiRoute } from '../../../lib/http/apiRoute';

import {
    cursorCodec,
    cursorPage,
    paginationQuery,
    paginationResponse,
} from '../../../lib/http/pagination';

const route = defineApiRoute();

const priceSchema = z.object({
    key: z.string(),
    entityId: z.number(),
    entityTypeName: z.string(),
    name: z.string(),
    price: z.number().nonnegative(),
    currency: z.string(),
    unit: z.string(),
    available: z.boolean(),
    specialSale: z.string(),
    anchorPrice: z
        .object({ price: z.number().nonnegative(), date: z.string() })
        .nullable(),
});

const priceCursor = cursorCodec('pricing', z.string().min(1));

export function createPricingRoutes(loadCatalog = getPublicPriceCatalog) {
    return {
        getRoot: route(
            '/',
            describeRoute({
                description:
                    'Published service prices and recorded reference prices. Missing historical evidence is returned as null.',
                security: publicSecurity,
                responses: paginationResponse(resolver(priceSchema)),
            }),
            validator('query', z.object(paginationQuery())),
            async (context) => {
                const { limit, cursor } = context.req.valid('query');
                const afterKey =
                    cursor === undefined
                        ? undefined
                        : priceCursor.decode(cursor);
                const rows = await loadCatalog({ afterKey, limit: limit + 1 });
                return context.json(
                    cursorPage(rows, limit, (row) =>
                        priceCursor.encode(row.key),
                    ),
                );
            },
        ),
    };
}

export default createPricingRoutes();
