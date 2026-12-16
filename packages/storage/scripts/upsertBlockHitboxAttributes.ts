import { and, eq, inArray } from 'drizzle-orm';
import {
    bustCached,
    bustCachedByPrefixes,
    cacheKeys,
} from '../src/cache/directoriesCached';
import {
    attributeDefinitions,
    attributeValues,
    entities,
    entityRevisions,
} from '../src/schema/cmsSchema';
import { closeStorage, storage } from '../src/storage';
import {
    blockHitboxes,
    blockVisualHeights,
    type HitboxSize,
} from './lib/blockSizes';

const actor = {
    id: 'codex',
    name: 'Codex',
};

const hitboxDefinitionSpecs = [
    {
        name: 'hitboxWidth',
        label: 'Širina hitboxa',
        description:
            'Širina nevidljive zone za odabir i povlačenje bloka u vrtu.',
        defaultValue: '1',
        value: (hitbox: HitboxSize) => hitbox.width,
    },
    {
        name: 'hitboxHeight',
        label: 'Visina hitboxa',
        description:
            'Visina nevidljive zone za odabir i povlačenje bloka u vrtu.',
        defaultValue: null,
        value: (hitbox: HitboxSize) => hitbox.height,
    },
    {
        name: 'hitboxDepth',
        label: 'Dubina hitboxa',
        description:
            'Dubina nevidljive zone za odabir i povlačenje bloka u vrtu.',
        defaultValue: '1',
        value: (hitbox: HitboxSize) => hitbox.depth,
    },
] as const;

const placeableOnWaterDefinitionSpec = {
    name: 'placeableOnWater',
    label: 'Postavljanje na vodu',
    description: 'Dopušta postavljanje bloka izravno na vodeni blok.',
    defaultValue: 'false',
} as const;

async function upsertHitboxDefinition(
    spec: (typeof hitboxDefinitionSpecs)[number],
) {
    const [existingDefinition] = await storage()
        .select()
        .from(attributeDefinitions)
        .where(
            and(
                eq(attributeDefinitions.entityTypeName, 'block'),
                eq(attributeDefinitions.category, 'attributes'),
                eq(attributeDefinitions.name, spec.name),
                eq(attributeDefinitions.isDeleted, false),
            ),
        );

    const definitionValues = {
        category: 'attributes',
        name: spec.name,
        label: spec.label,
        description: spec.description,
        entityTypeName: 'block',
        dataType: 'number',
        defaultValue: spec.defaultValue,
        required: false,
        display: false,
    };

    if (!existingDefinition) {
        const [created] = await storage()
            .insert(attributeDefinitions)
            .values(definitionValues)
            .returning({ id: attributeDefinitions.id });
        return created.id;
    }

    await storage()
        .update(attributeDefinitions)
        .set(definitionValues)
        .where(eq(attributeDefinitions.id, existingDefinition.id));
    return existingDefinition.id;
}

async function upsertPlaceableOnWaterDefinition() {
    const [existingDefinition] = await storage()
        .select()
        .from(attributeDefinitions)
        .where(
            and(
                eq(attributeDefinitions.entityTypeName, 'block'),
                eq(attributeDefinitions.category, 'attributes'),
                eq(
                    attributeDefinitions.name,
                    placeableOnWaterDefinitionSpec.name,
                ),
                eq(attributeDefinitions.isDeleted, false),
            ),
        );

    const definitionValues = {
        category: 'attributes',
        name: placeableOnWaterDefinitionSpec.name,
        label: placeableOnWaterDefinitionSpec.label,
        description: placeableOnWaterDefinitionSpec.description,
        entityTypeName: 'block',
        dataType: 'boolean',
        defaultValue: placeableOnWaterDefinitionSpec.defaultValue,
        required: false,
        display: false,
    };

    if (!existingDefinition) {
        const [created] = await storage()
            .insert(attributeDefinitions)
            .values(definitionValues)
            .returning({ id: attributeDefinitions.id });
        return created.id;
    }

    await storage()
        .update(attributeDefinitions)
        .set(definitionValues)
        .where(eq(attributeDefinitions.id, existingDefinition.id));
    return existingDefinition.id;
}

async function getPublishedBlockIdsByName() {
    const blockNameDefinition =
        await storage().query.attributeDefinitions.findFirst({
            where: and(
                eq(attributeDefinitions.entityTypeName, 'block'),
                eq(attributeDefinitions.category, 'information'),
                eq(attributeDefinitions.name, 'name'),
                eq(attributeDefinitions.isDeleted, false),
            ),
        });

    if (!blockNameDefinition) {
        throw new Error('Missing block information.name definition.');
    }

    const blockNames = Array.from(
        new Set([
            ...Object.keys(blockHitboxes),
            ...Object.keys(blockVisualHeights),
        ]),
    );
    const rows = await storage()
        .select({
            entityId: entities.id,
            name: attributeValues.value,
        })
        .from(entities)
        .innerJoin(attributeValues, eq(attributeValues.entityId, entities.id))
        .where(
            and(
                eq(entities.entityTypeName, 'block'),
                eq(entities.state, 'published'),
                eq(entities.isDeleted, false),
                eq(attributeValues.isDeleted, false),
                eq(
                    attributeValues.attributeDefinitionId,
                    blockNameDefinition.id,
                ),
                inArray(attributeValues.value, blockNames),
            ),
        );

    return new Map(
        rows.map((row) => {
            if (!row.name) {
                throw new Error(`Block entity ${row.entityId} has no name.`);
            }
            return [row.name, row.entityId] as const;
        }),
    );
}

