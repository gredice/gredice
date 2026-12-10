import { getPublishedPlantSortVisuals } from '@gredice/storage';
import { z } from 'zod';
import { publicSecurity } from '../../../../lib/docs/security';
import { describeRoute, validator } from '../../../../lib/http/apiOpenApi';
import { defineApiRoute } from '../../../../lib/http/apiRoute';
import {
    cacheControlPresets,
    setCacheControl,
} from '../../../../lib/http/cacheControl';

export const getPlantSortVisuals = defineApiRoute()(
    '/plant-sort-visuals',
    describeRoute({
        description:
            'Get the names, spacing and growth windows used to draw the requested published plant varieties.',
        security: publicSecurity,
        responses: {
            200: {
                description:
                    'Visual metadata in ID order. Unpublished and missing varieties are omitted.',
            },
            400: { description: 'Invalid plant variety IDs.' },
        },
    }),
    validator(
        'query',
        z.object({
            ids: z
                .string()
                .max(1100)
                .regex(/^[1-9]\d*(?:,[1-9]\d*)*$/)
                .transform((value) => value.split(',').map(Number))
                .pipe(
                    z
                        .array(z.number().int().positive().max(2_147_483_647))
                        .max(100),
                )
                .describe(
                    'Comma-separated list of up to 100 positive plant variety IDs.',
                ),
        }),
    ),
    async (context) => {
        const { ids } = context.req.valid('query');
        const visuals = await getPublishedPlantSortVisuals(ids);
        setCacheControl(context, cacheControlPresets.directories);
        return context.json(visuals);
    },
);
