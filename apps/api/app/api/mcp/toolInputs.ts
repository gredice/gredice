import { z } from 'zod';

const pageLimit = z.number().int().min(1).max(100);
const pageOffset = z.number().int().min(0).default(0);
const positiveId = z.number().int().positive();
const coercibleId = z.coerce.number().int().positive();
const fieldPositionIndex = z.number().int().min(0);

const gardenScope = z.object({ gardenId: coercibleId });
const raisedBedScope = gardenScope.extend({ raisedBedId: coercibleId });

const getProductsInput = z.object({
    query: z.string().optional(),
    limit: z.number().int().min(1).max(50).default(20),
    offset: pageOffset,
});
const productId = z
    .string()
    .describe(
        'Product ID returned by commerce/get-products or commerce/search-products.',
    );
const addCartItemInput = z.object({
    quantity: z.number().int().min(1).max(100).default(1),
    gardenId: positiveId.optional(),
    raisedBedId: positiveId.optional(),
    positionIndex: fieldPositionIndex
        .describe('Zero-based index of the field in the raised bed.')
        .optional(),
    scheduledDate: z
        .string()
        .describe('Requested date and time in ISO 8601 format.')
        .optional(),
});

export const mcpToolInputs = {
    'directories/get-plants': z.object({
        limit: pageLimit.default(50),
        offset: pageOffset,
        category: z.string().optional(),
    }),
    'directories/get-plant': z.object({
        plantName: z.string().min(1),
        includeSorts: z.boolean().default(false),
    }),
    'directories/get-plant-sorts': z.object({
        plant_type: z.string().describe('Plant name to filter by.').optional(),
        limit: pageLimit.default(50),
        offset: pageOffset,
    }),
    'directories/search-entities': z.object({
        query: z.string().min(1),
        entityTypes: z
            .array(z.string())
            .describe(
                'Directory entity type names, such as plant or plantSort.',
            )
            .optional(),
        limit: pageLimit.default(20),
    }),
    'directories/get-operations': z.object({
        category: z.string().optional(),
        limit: pageLimit.default(50),
        offset: pageOffset,
    }),
    'directories/get-seeds': z.object({
        plant_type: z.string().describe('Plant name to filter by.').optional(),
        variety: z
            .string()
            .describe('Plant sort name to filter by.')
            .optional(),
        limit: pageLimit.default(50),
        offset: pageOffset,
    }),
    'gardens/list-gardens': z.object({
        limit: pageLimit.default(20),
        offset: pageOffset,
    }),
    'gardens/list-raised-beds': gardenScope,
    'gardens/get-garden-composition': gardenScope,
    'gardens/get-raised-bed-fields': raisedBedScope,
    'gardens/list-operations': gardenScope.extend({
        raisedBedId: coercibleId.optional(),
        limit: pageLimit.default(20),
        offset: pageOffset,
    }),
    'gardens/get-lifecycle-context': gardenScope,
    'gardens/get-raised-bed-ai-history': raisedBedScope.extend({
        limit: z.number().int().min(1).max(20).default(5),
    }),
    'commerce/get-products': getProductsInput,
    'commerce/search-products': getProductsInput,
    'commerce/get-product': z.object({ productId }),
    'commerce/get-cart': z.object({}),
    'commerce/add-to-cart': addCartItemInput.extend({
        productId: productId.min(1),
    }),
    'commerce/add-operation-to-cart': addCartItemInput.extend({
        operationId: coercibleId.describe(
            'Operation ID from directories/get-operations.',
        ),
        raisedBedId: positiveId.describe(
            'Raised bed where the operation will be performed.',
        ),
        positionIndex: fieldPositionIndex
            .describe(
                'Zero-based index of the field. Required for plant operations.',
            )
            .optional(),
    }),
    'commerce/update-cart-item': z.object({
        cartItemId: coercibleId,
        quantity: z
            .number()
            .min(0)
            .describe('New quantity. Use 0 to remove the item.'),
    }),
};

export type McpToolName = keyof typeof mcpToolInputs;
export type McpToolInput<Name extends McpToolName> = z.output<
    (typeof mcpToolInputs)[Name]
>;

export function toMcpInputSchema(schema: z.ZodObject) {
    const { properties, required } = z.toJSONSchema(schema, { io: 'input' });
    return {
        type: 'object' as const,
        properties: properties ?? {},
        required: required ?? [],
    };
}
