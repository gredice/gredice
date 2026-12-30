import { users } from '../schema/usersSchema';
import { userAchievementExtras } from './userAchievementProgress';
import 'server-only';
import { createHash } from 'node:crypto';
import { slugify } from '@gredice/js/slug';
import { and, asc, count, desc, eq, gt, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import {
    attributeDefinitions,
    attributeValues,
    type EntityStandardized,
    entities,
    entityRevisions,
    entityTypes,
    events,
    type SelectAttributeDefinition,
    type SelectAttributeValue,
    type SelectEntity,
    type SelectEntityRevision,
    type SelectEntityType,
    storage,
    type UpdateEntity,
} from '..';
import {
    bustCached,
    bustCachedByPrefixes,
    cacheKeys,
    directoriesCached,
} from '../cache/directoriesCached';
import { bustEntityReadModelsForMutatedTypes } from '../cache/entityReadModelInvalidation';
import type { WarmPublicContent } from '../cache/publicContentWarmup';
import { publicReadCached } from '../cache/publicReadCache';
import { publicCatalogTables } from '../cache/publicReadTables';
import { getEntityCompleteness } from '../helpers/entityCompleteness';
import {
    attributeDefinitionPath,
    generatedImageAttributeValue,
    parseGeneratedImageUrlDefaultValue,
} from '../helpers/generatedAttributeValues';
import {
    buildPlantHealthReadModels,
    isPlantHealthAffectedPlantAttributeDefinition,
    isPlantHealthIssueEntityTypeName,
    type PlantHealthReadModel,
    parsePlantHealthReferenceTargetId,
    plantHealthAffectedPlantIdsForEntity,
    plantHealthOperationIntentForAttributeDefinition,
    sanitizePlantHealthIssueFormattedEntity,
} from '../helpers/plantHealth';
import {
    buildPlantRelationshipReadModels,
    isPlantRelationshipAttributeDefinition,
} from '../helpers/plantRelationships';
import { knownEventTypes } from './events/knownEventTypes';

const entityCacheTtl = 60 * 60; // 1 hour

async function refreshEntitySearchDocumentAfterMutation(entityId: number) {
    try {
        const { refreshImpactedEntitySearchDocuments } = await import(
            './entitySearchRepo'
        );
        await refreshImpactedEntitySearchDocuments(entityId);
    } catch (error) {
        console.error('Failed to refresh entity search document', {
            entityId,
            error,
        });
    }
}

type StorageClient = ReturnType<typeof storage>;
type TransactionClient = Parameters<
    Parameters<StorageClient['transaction']>[0]
>[0];
type DatabaseClient = StorageClient | TransactionClient;
type EntityAttribute = SelectAttributeValue & {
    attributeDefinition: SelectAttributeDefinition;
};

type EntityWithAttributesAndDefinitions = SelectEntity & {
    attributes: EntityAttribute[];
    entityType: SelectEntityType & {
        attributeDefinitions: SelectAttributeDefinition[];
    };
};

export type LatestEntityRevision = Pick<
    SelectEntityRevision,
    | 'id'
    | 'entityId'
    | 'entityTypeName'
    | 'action'
    | 'actorId'
    | 'actorName'
    | 'createdAt'
>;

function tryParseAttributeJson(
    value: string,
    attributeDefinition: SelectAttributeDefinition,
) {
    try {
        return JSON.parse(value) as unknown;
    } catch (error) {
        console.error('Failed to parse entity attribute JSON value', {
            attributeDefinitionId: attributeDefinition.id,
            category: attributeDefinition.category,
            name: attributeDefinition.name,
            dataType: attributeDefinition.dataType,
            error,
        });
        return null;
    }
}

function isRangeValue(value: unknown): value is { min: number; max: number } {
    return (
        typeof value === 'object' &&
        value !== null &&
        'min' in value &&
        'max' in value &&
        typeof value.min === 'number' &&
        typeof value.max === 'number'
    );
}

function parseEntityRefId(value: string | null | undefined) {
    if (!value) {
        return null;
    }

    const trimmedValue = value.trim();
    if (!/^\d+$/.test(trimmedValue)) {
        return null;
    }

    return Number.parseInt(trimmedValue, 10);
}

async function buildEffectiveEntity(
    entity: EntityWithAttributesAndDefinitions,
    visited = new Set<number>(),
    db: DatabaseClient = storage(),
): Promise<EntityWithAttributesAndDefinitions> {
    if (visited.has(entity.id)) {
        throw new Error('Cycle detected in entity hierarchy.');
    }
    visited.add(entity.id);

    if (!entity.parentId) {
        return populateMissingAttributes(entity);
    }

    const parent = await db.query.entities.findFirst({
        where: and(
            eq(entities.id, entity.parentId),
            eq(entities.isDeleted, false),
        ),
        with: {
            attributes: {
                where: eq(attributeValues.isDeleted, false),
                with: {
                    attributeDefinition: true,
                },
            },
            entityType: {
                with: {
                    attributeDefinitions: {
                        where: eq(attributeDefinitions.isDeleted, false),
                    },
                },
            },
        },
    });

    if (!parent || parent.entityTypeName !== entity.entityTypeName) {
        return populateMissingAttributes(entity);
    }

    const parentEffective = await buildEffectiveEntity(parent, visited, db);
    const childByDefinitionId = new Map(
        entity.attributes.map((attribute) => [
            attribute.attributeDefinitionId,
            attribute,
        ]),
    );

    const inheritedAttributes = parentEffective.attributes.filter(
        (attribute) =>
            !childByDefinitionId.has(attribute.attributeDefinitionId),
    );

    return populateMissingAttributes({
        ...entity,
        attributes: [...entity.attributes, ...inheritedAttributes],
    });
}
function populateMissingAttributes(
    entity: EntityWithAttributesAndDefinitions,
): EntityWithAttributesAndDefinitions {
    // Create missing attributes that have default value based on entity type definitions
    for (const definition of entity.entityType.attributeDefinitions) {
        const hasAtleastOneAttributeValue = entity.attributes.some(
            (a) => a.attributeDefinition.id === definition.id && !a.isDeleted,
        );
        // If attribute is missing and we have default defined, create a default one
        const defaultValue = resolveAttributeDefaultValue(entity, definition);
        if (!hasAtleastOneAttributeValue && defaultValue !== null) {
            entity.attributes.push({
                entityId: entity.id,
                entityTypeName: entity.entityType.name,
                attributeDefinitionId: definition.id,
                attributeDefinition: definition,
                value: defaultValue,
                order: definition.order,
                createdAt: new Date(),
                updatedAt: new Date(),
                isDeleted: false,
                id: 0, // Placeholder ID, will be replaced by database
            });
        }
    }

    // Sort attributes by order, if order is not defined, default to 0
    entity.attributes = entity.attributes.sort((a, b) => {
        const orderA = a.attributeDefinition.order ?? 0;
        const orderB = b.attributeDefinition.order ?? 0;
        return Number(orderA) - Number(orderB);
    });

    return entity;
}

function resolveAttributeDefaultValue(
    entity: EntityWithAttributesAndDefinitions,
    definition: SelectAttributeDefinition,
) {
    if (
        typeof definition.defaultValue === 'undefined' ||
        definition.defaultValue === null
    ) {
        return null;
    }

    const generatedImageConfig = parseGeneratedImageUrlDefaultValue(
        definition.defaultValue,
    );
    if (!generatedImageConfig) {
        return definition.defaultValue;
    }

    if (definition.dataType !== 'image') {
        return null;
    }

    const sourceValue =
        entity.attributes.find(
            (attribute) =>
                !attribute.isDeleted &&
                attributeDefinitionPath(attribute.attributeDefinition) ===
                    generatedImageConfig.source,
        )?.value ?? null;

    return generatedImageAttributeValue(generatedImageConfig, sourceValue);
}

export async function getEntitiesRaw(
    entityTypeName: string,
    state?: string,
    db: DatabaseClient = storage(),
    selection?: { afterId?: number; limit?: number; ids?: number[] },
) {
    const entityRows = await db.query.entities.findMany({
        where: and(
            eq(entities.entityTypeName, entityTypeName),
            state ? eq(entities.state, state) : undefined,
            sql`${entities.isDeleted} = false`,
            selection?.ids && inArray(entities.id, selection.ids),
            selection?.afterId === undefined
                ? undefined
                : gt(entities.id, selection.afterId),
        ),
        orderBy: selection ? asc(entities.id) : desc(entities.updatedAt),
        limit: selection?.limit,
    });

    if (entityRows.length === 0) {
        return [];
    }

    const [rawAttributes, entityType] = await Promise.all([
        db.query.attributeValues.findMany({
            where: and(
                inArray(
                    attributeValues.entityId,
                    entityRows.map((entity) => entity.id),
                ),
                eq(attributeValues.isDeleted, false),
            ),
        }),
        db.query.entityTypes.findFirst({
            where: eq(entityTypes.name, entityTypeName),
            with: {
                attributeDefinitions: true,
            },
        }),
    ]);

    if (!entityType) {
        throw new Error(`Entity type ${entityTypeName} was not found.`);
    }

    const referencedDefinitionIds = [
        ...new Set(
            rawAttributes.map((attribute) => attribute.attributeDefinitionId),
        ),
    ];
    const referencedAttributeDefinitions =
        referencedDefinitionIds.length === 0
            ? []
            : await db.query.attributeDefinitions.findMany({
                  where: inArray(
                      attributeDefinitions.id,
                      referencedDefinitionIds,
                  ),
              });
    const attributeDefinitionsById = new Map(
        referencedAttributeDefinitions.map((definition) => [
            definition.id,
            definition,
        ]),
    );
    const attributesByEntityId = new Map<number, EntityAttribute[]>();
    for (const attribute of rawAttributes) {
        const attributeDefinition = attributeDefinitionsById.get(
            attribute.attributeDefinitionId,
        );
        if (!attributeDefinition) {
            throw new Error(
                `Attribute definition ${attribute.attributeDefinitionId} was not found.`,
            );
        }

        const entityAttributes =
            attributesByEntityId.get(attribute.entityId) ?? [];
        entityAttributes.push({
            ...attribute,
            attributeDefinition,
        });
        attributesByEntityId.set(attribute.entityId, entityAttributes);
    }

    const activeAttributeDefinitions = entityType.attributeDefinitions.filter(
        (definition) => !definition.isDeleted,
    );
    const rawEntities: EntityWithAttributesAndDefinitions[] = entityRows.map(
        (entity) => ({
            ...entity,
            attributes: attributesByEntityId.get(entity.id) ?? [],
            entityType: {
                ...entityType,
                attributeDefinitions: activeAttributeDefinitions,
            },
        }),
    );

    return Promise.all(
        rawEntities.map((entity) =>
            buildEffectiveEntity(entity, new Set<number>(), db),
        ),
    );
}

export type EntityDisplayLabel = {
    id: number;
    entityTypeName: string;
    label: string;
    isDeleted: boolean;
};

/**
 * Resolves display labels for entities by id, including soft-deleted ones.
 *
 * Use where a reference can outlive the entity it points at (inventory items,
 * for example) and the last known name still helps whoever reads the record.
 * Everything that should only ever see live entities keeps using
 * {@link getEntitiesRaw}.
 */
export async function getEntityDisplayLabels(
    entityIds: number[],
): Promise<EntityDisplayLabel[]> {
    const uniqueEntityIds = [...new Set(entityIds)];
    if (uniqueEntityIds.length === 0) {
        return [];
    }

    const entityRows = await storage().query.entities.findMany({
        columns: {
            id: true,
            entityTypeName: true,
            isDeleted: true,
        },
        where: inArray(entities.id, uniqueEntityIds),
    });

    if (entityRows.length === 0) {
        return [];
    }

    const [labelAttributes, entityTypeRows] = await Promise.all([
        storage()
            .select({
                entityId: attributeValues.entityId,
                name: attributeDefinitions.name,
                value: attributeValues.value,
            })
            .from(attributeValues)
            .innerJoin(
                attributeDefinitions,
                eq(
                    attributeDefinitions.id,
                    attributeValues.attributeDefinitionId,
                ),
            )
            .where(
                and(
                    inArray(
                        attributeValues.entityId,
                        entityRows.map((entity) => entity.id),
                    ),
                    eq(attributeValues.isDeleted, false),
                    eq(attributeDefinitions.category, 'information'),
                    inArray(attributeDefinitions.name, ['label', 'name']),
                ),
            ),
        storage().query.entityTypes.findMany({
            columns: {
                name: true,
                label: true,
            },
            where: inArray(entityTypes.name, [
                ...new Set(entityRows.map((entity) => entity.entityTypeName)),
            ]),
        }),
    ]);

    const namedAttributesByEntityId = new Map<
        number,
        { label?: string; name?: string }
    >();
    for (const attribute of labelAttributes) {
        if (!attribute.value) {
            continue;
        }

        const entityAttributes =
            namedAttributesByEntityId.get(attribute.entityId) ?? {};
        if (attribute.name === 'label') {
            entityAttributes.label ??= attribute.value;
        } else {
            entityAttributes.name ??= attribute.value;
        }
        namedAttributesByEntityId.set(attribute.entityId, entityAttributes);
    }

    const entityTypeLabels = new Map(
        entityTypeRows.map((entityType) => [entityType.name, entityType.label]),
    );

    return entityRows.map((entity) => {
        const namedAttributes = namedAttributesByEntityId.get(entity.id);
        const entityTypeLabel =
            entityTypeLabels.get(entity.entityTypeName) ??
            entity.entityTypeName;

        return {
            id: entity.id,
            entityTypeName: entity.entityTypeName,
            label:
                namedAttributes?.label ??
                namedAttributes?.name ??
                `${entityTypeLabel} ${entity.id}`,
            isDeleted: entity.isDeleted,
        };
    });
}

export async function getEntitiesCount(entityTypeName: string, state?: string) {
    const result = await storage()
        .select({ count: count() })
        .from(entities)
        .where(
            state
                ? and(
                      eq(entities.entityTypeName, entityTypeName),
                      eq(entities.state, state),
                      eq(entities.isDeleted, false),
                  )
                : and(
                      eq(entities.entityTypeName, entityTypeName),
                      eq(entities.isDeleted, false),
                  ),
        );
    return result[0]?.count ?? 0;
}

export async function getPublicPlantStatisticsCounts() {
    const db = storage();
    const [counts] = await db
        .select({
            plants: sql`count(*) filter (where ${entities.entityTypeName} = 'plant')`.mapWith(
                Number,
            ),
            plantSorts:
                sql`count(*) filter (where ${entities.entityTypeName} = 'plantSort')`.mapWith(
                    Number,
                ),
            plantedPlants: db.$count(
                events,
                eq(events.type, knownEventTypes.raisedBedFields.plantPlace),
            ),
        })
        .from(entities)
        .where(
            and(
                inArray(entities.entityTypeName, ['plant', 'plantSort']),
                eq(entities.state, 'published'),
                eq(entities.isDeleted, false),
            ),
        );
    if (!counts) throw new Error('Plant statistics query did not return a row');
    return [counts.plants, counts.plantSorts, counts.plantedPlants];
}

export async function getPublicPlantStatistics() {
    let hit = true;
    const [totalPlants, totalPlantSorts, totalPlantedPlants] =
        await publicReadCached('statistics:plants:v1', () => {
            hit = false;
            return getPublicPlantStatisticsCounts();
        }, ['entities', 'entity_types', 'events:plant-placements']);
    return {
        hit,
        statistics: { totalPlants, totalPlantSorts, totalPlantedPlants },
    };
}

interface EntityWithAttributesAndType extends SelectEntity {
    attributes: EntityAttribute[];
    entityType: SelectEntityType;
}
type EntityTypeCache = Map<
    string,
    Promise<ReadonlyMap<number, EntityWithAttributesAndType>>
>;

export type IncomingEntityLinkGroup = {
    entityTypeName: string;
    entityTypeLabel: string;
    entities: {
        id: number;
        displayName: string;
        linkedBy: {
            name: string;
            label: string;
        }[];
    }[];
};

async function expandEntity(
    entityRaw: EntityWithAttributesAndType | undefined,
    cache: EntityTypeCache = new Map(),
) {
    if (!entityRaw) {
        return null;
    }

    const entity: {
        id: number;
        entityType: {
            id: number;
            name: string;
            label: string;
        };
        createdAt: Date;
        updatedAt: Date;
        [key: string]: unknown;
    } = {
        id: entityRaw.id,
        entityType: {
            id: entityRaw.entityType.id,
            name: entityRaw.entityType.name,
            label: entityRaw.entityType.label,
        },
        createdAt: entityRaw.createdAt,
        updatedAt: entityRaw.updatedAt,
        slug: slugify(entityDisplayNameFromAttributes(entityRaw)),
    };
    return await expandEntityAttributes(entity, entityRaw.attributes, cache);
}

async function expandEntityAttributes<T extends Record<string, unknown>>(
    entity: T,
    attributes: (SelectAttributeValue & {
        attributeDefinition: SelectAttributeDefinition;
    })[],
    cache: EntityTypeCache = new Map(),
) {
    const expandedEntity = { ...entity };
    // Prepare all attribute expansion promises
    const attributePromises = attributes.map(async (attribute) => {
        if (
            isPlantRelationshipAttributeDefinition(
                attribute.attributeDefinition,
            )
        ) {
            return;
        }

        // Create category object if it doesn't exist
        if (
            expandedEntity[attribute.attributeDefinition.category] === undefined
        ) {
            (expandedEntity as Record<string, unknown>)[
                attribute.attributeDefinition.category
            ] = {};
        }
        const category = expandedEntity[
            attribute.attributeDefinition.category
        ] as Record<string, unknown>;
        if (attribute.attributeDefinition.multiple) {
            if (category[attribute.attributeDefinition.name] === undefined) {
                category[attribute.attributeDefinition.name] = [];
            }
            const array = category[
                attribute.attributeDefinition.name
            ] as unknown[];
            const result = await expandValue(
                attribute.value,
                attribute.attributeDefinition,
                cache,
            );
            if (result !== undefined && result !== null) {
                if (Array.isArray(result)) {
                    array.push(...result);
                } else {
                    array.push(result);
                }
            }
        } else {
            category[attribute.attributeDefinition.name] = await expandValue(
                attribute.value,
                attribute.attributeDefinition,
                cache,
            );
        }
    });
    await Promise.all(attributePromises);
    return expandedEntity;
}

function parseEntityNumber(value: string | null) {
    const trimmed = value?.trim();
    return trimmed && /^-?\d+(?:\.\d+)?$/u.test(trimmed)
        ? Number(trimmed)
        : null;
}

async function expandValue(
    value: string | null | undefined,
    attributeDefinition: SelectAttributeDefinition,
    cache: EntityTypeCache = new Map(),
) {
    if (value === null || value === undefined) {
        return null;
    }

    if (attributeDefinition.dataType.startsWith('ref:')) {
        return await resolveRef(value, attributeDefinition, cache);
    }
    if (attributeDefinition.dataType === 'number') {
        return parseEntityNumber(value) ?? Number.NaN;
    } else if (
        attributeDefinition.dataType === 'range' ||
        attributeDefinition.dataType.startsWith('range|')
    ) {
        const parsedRangeValue = tryParseAttributeJson(
            value,
            attributeDefinition,
        );
        if (isRangeValue(parsedRangeValue)) {
            return parsedRangeValue;
        }
        return null;
    } else if (attributeDefinition.dataType === 'boolean') {
        return value === 'true';
    } else if (attributeDefinition.dataType.startsWith('json')) {
        if (!value) return null;
        return tryParseAttributeJson(value, attributeDefinition);
    } else if (attributeDefinition.dataType === 'image') {
        if (!value) return null;
        const data = tryParseAttributeJson(value, attributeDefinition);
        if (!data || typeof data !== 'object') {
            return null;
        }

        let url = '';
        if ('url' in data && typeof data.url === 'string') {
            url = data.url;
        }
        return {
            url,
            // TODO: Alt, image size, etc. can be added here
        } as const;
    } else {
        return value;
    }
}

async function resolveRef(
    value: string | null,
    attributeDefinition: SelectAttributeDefinition,
    cache: EntityTypeCache = new Map(),
) {
    const refId = parseEntityRefId(value);
    if (refId === null) {
        return null;
    }

    const refEntityTypeName = attributeDefinition.dataType.split(':')[1];
    let entitiesById = cache.get(refEntityTypeName);
    if (!entitiesById) {
        entitiesById = getEntitiesRaw(refEntityTypeName, 'published').then(
            (entities) =>
                new Map(entities.map((entity) => [entity.id, entity])),
        );
        cache.set(refEntityTypeName, entitiesById);
    }
    const refEntity = (await entitiesById).get(refId);
    if (!refEntity) {
        return null;
    }

    return await expandEntityAttributes(
        { id: refEntity.id },
        refEntity.attributes,
        cache,
    );
}

function applyPlantRelationshipReadModel<T>(
    entities: T[],
    rawEntities: EntityWithAttributesAndType[],
) {
    const relationshipsByEntityId =
        buildPlantRelationshipReadModels(rawEntities);
    return entities.map((entity) => {
        if (
            !entity ||
            typeof entity !== 'object' ||
            !('id' in entity) ||
            typeof entity.id !== 'number'
        ) {
            return entity;
        }

        const relationships = relationshipsByEntityId.get(entity.id);
        if (!relationships) {
            return entity;
        }

        return {
            ...entity,
            relationships,
        };
    }) as T[];
}

async function applyPlantSortRelationships<T>(
    formattedEntities: T[],
    rawEntities: EntityWithAttributesAndType[],
    cache: EntityTypeCache,
) {
    // resolveRef loads the entire published catalogue in this expansion.
    // Sorts with only direct relationship links can skip reference expansion.
    const plants = cache.get('plant');
    const plantEntities = plants
        ? (await plants).values()
        : await getEntitiesRaw('plant', 'published');
    return applyPlantRelationshipReadModel(formattedEntities, [
        ...rawEntities,
        ...plantEntities,
    ]);
}

function applyPlantHealthReadModel<T>(
    entities: T[],
    rawEntities: EntityWithAttributesAndType[],
    healthByPlantId: Map<number, PlantHealthReadModel>,
) {
    return entities.map((entity) => {
        if (
            !entity ||
            typeof entity !== 'object' ||
            !('id' in entity) ||
            typeof entity.id !== 'number'
        ) {
            return entity;
        }

        const rawEntity = rawEntities.find(
            (candidate) => candidate.id === entity.id,
        );
        if (!rawEntity) {
            return entity;
        }

        const health = healthByPlantId.get(rawEntity.id);
        if (!health) {
            return entity;
        }

        return {
            ...entity,
            health,
        };
    }) as T[];
}

async function buildPlantHealthReadModelForPublishedPlants(
    plantEntities: EntityWithAttributesAndType[],
) {
    const [diseases, pests, operations] = await Promise.all([
        getEntitiesRaw('plantDisease', 'published') as Promise<
            EntityWithAttributesAndType[]
        >,
        getEntitiesRaw('plantPest', 'published') as Promise<
            EntityWithAttributesAndType[]
        >,
        getEntitiesRaw('operation', 'published') as Promise<
            EntityWithAttributesAndType[]
        >,
    ]);

    return buildPlantHealthReadModels({
        plants: plantEntities,
        diseases,
        pests,
        operations,
    });
}

function applyPlantHealthIssueFormatting<T>(entityTypeName: string, entity: T) {
    if (!isPlantHealthIssueEntityTypeName(entityTypeName)) {
        return entity;
    }

    return sanitizePlantHealthIssueFormattedEntity(entity);
}

async function assertPlantHealthIssueReferencesCanPublish(entity: {
    entityTypeName: string;
    attributes: {
        attributeDefinitionId: number;
        value: string | null;
    }[];
    entityType: {
        attributeDefinitions: SelectAttributeDefinition[];
    };
}) {
    if (!isPlantHealthIssueEntityTypeName(entity.entityTypeName)) {
        return;
    }

    const definitionById = new Map(
        entity.entityType.attributeDefinitions.map((definition) => [
            definition.id,
            definition,
        ]),
    );
    const targetIdsByType = new Map<string, Set<number>>();
    const duplicateKeys = new Set<string>();
    const seenKeys = new Set<string>();
    const invalidLabels: string[] = [];

    for (const attribute of entity.attributes) {
        const definition = definitionById.get(attribute.attributeDefinitionId);
        if (!definition) {
            continue;
        }

        let targetType: 'plant' | 'operation' | null = null;
        if (isPlantHealthAffectedPlantAttributeDefinition(definition)) {
            targetType = 'plant';
        } else if (
            plantHealthOperationIntentForAttributeDefinition(definition)
        ) {
            targetType = 'operation';
        }
        if (!targetType) {
            continue;
        }

        const targetId = parsePlantHealthReferenceTargetId(attribute.value);
        if (!targetId) {
            invalidLabels.push(definition.label);
            continue;
        }

        const duplicateKey = `${definition.id}:${targetId}`;
        if (seenKeys.has(duplicateKey)) {
            duplicateKeys.add(duplicateKey);
        }
        seenKeys.add(duplicateKey);

        const targetIds = targetIdsByType.get(targetType) ?? new Set<number>();
        targetIds.add(targetId);
        targetIdsByType.set(targetType, targetIds);
    }

    const missingTargets: string[] = [];
    for (const [targetType, targetIds] of targetIdsByType) {
        const ids = Array.from(targetIds);
        if (ids.length === 0) {
            continue;
        }

        const publishedTargets = await storage().query.entities.findMany({
            where: and(
                inArray(entities.id, ids),
                eq(entities.entityTypeName, targetType),
                eq(entities.state, 'published'),
                eq(entities.isDeleted, false),
            ),
        });
        const publishedTargetIds = new Set(
            publishedTargets.map((target) => target.id),
        );
        for (const targetId of ids) {
            if (!publishedTargetIds.has(targetId)) {
                missingTargets.push(`${targetType}#${targetId}`);
            }
        }
    }

    const errors = [
        duplicateKeys.size > 0
            ? 'Remove duplicate affected plant or operation references.'
            : null,
        invalidLabels.length > 0
            ? `Fix invalid references in: ${Array.from(new Set(invalidLabels)).join(', ')}.`
            : null,
        missingTargets.length > 0
            ? `Publish or remove missing references: ${missingTargets.join(', ')}.`
            : null,
    ].filter((message): message is string => Boolean(message));

    if (errors.length > 0) {
        throw new Error(
            `Plant health issue is not ready for publishing. ${errors.join(' ')}`,
        );
    }
}

export async function getEntitiesFormatted<T>(entityTypeName: string) {
    const read = async () => {
        const cache: EntityTypeCache = new Map();
        const entities = (await getEntitiesRaw(
            entityTypeName,
            'published',
        )) as EntityWithAttributesAndType[];
        const formattedEntities = (await Promise.all(
            entities.map((e) => expandEntity(e, cache)),
        )) as T[];
        if (entityTypeName === 'plant') {
            const withRelationships = applyPlantRelationshipReadModel(
                formattedEntities,
                entities,
            );
            const plantHealthReadModel =
                await buildPlantHealthReadModelForPublishedPlants(entities);
            return applyPlantHealthReadModel(
                withRelationships,
                entities,
                plantHealthReadModel,
            );
        }
        if (entityTypeName === 'plantSort') {
            return applyPlantSortRelationships(
                formattedEntities,
                entities,
                cache,
            );
        }
        return formattedEntities.map((entity) =>
            applyPlantHealthIssueFormatting(entityTypeName, entity),
        );
    };
    return publicReadCached(
        cacheKeys.entityTypeName(entityTypeName),
        read,
        publicCatalogTables,
        86_400,
        () =>
            directoriesCached(
                cacheKeys.entityTypeName(entityTypeName),
                read,
                entityCacheTtl,
            ),
    );
}

const directoryEntityId = z.int32().positive();
const visualIds = z.array(directoryEntityId);
// Even 100 rows with three fully JSON-escaped labels fit in the 512 KiB
// envelope. Longer labels are still returned by the live read.
const visualLabel = z.string().max(256).nullable();
const visualRows = z.array(
    z.strictObject({
        id: directoryEntityId,
        name: visualLabel,
        plantName: visualLabel,
        latinName: visualLabel,
        seedingDistance: z.number().nullable(),
        germinationWindowMax: z.number().nullable(),
        growthWindowMax: z.number().nullable(),
    }),
);

function validatedVisuals(value: unknown, ids: number[]) {
    if (!Array.isArray(value) || value.length !== ids.length) return null;
    const parsed = visualRows.safeParse(value);
    return parsed.success && parsed.data.every((row, i) => row.id === ids[i])
        ? parsed.data
        : null;
}

/** Read the effective CMS fields used to render plants, without expanding unrelated references. */
export async function getPublishedPlantSortVisuals(ids: number[]) {
    if (!ids.length || ids.length > 100 || !visualIds.safeParse(ids).success)
        return [];
    const orderedIds = [...new Set(ids)].sort((a, b) => a - b);
    const digest = createHash('sha256')
        .update(orderedIds.join(','))
        .digest('hex');
    // Both the sorts and referenced plants (including inherited values and
    // defaults) follow the catalog revisions. Never fill keys for arbitrary
    // missing or unpublished IDs, even when mixed with published varieties.
    let live: z.infer<typeof visualRows> | undefined;
    const cached = await publicReadCached(
        `published-plant-sort-visuals:v1:${digest}`,
        async () => {
            live = await readPublishedPlantSortVisuals(orderedIds);
            return validatedVisuals(live, orderedIds);
        },
        publicCatalogTables,
    );
    return (
        live ??
        validatedVisuals(cached, orderedIds) ??
        readPublishedPlantSortVisuals(orderedIds)
    );
}

async function readPublishedPlantSortVisuals(ids: number[]) {
    const sorts = await getEntitiesRaw('plantSort', 'published', storage(), {
        ids,
    });
    const referencedPlants = sorts.map((sort) => ({
        id: sort.id,
        name: visualAttribute(sort, 'information', 'name'),
        plantId:
            directoryEntityId.safeParse(
                parseEntityRefId(visualAttribute(sort, 'information', 'plant')),
            ).data ?? null,
    }));
    const plantIds = [
        ...new Set(
            referencedPlants.flatMap(({ plantId }) =>
                plantId === null ? [] : [plantId],
            ),
        ),
    ];
    const plants = plantIds.length
        ? await getEntitiesRaw('plant', 'published', storage(), {
              ids: plantIds,
          })
        : [];
    const plantsById = new Map(plants.map((plant) => [plant.id, plant]));
    return referencedPlants.map(({ id, name, plantId }) => {
        const plant = plantId === null ? undefined : plantsById.get(plantId);
        return {
            id,
            name,
            plantName: visualAttribute(plant, 'information', 'name'),
            latinName: visualAttribute(plant, 'information', 'latinName'),
            seedingDistance: parseEntityNumber(
                visualAttribute(plant, 'attributes', 'seedingDistance'),
            ),
            germinationWindowMax: parseEntityNumber(
                visualAttribute(plant, 'attributes', 'germinationWindowMax'),
            ),
            growthWindowMax: parseEntityNumber(
                visualAttribute(plant, 'attributes', 'growthWindowMax'),
            ),
        };
    });
}

function visualAttribute(
    entity: EntityWithAttributesAndDefinitions | undefined,
    category: string,
    name: string,
) {
    return (
        entity?.attributes.findLast(
            ({ attributeDefinition }) =>
                attributeDefinition.category === category &&
                attributeDefinition.name === name,
        )?.value ?? null
    );
}

function directoryPage(
    entityTypeName: string,
    { afterId, limit }: { afterId?: number; limit: number },
) {
    // Snapshot only the selection represented by the key. An absent cursor
    // must not collide with a non-finite ID serialized as null.
    const selection =
        afterId === undefined
            ? [entityTypeName, limit]
            : [entityTypeName, limit, afterId];
    return {
        key: `directory-page:v1:${JSON.stringify(selection)}`,
        read: () =>
            readPublishedEntitiesFormattedPage(entityTypeName, {
                afterId,
                limit,
            }),
    };
}

export async function getPublishedEntitiesFormattedPage(
    entityTypeName: string,
    page: { afterId?: number; limit: number },
) {
    const { key, read } = directoryPage(entityTypeName, page);
    return publicReadCached(key, read, publicCatalogTables);
}

export async function warmPublishedDirectoryPages(warm: WarmPublicContent) {
    // Garden requests 100 entries and the API reads one lookahead row.
    // Plant and sort pages additionally expand whole related catalogues.
    for (const type of ['block', 'operation']) {
        const { key, read } = directoryPage(type, { limit: 101 });
        await warm(key, read, publicCatalogTables);
    }
}

async function readPublishedEntitiesFormattedPage(
    entityTypeName: string,
    page: { afterId?: number; limit: number },
) {
    const entities = await getEntitiesRaw(
        entityTypeName,
        'published',
        storage(),
        page,
    );
    if (entities.length === 0) return [];

    const cache: EntityTypeCache = new Map();
    const formatted = (
        await Promise.all(entities.map((entity) => expandEntity(entity, cache)))
    ).filter((entity) => entity !== null);
    if (entityTypeName === 'plant') {
        // Companion and antagonist links are reciprocal across all published
        // plants, including sources and targets outside the current page.
        const allPlants = await getEntitiesRaw('plant', 'published');
        const withRelationships = applyPlantRelationshipReadModel(
            formatted,
            allPlants,
        );
        const health =
            await buildPlantHealthReadModelForPublishedPlants(entities);
        return applyPlantHealthReadModel(withRelationships, entities, health);
    }
    if (entityTypeName === 'plantSort') {
        return applyPlantSortRelationships(formatted, entities, cache);
    }
    return formatted.map((entity) =>
        applyPlantHealthIssueFormatting(entityTypeName, entity),
    );
}

export function getEntityFormatted<T>(id: number) {
    return directoriesCached(
        cacheKeys.entity(id),
        async () => formatSingleEntity<T>(await getEntityRaw(id)),
        entityCacheTtl,
    );
}

export async function getPublishedEntityFormatted<
    T extends Pick<EntityStandardized, 'id' | 'entityType'>,
>(id: number, entityTypeName: string) {
    if (!directoryEntityId.safeParse(id).success) return null;
    const matches = (detail: T) =>
        detail.id === id && detail.entityType?.name === entityTypeName;
    const read = async () => {
        const entity = await getEntityRaw(id);
        if (
            entity?.state !== 'published' ||
            entity.entityTypeName !== entityTypeName ||
            entity.entityType.isDeleted
        )
            return null;
        const detail = await formatSingleEntity<T>(entity);
        return matches(detail) ? detail : null;
    };
    const detail = await publicReadCached(
        `directory-entity:v1:${JSON.stringify([entityTypeName, id])}`,
        read,
        publicCatalogTables,
    );
    // Never serve another entity from a decodable but mismatched payload.
    if (detail && !matches(detail)) return read();
    return detail;
}

async function formatSingleEntity<T>(
    entity: Awaited<ReturnType<typeof getEntityRaw>>,
) {
    const cache: EntityTypeCache = new Map();
    const formattedEntity = (await expandEntity(entity, cache)) as T;
    if (entity?.entityTypeName !== 'plant') {
        if (entity?.entityTypeName === 'plantSort') {
            const [sort] = await applyPlantSortRelationships(
                [formattedEntity],
                [entity],
                cache,
            );
            return sort;
        }
        return applyPlantHealthIssueFormatting(
            entity?.entityTypeName ?? '',
            formattedEntity,
        );
    }

    const plantEntities = (await getEntitiesRaw(
        'plant',
        'published',
    )) as EntityWithAttributesAndType[];
    const withRelationships = applyPlantRelationshipReadModel(
        [formattedEntity],
        plantEntities,
    );
    const plantHealthReadModel =
        await buildPlantHealthReadModelForPublishedPlants(plantEntities);
    return applyPlantHealthReadModel(
        withRelationships,
        plantEntities,
        plantHealthReadModel,
    )[0];
}

export async function getEntityRaw(id: number, db: DatabaseClient = storage()) {
    const entity = await db.query.entities.findFirst({
        where: and(eq(entities.id, id), eq(entities.isDeleted, false)),
        with: {
            attributes: {
                where: eq(attributeValues.isDeleted, false),
                with: {
                    attributeDefinition: true,
                },
            },
            entityType: {
                with: {
                    attributeDefinitions: {
                        where: eq(attributeDefinitions.isDeleted, false),
                    },
                },
            },
        },
    });
    if (!entity) {
        return undefined;
    }
    return populateMissingAttributes(entity);
}

function entityNameFromAttributes(
    entity: SelectEntity & {
        attributes: (SelectAttributeValue & {
            attributeDefinition: SelectAttributeDefinition;
        })[];
    },
) {
    return (
        entity.attributes.find(
            (a) =>
                a.attributeDefinition.category === 'information' &&
                a.attributeDefinition.name === 'name',
        )?.value ?? null
    );
}

function entityDisplayNameFromAttributes(
    entity: SelectEntity & {
        entityType: SelectEntityType;
        attributes: (SelectAttributeValue & {
            attributeDefinition: SelectAttributeDefinition;
        })[];
    },
) {
    const label = entity.attributes.find(
        (a) =>
            a.attributeDefinition.category === 'information' &&
            a.attributeDefinition.name === 'label',
    )?.value;
    const name = entityNameFromAttributes(entity);
    return label ?? name ?? `${entity.entityType.label} ${entity.id}`;
}

export async function getEntityIncomingLinks(
    entityId: number,
    sourceEntity?: NonNullable<Awaited<ReturnType<typeof getEntityRaw>>>,
): Promise<IncomingEntityLinkGroup[]> {
    const entity = sourceEntity ?? (await getEntityRaw(entityId));
    if (!entity) {
        return [];
    }

    const refDefinitions = await storage().query.attributeDefinitions.findMany({
        where: and(
            eq(attributeDefinitions.isDeleted, false),
            eq(attributeDefinitions.dataType, `ref:${entity.entityTypeName}`),
        ),
    });
    if (refDefinitions.length === 0) {
        return [];
    }

    const definitionById = new Map(refDefinitions.map((d) => [d.id, d]));
    const definitionIds = refDefinitions.map((d) => d.id);
    const linkAttributeValues = await storage().query.attributeValues.findMany({
        where: and(
            inArray(attributeValues.attributeDefinitionId, definitionIds),
            eq(attributeValues.isDeleted, false),
            eq(attributeValues.value, String(entityId)),
        ),
    });

    const entityToDefinitionIds = new Map<number, Set<number>>();
    for (const attributeValue of linkAttributeValues) {
        if (attributeValue.entityId === entityId) {
            continue;
        }
        const definition = definitionById.get(
            attributeValue.attributeDefinitionId,
        );
        if (!definition) {
            continue;
        }

        const definitionIdsByEntity =
            entityToDefinitionIds.get(attributeValue.entityId) ?? new Set();
        definitionIdsByEntity.add(definition.id);
        entityToDefinitionIds.set(
            attributeValue.entityId,
            definitionIdsByEntity,
        );
    }

    const sourceEntityIds = Array.from(entityToDefinitionIds.keys());
    if (sourceEntityIds.length === 0) {
        return [];
    }

    const sourceEntities = await storage().query.entities.findMany({
        where: and(
            inArray(entities.id, sourceEntityIds),
            eq(entities.isDeleted, false),
        ),
        with: {
            attributes: {
                where: eq(attributeValues.isDeleted, false),
                with: {
                    attributeDefinition: true,
                },
            },
            entityType: true,
        },
    });

    const grouped = new Map<string, IncomingEntityLinkGroup>();
    for (const sourceEntity of sourceEntities) {
        const linkedByIds = entityToDefinitionIds.get(sourceEntity.id);
        if (!linkedByIds) {
            continue;
        }

        const linkedBy = Array.from(linkedByIds)
            .map((definitionId) => definitionById.get(definitionId))
            .filter((definition): definition is SelectAttributeDefinition =>
                Boolean(definition),
            )
            .map((definition) => ({
                name: definition.name,
                label: definition.label,
            }))
            .sort((a, b) => a.label.localeCompare(b.label));

        const group = grouped.get(sourceEntity.entityTypeName) ?? {
            entityTypeName: sourceEntity.entityTypeName,
            entityTypeLabel: sourceEntity.entityType.label,
            entities: [],
        };
        group.entities.push({
            id: sourceEntity.id,
            displayName: entityDisplayNameFromAttributes(sourceEntity),
            linkedBy,
        });
        grouped.set(sourceEntity.entityTypeName, group);
    }

    return Array.from(grouped.values())
        .map((group) => ({
            ...group,
            entities: group.entities.sort((a, b) =>
                a.displayName.localeCompare(b.displayName),
            ),
        }))
        .sort((a, b) => a.entityTypeLabel.localeCompare(b.entityTypeLabel));
}

export async function createEntity(
    entityTypeName: string,
    actor?: { id?: string; name?: string },
) {
    const result = await storage()
        .insert(entities)
        .values({ entityTypeName })
        .returning({ id: entities.id });
    const entityId = result[0].id;
    await Promise.all([
        storage().insert(entityRevisions).values({
            entityId,
            entityTypeName,
            action: 'entity.created',
            actorId: actor?.id,
            actorName: actor?.name,
        }),
        bustEntityReadModelsForMutatedTypes([entityTypeName]),
        bustCachedByPrefixes(['dashboard:admin:']),
    ]);
    return entityId;
}

export async function duplicateEntity(id: number) {
    const entity = await getEntityRaw(id);
    if (!entity) {
        throw new Error(`Entity with id ${id} not found`);
    }

    const newEntityId = await createEntity(entity.entityTypeName);
    const newAttributes = entity.attributes.map((attr) => ({
        entityId: newEntityId,
        entityTypeName: entity.entityTypeName,
        attributeDefinitionId: attr.attributeDefinition.id,
        value: attr.value,
        order: attr.order,
    }));

    await storage().insert(attributeValues).values(newAttributes);
    await Promise.all([
        bustEntityReadModelsForMutatedTypes([entity.entityTypeName]),
        bustCached(cacheKeys.entity(newEntityId)),
        bustCachedByPrefixes(['dashboard:admin:']),
    ]);

    return newEntityId;
}

export async function updateEntity(
    entity: UpdateEntity,
    actor?: { id?: string; name?: string },
) {
    const previousEntity = await storage().query.entities.findFirst({
        where: eq(entities.id, entity.id),
    });
    if (!previousEntity) {
        throw new Error(`Entity with id ${entity.id} not found`);
    }

    const nextParentId =
        typeof entity.parentId === 'undefined'
            ? previousEntity.parentId
            : entity.parentId;
    const nextEntityTypeName =
        entity.entityTypeName ?? previousEntity.entityTypeName;

    if (
        typeof entity.parentId !== 'undefined' ||
        typeof entity.entityTypeName !== 'undefined'
    ) {
        if (nextParentId === entity.id) {
            throw new Error('Entity cannot be its own parent.');
        }
        if (nextParentId !== null) {
            const parentEntity = await storage().query.entities.findFirst({
                where: and(
                    eq(entities.id, nextParentId),
                    eq(entities.isDeleted, false),
                ),
            });
            if (!parentEntity) {
                throw new Error(`Parent entity ${nextParentId} was not found.`);
            }
            if (parentEntity.entityTypeName !== nextEntityTypeName) {
                throw new Error(
                    'Parent entity must have the same entity type as the child.',
                );
            }

            let cursor = parentEntity;
            const visited = new Set<number>([entity.id]);
            while (cursor.parentId !== null) {
                if (visited.has(cursor.id)) {
                    throw new Error('Cycle detected in entity hierarchy.');
                }
                visited.add(cursor.id);
                const nextParent = await storage().query.entities.findFirst({
                    where: and(
                        eq(entities.id, cursor.parentId),
                        eq(entities.isDeleted, false),
                    ),
                });
                if (!nextParent) {
                    break;
                }
                cursor = nextParent;
            }
        }
    }

    const updateData = {
        ...entity,
    };

    if (updateData.state === 'published') {
        const entityForValidation = await storage().query.entities.findFirst({
            where: and(
                eq(entities.id, entity.id),
                eq(entities.isDeleted, false),
            ),
            with: {
                attributes: {
                    where: eq(attributeValues.isDeleted, false),
                },
                entityType: {
                    with: {
                        attributeDefinitions: {
                            where: eq(attributeDefinitions.isDeleted, false),
                        },
                    },
                },
            },
        });

        if (!entityForValidation) {
            throw new Error(`Entity with id ${entity.id} not found.`);
        }

        const completeness = getEntityCompleteness(
            entityForValidation,
            entityForValidation.entityType.attributeDefinitions,
        );
        if (!completeness.isComplete) {
            const missingFields = completeness.missingRequiredDefinitions
                .map((definition) => definition.label)
                .join(', ');
            throw new Error(
                `Entity is not ready for publishing. Fill required fields: ${missingFields}.`,
            );
        }

        await assertPlantHealthIssueReferencesCanPublish(entityForValidation);

        updateData.publishedAt = new Date();
    }

    const previousPlantHealthTargetIds = isPlantHealthIssueEntityTypeName(
        previousEntity.entityTypeName,
    )
        ? plantHealthAffectedPlantIdsForEntity(await getEntityRaw(entity.id))
        : [];

    await Promise.all([
        storage()
            .insert(entityRevisions)
            .values({
                entityId: entity.id,
                entityTypeName: nextEntityTypeName,
                action:
                    previousEntity.state !== updateData.state
                        ? 'entity.state_changed'
                        : 'entity.updated',
                actorId: actor?.id,
                actorName: actor?.name,
                previousState: previousEntity.state,
                nextState: updateData.state ?? previousEntity.state,
            }),
        storage()
            .update(entities)
            .set(updateData)
            .where(eq(entities.id, entity.id)),
    ]);

    await Promise.all([
        bustCached(cacheKeys.entity(entity.id)),
        bustEntityReadModelsForMutatedTypes([
            previousEntity.entityTypeName,
            nextEntityTypeName,
        ]),
        isPlantHealthIssueEntityTypeName(previousEntity.entityTypeName) ||
        isPlantHealthIssueEntityTypeName(nextEntityTypeName)
            ? Promise.all(
                  previousPlantHealthTargetIds.map((plantId) =>
                      bustCached(cacheKeys.entity(plantId)),
                  ),
              )
            : undefined,
        bustCachedByPrefixes(['dashboard:admin:']),
    ]);

    await refreshEntitySearchDocumentAfterMutation(entity.id);
}

export async function deleteEntity(
    id: number,
    actor?: { id?: string; name?: string },
) {
    const entity = await getEntityRaw(id);
    if (!entity) {
        throw new Error(`Entity with id ${id} not found`);
    }

    const plantHealthTargetIds = isPlantHealthIssueEntityTypeName(
        entity.entityTypeName,
    )
        ? plantHealthAffectedPlantIdsForEntity(entity)
        : [];

    await Promise.all([
        storage().insert(entityRevisions).values({
            entityId: id,
            entityTypeName: entity.entityTypeName,
            action: 'entity.deleted',
            actorId: actor?.id,
            actorName: actor?.name,
            previousState: entity.state,
            nextState: entity.state,
        }),
        storage()
            .update(entities)
            .set({ isDeleted: true })
            .where(eq(entities.id, id)),
    ]);

    await Promise.all([
        bustCached(cacheKeys.entity(id)),
        bustEntityReadModelsForMutatedTypes([entity.entityTypeName]),
        isPlantHealthIssueEntityTypeName(entity.entityTypeName)
            ? Promise.all(
                  plantHealthTargetIds.map((plantId) =>
                      bustCached(cacheKeys.entity(plantId)),
                  ),
              )
            : undefined,
        bustCachedByPrefixes(['dashboard:admin:']),
    ]);

    await refreshEntitySearchDocumentAfterMutation(id);
}

export async function getEntityRevisions(entityId: number) {
    const revisions = await storage().query.entityRevisions.findMany({
        where: eq(entityRevisions.entityId, entityId),
        orderBy: (revisions, { desc }) => [
            desc(revisions.createdAt),
            desc(revisions.id),
        ],
    });
    const actorIds = [
        ...new Set(
            revisions.flatMap((revision) =>
                revision.actorId ? [revision.actorId] : [],
            ),
        ),
    ];
    const actors = actorIds.length
        ? await storage().query.users.findMany({
              columns: { id: true },
              extras: userAchievementExtras,
              where: inArray(users.id, actorIds),
          })
        : [];
    const counts = new Map(
        actors.map((actor) => [actor.id, actor.achievementCount]),
    );
    return revisions.map((revision) => ({
        ...revision,
        actorAchievementCount: revision.actorId
            ? counts.get(revision.actorId)
            : undefined,
    }));
}

export async function getLatestEntityRevisions(
    limit = 100,
): Promise<LatestEntityRevision[]> {
    return storage().query.entityRevisions.findMany({
        columns: {
            id: true,
            entityId: true,
            entityTypeName: true,
            action: true,
            actorId: true,
            actorName: true,
            createdAt: true,
        },
        orderBy: (revisions, { desc }) => [
            desc(revisions.createdAt),
            desc(revisions.id),
        ],
        limit,
    });
}
