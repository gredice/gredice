import {
    cursorDescription,
    maximumCursorLength,
    paginationSchema,
} from '@gredice/js/pagination';
import { z } from 'zod';

export {
    cursorCodec,
    cursorPage,
    InvalidCursorError,
    paginationSchema,
} from '@gredice/js/pagination';

export function paginationQuery(defaultLimit = 50, maxLimit = 100) {
    return {
        limit: z.coerce
            .number<string | number>()
            .int()
            .min(1)
            .max(maxLimit)
            .default(defaultLimit)
            .describe('Maximum number of items to return on this page.'),
        cursor: z
            .string()
            .min(1)
            .max(maximumCursorLength)
            .regex(/^[A-Za-z0-9_-]+$/)
            .optional()
            .describe(cursorDescription),
    };
}

export function paginationResponse(
    itemSchema: object = { type: 'object' },
    metadata?: Record<string, object>,
) {
    return {
        200: {
            description: 'One page of results.',
            content: {
                'application/json': {
                    schema: paginationSchema(itemSchema, metadata),
                },
            },
        },
        400: { description: 'Invalid page limit, cursor, or query filters.' },
    };
}
