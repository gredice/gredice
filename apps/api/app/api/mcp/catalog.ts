import { getEntityTypes } from '@gredice/storage';
import { paginationSchema } from '../../../lib/http/pagination';
import {
    type McpToolName,
    mcpToolInputs,
    toMcpInputSchema,
} from './toolInputs';

type McpExposure =
    | 'public-read'
    | 'auth-read'
    | 'auth-mutation'
    | 'admin-internal'
    | 'excluded';

export type { McpExposure };

type McpToolMetadata = {
    outputSchema?: ReturnType<typeof paginationSchema>;
    name: McpToolName;
    description: string;
    domain: 'directories' | 'gardens' | 'commerce';
    exposure: McpExposure;
};
type McpToolAnnotations = {
    destructiveHint: boolean;
    openWorldHint: boolean;
    readOnlyHint: boolean;
};

type McpResourceCatalogEntry =
    | {
          name: string;
          description: string;
          exposure: McpExposure;
          mimeType: string;
          uri: string;
      }
    | {
          name: string;
          description: string;
          exposure: McpExposure;
          mimeType: string;
          uriTemplate: string;
      };

export type { McpResourceCatalogEntry, McpToolCatalogEntry };

function listOutput(
    idType: 'integer' | 'string',
    metadata?: Record<string, object>,
) {
    return paginationSchema(
        {
            type: 'object',
            required: ['id'],
            properties: { id: { type: idType } },
        },
        metadata,
    );
}

const totalMetadata = {
    total: {
        type: 'integer',
        minimum: 0,
        description: 'Total matching items.',
    },
};

const gardenIdMetadata = { gardenId: { type: 'integer' } };

const TOOL_METADATA: readonly McpToolMetadata[] = [
    {
        name: 'directories/get-plants',
        description:
            'Get Croatian plant catalog with attributes and calendar data.',
        domain: 'directories',
        exposure: 'public-read',
        outputSchema: listOutput('string', totalMetadata),
    },
    {
        name: 'directories/get-plant',
        description: 'Get one plant by name and optional sorts.',
        domain: 'directories',
        exposure: 'public-read',
    },
    {
        name: 'directories/get-plant-sorts',
        description:
            'List plant sorts with optional plant filter and pagination.',
        domain: 'directories',
        exposure: 'public-read',
        outputSchema: listOutput('string', totalMetadata),
    },
    {
        name: 'directories/search-entities',
        description:
            'Search directory entities by free text and optional type filters.',
        domain: 'directories',
        exposure: 'public-read',
        outputSchema: listOutput('string', {
            query: { type: 'string' },
            entityTypes: { type: ['array', 'null'], items: { type: 'string' } },
        }),
    },
    {
        name: 'directories/get-operations',
        description: 'List gardening operations with optional category filter.',
        domain: 'directories',
        exposure: 'public-read',
        outputSchema: listOutput('string', totalMetadata),
    },
    {
        name: 'directories/get-seeds',
        description: 'List seeds with optional plant and variety filters.',
        domain: 'directories',
        exposure: 'public-read',
        outputSchema: listOutput('string', totalMetadata),
    },
    {
        name: 'gardens/list-gardens',
        description: 'List gardens for the authenticated account.',
        domain: 'gardens',
        exposure: 'auth-read',
        outputSchema: listOutput('integer'),
    },
    {
        name: 'gardens/list-raised-beds',
        description: 'List raised beds for an authenticated account garden.',
        domain: 'gardens',
        exposure: 'auth-read',
        outputSchema: listOutput('integer', {
            ...gardenIdMetadata,
            gardenName: { type: 'string' },
        }),
    },
    {
        name: 'gardens/get-garden-composition',
        description:
            'Summarize placed blocks, entities, decorations, and special reward mechanics for an authenticated account garden.',
        domain: 'gardens',
        exposure: 'auth-read',
    },
    {
        name: 'gardens/get-raised-bed-fields',
        description: 'Get field and plant lifecycle state for one raised bed.',
        domain: 'gardens',
        exposure: 'auth-read',
    },
    {
        name: 'gardens/list-operations',
        description:
            'List scheduled and completed operations for a garden, including gardener notes left on completed or blocked operations.',
        domain: 'gardens',
        exposure: 'auth-read',
        outputSchema: listOutput('integer', gardenIdMetadata),
    },
    {
        name: 'gardens/get-lifecycle-context',
        description: 'Summarize active plant lifecycle state for a garden.',
        domain: 'gardens',
        exposure: 'auth-read',
    },
    {
        name: 'gardens/get-raised-bed-ai-history',
        description: 'Get previous AI suggestions saved for a raised bed.',
        domain: 'gardens',
        exposure: 'auth-read',
        outputSchema: listOutput('integer', {
            ...gardenIdMetadata,
            raisedBedId: { type: 'integer' },
        }),
    },
    {
        name: 'commerce/get-products',
        description: 'List plant-sort products available for cart actions.',
        domain: 'commerce',
        exposure: 'public-read',
        outputSchema: listOutput('string', totalMetadata),
    },
    {
        name: 'commerce/search-products',
        description: 'Search plant-sort products available for cart actions.',
        domain: 'commerce',
        exposure: 'public-read',
        outputSchema: listOutput('string', totalMetadata),
    },
    {
        name: 'commerce/get-product',
        description: 'Get one plant-sort product by product id.',
        domain: 'commerce',
        exposure: 'public-read',
    },
    {
        name: 'commerce/get-cart',
        description: 'Get the authenticated account shopping cart.',
        domain: 'commerce',
        exposure: 'auth-read',
    },
    {
        name: 'commerce/add-to-cart',
        description: 'Add a product to the authenticated account cart.',
        domain: 'commerce',
        exposure: 'auth-mutation',
    },
    {
        name: 'commerce/add-operation-to-cart',
        description:
            'Add an applicable raised-bed or plant-field operation to the authenticated account cart.',
        domain: 'commerce',
        exposure: 'auth-mutation',
    },
    {
        name: 'commerce/update-cart-item',
        description: 'Update or remove an authenticated account cart item.',
        domain: 'commerce',
        exposure: 'auth-mutation',
    },
];

