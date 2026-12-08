import { z } from 'zod';
import { mcpListInput } from '../../../lib/mcp/listPagination';

const positiveId = z.number().int().positive();
const coercibleId = z.coerce.number().int().positive();
const fieldPositionIndex = z.number().int().min(0);

const gardenScope = z.object({ gardenId: coercibleId });
const raisedBedScope = gardenScope.extend({ raisedBedId: coercibleId });

const getProductsInput = z.strictObject({
    query: z.string().optional(),
    ...mcpListInput(20, 50),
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
    'directories/get-plants': z.strictObject({
        ...mcpListInput(50, 100),
        category: z.string().optional(),
    }),
    'directories/get-plant': z.object({
        plantName: z.string().min(1),
        includeSorts: z.boolean().default(false),
    }),
    'directories/get-plant-sorts': z.strictObject({
        plant_type: z.string().describe('Plant name to filter by.').optional(),
        ...mcpListInput(50, 100),
    }),
    'directories/search-entities': z.strictObject({
        query: z.string().min(1),
        entityTypes: z
            .array(z.string())
            .describe(
                'Directory entity type names, such as plant or plantSort.',
            )
            .optional(),
        ...mcpListInput(20, 100),
    }),
    'directories/get-operations': z.strictObject({
        category: z.string().optional(),
        ...mcpListInput(50, 100),
    }),
    'directories/get-seeds': z.strictObject({
        plant_type: z.string().describe('Plant name to filter by.').optional(),
        variety: z
            .string()
            .describe('Plant sort name to filter by.')
            .optional(),
        ...mcpListInput(50, 100),
    }),
    'gardens/list-gardens': z.strictObject(mcpListInput(20, 100)),
    'gardens/list-raised-beds': z.strictObject({
        ...gardenScope.shape,
        ...mcpListInput(50, 100),
    }),
    'gardens/get-garden-composition': gardenScope,
    'gardens/get-raised-bed-fields': raisedBedScope,
    'gardens/list-operations': z.strictObject({
        ...gardenScope.shape,
        raisedBedId: coercibleId.optional(),
        ...mcpListInput(20, 100),
    }),
    'gardens/get-lifecycle-context': gardenScope,
    'gardens/get-raised-bed-ai-history': z.strictObject({
        ...raisedBedScope.shape,
        ...mcpListInput(5, 20),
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
    const { additionalProperties, properties, required } = z.toJSONSchema(
        schema,
        { io: 'input' },
    );
    return {
        type: 'object' as const,
        properties: properties ?? {},
        required: required ?? [],
        ...(additionalProperties === false ? { additionalProperties } : {}),
    };
}