async function getRequiredBlockAttributeDefinitionId({
    category,
    name,
}: {
    category: string;
    name: string;
}) {
    const definition = await storage().query.attributeDefinitions.findFirst({
        where: and(
            eq(attributeDefinitions.entityTypeName, 'block'),
            eq(attributeDefinitions.category, category),
            eq(attributeDefinitions.name, name),
            eq(attributeDefinitions.isDeleted, false),
        ),
    });

    if (!definition) {
        throw new Error(`Missing block ${category}.${name} definition.`);
    }

    return definition.id;
}

async function upsertBlockAttributeValue({
    attributeDefinitionId,
    entityId,
    nextValue,
}: {
    attributeDefinitionId: number;
    entityId: number;
    nextValue: string;
}) {
    const [existingValue] = await storage()
        .select()
        .from(attributeValues)
        .where(
            and(
                eq(attributeValues.entityId, entityId),
                eq(
                    attributeValues.attributeDefinitionId,
                    attributeDefinitionId,
                ),
                eq(attributeValues.isDeleted, false),
            ),
        );

    if (existingValue?.value === nextValue) {
        return false;
    }

    if (existingValue) {
        await storage()
            .update(attributeValues)
            .set({ value: nextValue })
            .where(eq(attributeValues.id, existingValue.id));
        await storage().insert(entityRevisions).values({
            entityId,
            entityTypeName: 'block',
            action: 'attribute.updated',
            actorId: actor.id,
            actorName: actor.name,
            attributeValueId: existingValue.id,
            attributeDefinitionId,
            previousValue: existingValue.value,
            nextValue,
        });
        return true;
    }

    const [createdValue] = await storage()
        .insert(attributeValues)
        .values({
            entityId,
            entityTypeName: 'block',
            attributeDefinitionId,
            value: nextValue,
        })
        .returning({ id: attributeValues.id });
    await storage().insert(entityRevisions).values({
        entityId,
        entityTypeName: 'block',
        action: 'attribute.created',
        actorId: actor.id,
        actorName: actor.name,
        attributeValueId: createdValue.id,
        attributeDefinitionId,
        previousValue: null,
        nextValue,
    });
    return true;
}

async function main() {
    const definitionIds = new Map<string, number>();
    for (const spec of hitboxDefinitionSpecs) {
        definitionIds.set(spec.name, await upsertHitboxDefinition(spec));
    }
    const placeableOnWaterDefinitionId =
        await upsertPlaceableOnWaterDefinition();

    const blockIdsByName = await getPublishedBlockIdsByName();
    const missingBlockNames = Object.keys(blockHitboxes).filter(
        (name) => !blockIdsByName.has(name),
    );
    if (missingBlockNames.length > 0) {
        throw new Error(
            `Missing published block entities: ${missingBlockNames.join(', ')}`,
        );
    }

    const changedEntityIds = new Set<number>();
    let changedValueCount = 0;
    for (const [blockName, hitbox] of Object.entries(blockHitboxes)) {
        const entityId = blockIdsByName.get(blockName);
        if (!entityId) {
            continue;
        }

        for (const spec of hitboxDefinitionSpecs) {
            const attributeDefinitionId = definitionIds.get(spec.name);
            if (!attributeDefinitionId) {
                throw new Error(`Missing definition id for ${spec.name}.`);
            }
            const changed = await upsertBlockAttributeValue({
                attributeDefinitionId,
                entityId,
                nextValue: String(spec.value(hitbox)),
            });
            if (changed) {
                changedEntityIds.add(entityId);
                changedValueCount += 1;
            }
        }
    }

    const heightDefinitionId = await getRequiredBlockAttributeDefinitionId({
        category: 'attributes',
        name: 'height',
    });
    let changedVisualHeightCount = 0;
    for (const [blockName, height] of Object.entries(blockVisualHeights)) {
        const entityId = blockIdsByName.get(blockName);
        if (!entityId) {
            continue;
        }

        const changed = await upsertBlockAttributeValue({
            attributeDefinitionId: heightDefinitionId,
            entityId,
            nextValue: String(height),
        });
        if (changed) {
            changedEntityIds.add(entityId);
            changedVisualHeightCount += 1;
        }
    }

    const waterBlockEntityId = blockIdsByName.get('Block_Water');
    let changedWaterPlacementCount = 0;
    if (waterBlockEntityId) {
        const changed = await upsertBlockAttributeValue({
            attributeDefinitionId: placeableOnWaterDefinitionId,
            entityId: waterBlockEntityId,
            nextValue: 'true',
        });
        if (changed) {
            changedEntityIds.add(waterBlockEntityId);
            changedWaterPlacementCount += 1;
        }
    }

    await Promise.all([
        bustCached(cacheKeys.entityTypeName('block')),
        bustCachedByPrefixes(['entities:formatted:', 'dashboard:admin:']),
        ...Array.from(changedEntityIds).map((entityId) =>
            bustCached(cacheKeys.entity(entityId)),
        ),
    ]);

    console.log(
        `Upserted ${hitboxDefinitionSpecs.length + 1} definitions, ${changedValueCount} block hitbox values, ${changedVisualHeightCount} shaped terrain visual heights, and ${changedWaterPlacementCount} water placement values across ${changedEntityIds.size} changed entities.`,
    );
}

main()
    .catch((error) => {
        console.error(error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await closeStorage();
    });