const TOOL_CATALOG = TOOL_METADATA.map((tool) => ({
    ...tool,
    inputSchema: toMcpInputSchema(mcpToolInputs[tool.name]),
}));

type McpToolCatalogEntry = (typeof TOOL_CATALOG)[number];

export const directoryEntityTypesUri = 'gredice://directories/entity-types';

const RESOURCE_CATALOG: readonly McpResourceCatalogEntry[] = [
    {
        uri: directoryEntityTypesUri,
        name: 'Directory entity types',
        description: 'List of available directory entity type names.',
        exposure: 'public-read',
        mimeType: 'application/json',
    },
    {
        uriTemplate: `${directoryEntityTypesUri}/{entityTypeName}`,
        name: 'Directory entity schema',
        description:
            'Dynamic schema resource for a single directory entity type from API metadata.',
        exposure: 'public-read',
        mimeType: 'application/json',
    },
];

export function getMcpToolCatalog() {
    return TOOL_CATALOG.filter((tool) => tool.exposure !== 'excluded');
}

export function getMcpToolCatalogEntry(name: string) {
    return getMcpToolCatalog().find((tool) => tool.name === name) ?? null;
}

function getMcpToolAnnotations(tool: McpToolCatalogEntry): McpToolAnnotations {
    const isMutation = tool.exposure === 'auth-mutation';

    return {
        readOnlyHint: !isMutation,
        openWorldHint: false,
        destructiveHint: tool.name === 'commerce/update-cart-item',
    };
}

export function getMcpTools() {
    return getMcpToolCatalog().map((tool) => ({
        name: tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema,
        outputSchema: tool.outputSchema,
        annotations: getMcpToolAnnotations(tool),
    }));
}

export function getMcpToolNamesByDomain(domain: McpToolCatalogEntry['domain']) {
    return getMcpToolCatalog()
        .filter((tool) => tool.domain === domain)
        .map((tool) => tool.name);
}

export function getMcpResourceCatalog() {
    return RESOURCE_CATALOG;
}

export async function getMcpResources() {
    const entityTypes = await getEntityTypes();
    return getMcpResourceCatalog()
        .filter((resource) => 'uri' in resource)
        .map((resource) => ({
            uri: resource.uri,
            name: resource.name,
            description: resource.description,
            mimeType: resource.mimeType,
            value: entityTypes,
        }));
}

export function getMcpResourceTemplates() {
    return getMcpResourceCatalog()
        .filter((resource) => 'uriTemplate' in resource)
        .map((resource) => ({
            uriTemplate: resource.uriTemplate,
            name: resource.name,
            description: resource.description,
            mimeType: resource.mimeType,
        }));
}
