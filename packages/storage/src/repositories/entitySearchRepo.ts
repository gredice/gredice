import { publicReadCached } from '../cache/publicReadCache';
import { publicCatalogTables } from '../cache/publicReadTables';
import 'server-only';
import {
    publicSearchCategoryForDirectoryEntityType,
    resolveDirectoryEntityPublicPathFromParts,
} from '@gredice/directory-types';
import { getBlockImageUrl } from '@gredice/js/blocks';
import { and, eq, inArray, sql } from 'drizzle-orm';
import {
    attributeDefinitions,
    attributeValues,
    entities,
    entitySearchDocuments,
    type SelectAttributeDefinition,
    type SelectAttributeValue,
} from '../schema';
import { storage } from '../storage';
import { getEntityRaw } from './entitiesRepo';

const minSearchQueryLength = 2;
const defaultSearchLimit = 20;
const maxSearchLimit = 101;
const exactSearchMatchBoost = 10;
const highPriorityPrefixBoost = 100;
const highPriorityContainsBoost = 25;

type EntitySearchSource = NonNullable<Awaited<ReturnType<typeof getEntityRaw>>>;

type EntitySearchAttribute = SelectAttributeValue & {
    attributeDefinition: SelectAttributeDefinition;
};

type EntitySearchDocumentValues = {
    entityId: number;
    entityTypeName: string;
    publicCategory: string;
    publicCategoryLabel: string;
    publicUrl: string;
    title: string;
    summary: string | null;
    imageUrl: string | null;
    imageAlt: string | null;
    searchableText: string;
    titleSearchText: string;
    subtitleSearchText: string;
    bodySearchText: string;
    state: string;
    publishedAt: Date | null;
    updatedAt: Date;
};

type ImageMetadata = {
    url: string;
    alt: string | null;
};

export type SearchDirectoryEntitiesOptions = {
    query: string;
    entityTypeNames?: string[];
    publicCategories?: string[];
    limit?: number;
    after?: DirectorySearchPosition;
};

export type DirectorySearchPosition = {
    boost: number;
    score: number;
    entityType: string;
    id: number;
};

export type DirectoryEntitySearchRow = {
    entityId: number;
    entityTypeName: string;
    publicCategory: string;
    publicCategoryLabel: string;
    publicUrl: string;
    title: string;
    summary: string | null;
    imageUrl: string | null;
    imageAlt: string | null;
    visualKey: string | null;
    state: string;
    publishedAt: Date | null;
    updatedAt: Date;
    score: number;
    position: DirectorySearchPosition;
};

export function normalizeDirectorySearchText(value: string | null | undefined) {
    return (value ?? '')
        .replace(/[Đđ]/g, 'd')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLocaleLowerCase('hr-HR')
        .replace(/\s+/g, ' ')
        .trim();
}

function normalizeFilterValues(values: string[] | undefined) {
    return Array.from(
        new Set(
            values
                ?.map((value) => value.trim())
                .filter((value) => value.length > 0) ?? [],
        ),
    );
}

function searchLimit(value: number | undefined) {
    if (!Number.isFinite(value)) {
        return defaultSearchLimit;
    }
    return Math.min(
        Math.max(Math.trunc(value ?? defaultSearchLimit), 1),
        maxSearchLimit,
    );
}

function searchPrefixQueryText(value: string) {
    if (hasWebSearchOperators(value)) {
        return null;
    }

    const tokens = value.match(/[\p{L}\p{N}]+/gu) ?? [];
    const searchableTokens = tokens.filter(
        (token) => token.length >= minSearchQueryLength,
    );
    if (searchableTokens.length === 0) {
        return null;
    }

    return searchableTokens.map((token) => `${token}:*`).join(' & ');
}

function hasWebSearchOperators(value: string) {
    return (
        /(^|\s)-\S/u.test(value) ||
        value.includes('"') ||
        /\bor\b/iu.test(value)
    );
}

function compactText(values: Array<string | null | undefined>) {
    return values
        .map((value) => value?.trim() ?? '')
        .filter((value) => value.length > 0)
        .join(' ');
}

