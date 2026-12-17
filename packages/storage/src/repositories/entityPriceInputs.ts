import 'server-only';
import { and, desc, eq, inArray, lte, or, sql } from 'drizzle-orm';
import { storage } from '..';
import {
    attributeDefinitions,
    attributeValues,
    entities,
    entityRevisions,
} from '../schema';
import type { EntityPriceHistoryRequest } from './entityPriceHistoryRepo';

export function readPriceInputs(
    requests: ReadonlyArray<EntityPriceHistoryRequest>,
    end: Date,
) {
    const entityIds = [...new Set(requests.map((request) => request.entityId))];
    const categories = [...new Set(requests.map((r) => r.attributeCategory))];
    const names = [...new Set(requests.map((r) => r.attributeName))];
    return Promise.all([
        storage()
            .select({
                entityId: attributeValues.entityId,
                definitionId: attributeDefinitions.id,
                entityTypeName: attributeDefinitions.entityTypeName,
                category: attributeDefinitions.category,
                name: attributeDefinitions.name,
                value: attributeValues.value,
                createdAt: attributeValues.createdAt,
                updatedAt: attributeValues.updatedAt,
            })
            .from(attributeValues)
            .innerJoin(
                attributeDefinitions,
                eq(
                    attributeValues.attributeDefinitionId,
                    attributeDefinitions.id,
                ),
            )
            .where(
                and(
                    inArray(attributeValues.entityId, entityIds),
                    inArray(attributeDefinitions.category, categories),
                    inArray(attributeDefinitions.name, names),
                    eq(attributeValues.isDeleted, false),
                    eq(attributeDefinitions.isDeleted, false),
                ),
            ),
        storage()
            .select({
                entityId: entityRevisions.entityId,
                definitionId: entityRevisions.attributeDefinitionId,
                category: attributeDefinitions.category,
                name: attributeDefinitions.name,
                action: entityRevisions.action,
                previousValue: sql<
                    string | null
                >`case when ${entityRevisions.attributeDefinitionId} is not null then ${entityRevisions.previousValue} end`,
                nextValue: sql<
                    string | null
                >`case when ${entityRevisions.attributeDefinitionId} is not null then ${entityRevisions.nextValue} end`,
                previousState: entityRevisions.previousState,
                nextState: entityRevisions.nextState,
                createdAt: entityRevisions.createdAt,
            })
            .from(entityRevisions)
            .leftJoin(
                attributeDefinitions,
                eq(
                    entityRevisions.attributeDefinitionId,
                    attributeDefinitions.id,
                ),
            )
            .where(
                and(
                    inArray(entityRevisions.entityId, entityIds),
                    lte(entityRevisions.createdAt, end),
                    or(
                        inArray(entityRevisions.action, [
                            'entity.state_changed',
                            'entity.updated',
                        ]),
                        and(
                            inArray(attributeDefinitions.category, categories),
                            inArray(attributeDefinitions.name, names),
                        ),
                    ),
                ),
            )
            .orderBy(desc(entityRevisions.createdAt), desc(entityRevisions.id)),
        storage()
            .select({
                id: entities.id,
                entityTypeName: entities.entityTypeName,
                isDeleted: entities.isDeleted,
                createdAt: entities.createdAt,
                updatedAt: entities.updatedAt,
                publishedAt: entities.publishedAt,
                state: entities.state,
            })
            .from(entities)
            .where(inArray(entities.id, entityIds)),
    ]);
}

export function indexPriceInputs([values, revisions, entityRows]: Awaited<
    ReturnType<typeof readPriceInputs>
>) {
    const entitiesById = new Map(entityRows.map((row) => [row.id, row]));
    const valuesByEntity = Map.groupBy(values, (row) => row.entityId);
    // Grouping preserves the query's createdAt DESC, id DESC tie-break.
    const revisionsByEntity = Map.groupBy(revisions, (row) => row.entityId);
    return (request: EntityPriceHistoryRequest) => {
        const entity = entitiesById.get(request.entityId);
        const matchingValues = (
            valuesByEntity.get(request.entityId) ?? []
        ).filter(
            (row) =>
                row.entityTypeName === request.entityTypeName &&
                row.category === request.attributeCategory &&
                row.name === request.attributeName,
        );
        const value = matchingValues[0];
        const entityHistory = revisionsByEntity.get(request.entityId) ?? [];
        const referenceHistory = entityHistory.filter(
            (row) =>
                ['entity.state_changed', 'entity.updated'].includes(
                    row.action,
                ) ||
                (row.category === request.attributeCategory &&
                    row.name === request.attributeName &&
                    (!value || row.definitionId === value.definitionId)),
        );
        return {
            entity,
            revisions: entityHistory,
            referenceAt(now: Date) {
                // Multiple prices under one attribute are ambiguous, not evidence.
                if (!entity || matchingValues.length > 1) return null;
                return {
                    now,
                    entity,
                    value,
                    revisions: referenceHistory.filter(
                        (row) => row.createdAt <= now,
                    ),
                };
            },
        };
    };
}