function searchTokens(value: string) {
    return normalizeDirectorySearchText(value).match(/[\p{L}\p{N}]+/gu) ?? [];
}

function attributeValue(
    entity: EntitySearchSource,
    category: string,
    name: string,
) {
    return (
        entity.attributes.find(
            (attribute) =>
                attribute.attributeDefinition.category === category &&
                attribute.attributeDefinition.name === name,
        )?.value ?? null
    );
}

function attributeRefId(
    entity: EntitySearchSource,
    category: string,
    name: string,
) {
    const value = attributeValue(entity, category, name)?.trim();
    if (!value || !/^\d+$/.test(value)) {
        return null;
    }
    return Number.parseInt(value, 10);
}

function blockImageMetadata(entity: EntitySearchSource): ImageMetadata | null {
    if (entity.entityTypeName !== 'block') {
        return null;
    }

    const blockName = attributeValue(entity, 'information', 'name')?.trim();
    if (!blockName) {
        return null;
    }

    const imageUrl = getBlockImageUrl(blockName);
    if (!imageUrl) {
        return null;
    }

    return {
        url: imageUrl,
        alt: entityTitle(entity),
    };
}

function entityTitle(entity: EntitySearchSource) {
    return (
        compactText([
            attributeValue(entity, 'information', 'label') ??
                attributeValue(entity, 'information', 'name'),
        ]) || `${entity.entityType.label} ${entity.id}`
    );
}

// A document can outlive publication of the entity or one of its links.
// Check the rows already loaded for the public URL and image on each fill.
function isPublished(
    entity: EntitySearchSource | undefined,
    expectedType?: string,
): entity is EntitySearchSource {
    return (
        entity?.state === 'published' &&
        entity.entityType?.isDeleted === false &&
        (!expectedType || entity.entityTypeName === expectedType)
    );
}

async function getSortParent(entity: EntitySearchSource) {
    if (entity.entityTypeName !== 'plantSort') return;
    const id = attributeRefId(entity, 'information', 'plant');
    return id ? getEntityRaw(id) : undefined;
}

function resolveEntitySearchPublicUrl(
    entity: EntitySearchSource,
    parentPlant: EntitySearchSource | undefined,
) {
    return resolveDirectoryEntityPublicPathFromParts({
        entityTypeName: entity.entityTypeName,
        name: attributeValue(entity, 'information', 'name'),
        label: attributeValue(entity, 'information', 'label'),
        parentName: parentPlant
            ? attributeValue(parentPlant, 'information', 'name')
            : null,
        parentLabel: parentPlant
            ? attributeValue(parentPlant, 'information', 'label')
            : null,
    });
}

function entitySummary(entity: EntitySearchSource) {
    return (
        compactText([
            attributeValue(entity, 'information', 'shortDescription'),
            attributeValue(entity, 'information', 'description'),
        ]) || null
    );
}

function isSearchableAttribute(dataType: string) {
    return (
        !dataType.startsWith('ref:') &&
        dataType !== 'image' &&
        dataType !== 'boolean' &&
        dataType !== 'number' &&
        dataType !== 'range' &&
        !dataType.startsWith('range|')
    );
}

function jsonTextValues(value: unknown): string[] {
    if (typeof value === 'string') {
        return [value];
    }
    if (Array.isArray(value)) {
        return value.flatMap(jsonTextValues);
    }
    if (typeof value === 'object' && value !== null) {
        return Object.values(value).flatMap(jsonTextValues);
    }
    return [];
}

function searchableValues(value: string | null, dataType: string) {
    const rawValue = value?.trim();
    if (!rawValue || !isSearchableAttribute(dataType)) {
        return [];
    }
    if (dataType.startsWith('json')) {
        try {
            return jsonTextValues(JSON.parse(rawValue));
        } catch {
            return [];
        }
    }
    return [rawValue];
}

function attributeSearchText(attribute: EntitySearchAttribute) {
    return searchableValues(
        attribute.value,
        attribute.attributeDefinition.dataType,
    );
}

function highPriorityAttributeSearchText(entity: EntitySearchSource) {
    return entity.attributes
        .filter(
            (attribute) =>
                attribute.attributeDefinition.category === 'information' &&
                attribute.attributeDefinition.name === 'alternativeName',
        )
        .flatMap(attributeSearchText);
}

function highPrioritySearchText(entity: EntitySearchSource) {
    return compactText([
        entityTitle(entity),
        ...highPriorityAttributeSearchText(entity),
    ]);
}

function highPrioritySearchBoost(
    highPriorityText: string,
    normalizedQuery: string,
    queryTokens: string[],
) {
    if (queryTokens.length === 0) {
        return 0;
    }

    const highPriorityTokens = searchTokens(highPriorityText);
    const allQueryTokensStartHighPriorityToken = queryTokens.every(
        (queryToken) =>
            highPriorityTokens.some((token) => token.startsWith(queryToken)),
    );
    if (allQueryTokensStartHighPriorityToken) {
        return highPriorityPrefixBoost;
    }

    if (
        normalizeDirectorySearchText(highPriorityText).includes(normalizedQuery)
    ) {
        return highPriorityContainsBoost;
    }

    return 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeImageUrl(value: unknown) {
    return typeof value === 'string' && value.trim().length > 0
        ? value.trim()
        : null;
}

function normalizeImageAlt(value: unknown) {
    return typeof value === 'string' && value.trim().length > 0
        ? value.trim()
        : null;
}

function imageMetadataFromParsed(value: unknown): ImageMetadata | null {
    if (Array.isArray(value)) {
        for (const item of value) {
            const metadata = imageMetadataFromParsed(item);
            if (metadata) {
                return metadata;
            }
        }
        return null;
    }

    if (!isRecord(value)) {
        return null;
    }

    const url = normalizeImageUrl(value.url);
    if (url) {
        return {
            url,
            alt: normalizeImageAlt(value.alt),
        };
    }

    const cover = imageMetadataFromParsed(value.cover);
    if (cover) {
        return {
            url: cover.url,
            alt: cover.alt ?? normalizeImageAlt(value.alt),
        };
    }

    return (
        imageMetadataFromParsed(value.image) ??
        imageMetadataFromParsed(value.images)
    );
}

function parseImageMetadata(value: string | null | undefined) {
    if (!value) {
        return null;
    }

    try {
        const parsed: unknown = JSON.parse(value);
        return imageMetadataFromParsed(parsed);
    } catch {
        return null;
    }
}

function isImageCandidateAttribute(attribute: EntitySearchAttribute) {
    const dataType = attribute.attributeDefinition.dataType;
    if (dataType === 'image') {
        return true;
    }

    if (!dataType.startsWith('json')) {
        return false;
    }

    const category =
        attribute.attributeDefinition.category.toLocaleLowerCase('hr-HR');
    const name = attribute.attributeDefinition.name.toLocaleLowerCase('hr-HR');
    return (
        category === 'image' ||
        category === 'images' ||
        name === 'image' ||
        name === 'images'
    );
}

function imageAttributePriority(attribute: EntitySearchAttribute) {
    const dataType = attribute.attributeDefinition.dataType;
    const category =
        attribute.attributeDefinition.category.toLocaleLowerCase('hr-HR');
    const name = attribute.attributeDefinition.name.toLocaleLowerCase('hr-HR');

    if (dataType === 'image' && category === 'image') {
        return 0;
    }
    if (dataType === 'image') {
        return 1;
    }
    if (category === 'image' || name === 'image') {
        return 2;
    }
    if (category === 'images' || name === 'images') {
        return 3;
    }
    return 4;
}

function directEntityImageMetadata(entity: EntitySearchSource) {
    const imageAttributes = entity.attributes
        .filter(isImageCandidateAttribute)
        .sort((left, right) => {
            return (
                imageAttributePriority(left) - imageAttributePriority(right) ||
                left.attributeDefinition.name.localeCompare(
                    right.attributeDefinition.name,
                    'hr',
                )
            );
        });

    for (const attribute of imageAttributes) {
        const metadata = parseImageMetadata(attribute.value);
        if (metadata) {
            return metadata;
        }
    }
    return null;
}

async function entityImageMetadata(
    entity: EntitySearchSource,
    parentPlant: EntitySearchSource | undefined,
): Promise<ImageMetadata | null> {
    const direct = directEntityImageMetadata(entity);
    if (direct) {
        if (entity.entityTypeName === 'block') {
            return {
                url: direct.url,
                alt: direct.alt ?? entityTitle(entity),
            };
        }
        return direct;
    }

    const blockImage = blockImageMetadata(entity);
    if (blockImage) {
        return blockImage;
    }

    if (entity.entityTypeName === 'plantSort') {
        return parentPlant ? directEntityImageMetadata(parentPlant) : null;
    }

    if (entity.entityTypeName === 'seed') {
        const plantSortId = attributeRefId(entity, 'information', 'plantSort');
        const plantSort = plantSortId
            ? await getEntityRaw(plantSortId)
            : undefined;
        const plantSortImage = isPublished(plantSort, 'plantSort')
            ? directEntityImageMetadata(plantSort)
            : null;
        if (plantSortImage) {
            return plantSortImage;
        }

        const plantId = attributeRefId(entity, 'information', 'plant');
        const plant = plantId ? await getEntityRaw(plantId) : undefined;
        return isPublished(plant, 'plant')
            ? directEntityImageMetadata(plant)
            : null;
    }

    return null;
}

async function entityVisualKey(entity: EntitySearchSource) {
    if (entity.entityTypeName !== 'operation') {
        return null;
    }

    const categoryId =
        attributeRefId(entity, 'attributes', 'category') ??
        attributeRefId(entity, 'attributes', 'stage');
    const category = categoryId ? await getEntityRaw(categoryId) : undefined;
    return isPublished(category)
        ? attributeValue(category, 'information', 'name')
        : null;
}

function searchVectorSql(values: EntitySearchDocumentValues) {
    return sql`
        setweight(to_tsvector('simple', ${normalizeDirectorySearchText(values.titleSearchText)}), 'A') ||
        setweight(to_tsvector('simple', ${normalizeDirectorySearchText(values.subtitleSearchText)}), 'B') ||
        setweight(to_tsvector('simple', ${normalizeDirectorySearchText(values.bodySearchText)}), 'C')
    `;
}

async function buildEntitySearchDocumentValues(
    entity: EntitySearchSource,
): Promise<EntitySearchDocumentValues | null> {
    const category = publicSearchCategoryForDirectoryEntityType(
        entity.entityTypeName,
    );
    if (!category || entity.state !== 'published') {
        return null;
    }

    const parentPlant = await getSortParent(entity);
    const publicUrl = resolveEntitySearchPublicUrl(entity, parentPlant);
    if (!publicUrl) {
        return null;
    }

    const title = entityTitle(entity);
    const summary = entitySummary(entity);
    const image = await entityImageMetadata(entity, parentPlant);
    const subtitleSearchText = compactText([
        summary,
        entity.entityType.label,
        category.label,
    ]);
    const bodySearchText = compactText(
        entity.attributes.flatMap(attributeSearchText),
    );
    const titleSearchText = highPrioritySearchText(entity);
    const searchableText = compactText([
        titleSearchText,
        subtitleSearchText,
        bodySearchText,
    ]);

    return {
        entityId: entity.id,
        entityTypeName: entity.entityTypeName,
        publicCategory: category.slug,
        publicCategoryLabel: category.label,
        publicUrl,
        title,
        summary,
        imageUrl: image?.url ?? null,
        imageAlt: image?.alt ?? null,
        searchableText,
        titleSearchText,
        subtitleSearchText,
        bodySearchText,
        state: entity.state,
        publishedAt: entity.publishedAt,
        updatedAt: entity.updatedAt,
    };
}

export async function refreshEntitySearchDocument(entityId: number) {
    const entityState = await storage().query.entities.findFirst({
        where: eq(entities.id, entityId),
        columns: {
            id: true,
            entityTypeName: true,
            state: true,
            isDeleted: true,
        },
    });

    if (
        !entityState ||
        entityState.isDeleted ||
        entityState.state !== 'published' ||
        !publicSearchCategoryForDirectoryEntityType(entityState.entityTypeName)
    ) {
        await storage()
            .delete(entitySearchDocuments)
            .where(eq(entitySearchDocuments.entityId, entityId));
        return;
    }

    const entity = await getEntityRaw(entityId);
    const values = entity
        ? await buildEntitySearchDocumentValues(entity)
        : null;

    if (!values) {
        await storage()
            .delete(entitySearchDocuments)
            .where(eq(entitySearchDocuments.entityId, entityId));
        return;
    }

    const searchVector = searchVectorSql(values);
    await storage()
        .insert(entitySearchDocuments)
        .values({
            entityId: values.entityId,
            entityTypeName: values.entityTypeName,
            publicCategory: values.publicCategory,
            publicCategoryLabel: values.publicCategoryLabel,
            title: values.title,
            summary: values.summary,
            imageUrl: values.imageUrl,
            imageAlt: values.imageAlt,
            searchableText: values.searchableText,
            state: values.state,
            publishedAt: values.publishedAt,
            updatedAt: values.updatedAt,
            indexedAt: new Date(),
            searchVector,
        })
        .onConflictDoUpdate({
            target: entitySearchDocuments.entityId,
            set: {
                entityTypeName: values.entityTypeName,
                publicCategory: values.publicCategory,
                publicCategoryLabel: values.publicCategoryLabel,
                title: values.title,
                summary: values.summary,
                imageUrl: values.imageUrl,
                imageAlt: values.imageAlt,
                searchableText: values.searchableText,
                state: values.state,
                publishedAt: values.publishedAt,
                updatedAt: values.updatedAt,
                indexedAt: new Date(),
                searchVector,
            },
        });
}

export async function refreshEntitySearchDocuments(entityIds: number[]) {
    for (const entityId of Array.from(new Set(entityIds))) {
        await refreshEntitySearchDocument(entityId);
    }
}

async function relatedEntityIdsForPublicUrl(entityTypeName: string) {
    if (entityTypeName === 'plant') {
        const rows = await storage()
            .select({ id: entities.id })
            .from(entities)
            .where(
                and(
                    eq(entities.isDeleted, false),
                    inArray(entities.entityTypeName, ['plantSort', 'seed']),
                ),
            );
        return rows.map((row) => row.id);
    }

    if (entityTypeName === 'plantSort') {
        const rows = await storage()
            .select({ id: entities.id })
            .from(entities)
            .where(
                and(
                    eq(entities.isDeleted, false),
                    eq(entities.entityTypeName, 'seed'),
                ),
            );
        return rows.map((row) => row.id);
    }

    return [];
}

export async function refreshImpactedEntitySearchDocuments(entityId: number) {
    const sourceEntityInfo = await storage().query.entities.findFirst({
        where: eq(entities.id, entityId),
        columns: {
            entityTypeName: true,
        },
    });
    const sourceEntityTypeName = sourceEntityInfo?.entityTypeName;

    const impacted = new Set<number>([entityId]);
    const relatedIds = sourceEntityTypeName
        ? await relatedEntityIdsForPublicUrl(sourceEntityTypeName)
        : [];

    if (relatedIds.length > 0) {
        const references = await storage().query.attributeValues.findMany({
            where: and(
                eq(attributeValues.isDeleted, false),
                inArray(attributeValues.entityId, relatedIds),
                inArray(attributeValues.value, [String(entityId)]),
            ),
            columns: {
                entityId: true,
            },
        });

        for (const reference of references) {
            impacted.add(reference.entityId);
        }
    }

    await refreshEntitySearchDocuments(Array.from(impacted));
    return Array.from(impacted);
}

export async function rebuildDirectorySearchIndex() {
    const publishedRows = await storage()
        .select({ id: entities.id })
        .from(entities)
        .where(
            and(eq(entities.isDeleted, false), eq(entities.state, 'published')),
        );

    const publishedIds = publishedRows.map((row) => row.id);
    if (publishedIds.length > 0) {
        await refreshEntitySearchDocuments(publishedIds);
    }

    await storage()
        .delete(entitySearchDocuments)
        .where(sql`${entitySearchDocuments.entityId} NOT IN (
            select ${entities.id} from ${entities}
            where ${entities.isDeleted} = false and ${entities.state} = 'published'
        )`);

    return {
        refreshedCount: publishedIds.length,
    };
}
export function searchDirectoryEntities(
    options: SearchDirectoryEntitiesOptions,
) {
    const query = normalizeDirectorySearchText(options.query);
    if (query.length < minSearchQueryLength) return Promise.resolve([]);
    const entityTypes = normalizeFilterValues(options.entityTypeNames).sort();
    const categories = normalizeFilterValues(options.publicCategories).sort();
    const limit = searchLimit(options.limit);
    const key = JSON.stringify([
        'directory-search',
        'v1',
        query,
        entityTypes,
        categories,
        limit,
        options.after,
        // getBlockImageUrl reads this when no catalogue image is available.
        process.env.NEXT_PUBLIC_BLOCK_IMAGE_VERSION?.trim() || null,
    ]);
    return publicReadCached(
        key,
        () =>
            readDirectorySearch(
                query,
                entityTypes,
                categories,
                limit,
                options.after,
            ),
        publicCatalogTables,
    );
}

async function readDirectorySearch(
    normalizedQuery: string,
    entityTypeFilter: string[],
    categoryFilter: string[],
    requestedLimit: number,
    after: SearchDirectoryEntitiesOptions['after'],
): Promise<DirectoryEntitySearchRow[]> {
    const exactTsQuery = sql`websearch_to_tsquery('simple', ${normalizedQuery})`;
    const prefixQueryText = searchPrefixQueryText(normalizedQuery);
    const prefixTsQuery = prefixQueryText
        ? sql`to_tsquery('simple', ${prefixQueryText})`
        : null;
    const exactRank = sql<number>`ts_rank_cd(${entitySearchDocuments.searchVector}, ${exactTsQuery})`;
    const exactMatchBoost = prefixTsQuery
        ? sql<number>`case when ${entitySearchDocuments.searchVector} @@ ${exactTsQuery} then ${exactSearchMatchBoost} else 0 end`
        : sql<number>`0`;
    const score = prefixTsQuery
        ? sql<number>`
            ${exactMatchBoost} +
            ${exactRank} +
            (ts_rank_cd(${entitySearchDocuments.searchVector}, ${prefixTsQuery}) * 0.5)
        `
        : exactRank;
    const conditions = [
        eq(entitySearchDocuments.state, 'published'),
        prefixTsQuery
            ? sql`(
                ${entitySearchDocuments.searchVector} @@ ${exactTsQuery} or
                ${entitySearchDocuments.searchVector} @@ ${prefixTsQuery}
            )`
            : sql`${entitySearchDocuments.searchVector} @@ ${exactTsQuery}`,
    ];

    if (entityTypeFilter.length > 0) {
        conditions.push(
            inArray(entitySearchDocuments.entityTypeName, entityTypeFilter),
        );
    }
    if (categoryFilter.length > 0) {
        conditions.push(
            inArray(entitySearchDocuments.publicCategory, categoryFilter),
        );
    }

    const db = storage();
    // Full-text rank is query-dependent. Rank lightweight candidates first and
    // expand the entities and their linked imagery only for the requested page.
    const candidates = await db
        .select({
            id: entitySearchDocuments.entityId,
            entityType: entitySearchDocuments.entityTypeName,
            title: entitySearchDocuments.title,
            score: score.mapWith(Number),
            alternativeNames: sql<
                Array<{ value: string | null; dataType: string }>
            >`
                coalesce((
                    select jsonb_agg(jsonb_build_object(
                        'value', case when ${attributeValues.id} is null
                            then ${attributeDefinitions.defaultValue}
                            else ${attributeValues.value} end,
                        'dataType', ${attributeDefinitions.dataType}
                    ) order by ${attributeDefinitions.order})
                    from ${attributeDefinitions}
                    left join ${attributeValues}
                        on ${attributeValues.attributeDefinitionId} = ${attributeDefinitions.id}
                        and ${attributeValues.entityId} = ${entitySearchDocuments.entityId}
                        and ${attributeValues.isDeleted} = false
                    where ${attributeDefinitions.entityTypeName} = ${entitySearchDocuments.entityTypeName}
                        and ${attributeDefinitions.category} = 'information'
                        and ${attributeDefinitions.name} = 'alternativeName'
                        and (${attributeValues.id} is not null or ${attributeDefinitions.isDeleted} = false)
                ), '[]'::jsonb)
            `,
        })
        .from(entitySearchDocuments)
        .innerJoin(
            entities,
            and(
                eq(entities.id, entitySearchDocuments.entityId),
                eq(entities.state, 'published'),
                eq(entities.isDeleted, false),
            ),
        )
        .where(and(...conditions));
    const queryTokens = searchTokens(normalizedQuery);
    const positions = candidates
        .map(({ alternativeNames, id, entityType, score, title }) => {
            const text = compactText([
                title,
                ...alternativeNames.flatMap(({ value, dataType }) =>
                    searchableValues(value, dataType),
                ),
            ]);
            const boost = highPrioritySearchBoost(
                text,
                normalizedQuery,
                queryTokens,
            );
            return { id, entityType, score: score + boost, boost };
        })
        .filter(
            (position) => !after || compareSearchPositions(position, after) > 0,
        )
        .sort(compareSearchPositions);

    const results: DirectoryEntitySearchRow[] = [];
    // A public URL can disappear between candidate selection and expansion.
    // Refill past such rows so the route can still detect the next page.
    for (
        let start = 0;
        start < positions.length && results.length < requestedLimit;
    ) {
        const batchSize = Math.min(requestedLimit - results.length, 16);
        const batch = positions.slice(start, start + batchSize);
        start += batch.length;
        const documents = await db.query.entitySearchDocuments.findMany({
            where: inArray(
                entitySearchDocuments.entityId,
                batch.map(({ id }) => id),
            ),
            columns: {
                entityId: true,
                entityTypeName: true,
                publicCategory: true,
                publicCategoryLabel: true,
                title: true,
                summary: true,
                state: true,
                publishedAt: true,
                updatedAt: true,
            },
        });
        const documentsById = new Map(
            documents.map((row) => [row.entityId, row]),
        );
        const rows = await Promise.all(
            batch.map(async (position) => {
                const row = documentsById.get(position.id);
                if (
                    row?.state !== 'published' ||
                    row.entityTypeName !== position.entityType
                )
                    return null;
                const entity = await getEntityRaw(row.entityId);
                if (!isPublished(entity, row.entityTypeName)) return null;
                const parentPlant = await getSortParent(entity);
                if (parentPlant && !isPublished(parentPlant, 'plant'))
                    return null;
                const publicUrl = resolveEntitySearchPublicUrl(
                    entity,
                    parentPlant,
                );
                if (!publicUrl) return null;
                const [image, visualKey] = await Promise.all([
                    entityImageMetadata(entity, parentPlant),
                    entityVisualKey(entity),
                ]);

                return {
                    ...row,
                    publicUrl,
                    imageUrl: image?.url ?? null,
                    imageAlt: image?.alt ?? null,
                    visualKey,
                    score: position.score,
                    position,
                };
            }),
        );
        results.push(...rows.filter((row) => row !== null));
    }
    return results;
}

function compareSearchPositions(
    a: DirectorySearchPosition,
    b: DirectorySearchPosition,
) {
    return (
        b.boost - a.boost ||
        b.score - a.score ||
        a.entityType.localeCompare(b.entityType) ||
        a.id - b.id
    );
}

export function publicSearchCategoryForEntityType(entityTypeName: string) {
    return publicSearchCategoryForDirectoryEntityType(entityTypeName);
}
