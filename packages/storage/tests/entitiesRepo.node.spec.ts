import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import {
    createAttributeDefinition,
    createAttributeValueMutationSideEffects,
    createEntity,
    deleteAttributeDefinition,
    deleteAttributeValue,
    deleteEntity,
    flushAttributeValueMutationSideEffects,
    generatedImageUrlDefaultValue,
    getCommunityEditableFieldsForEntity,
    getEntitiesFormatted,
    getEntitiesRaw,
    getEntityFormatted,
    getEntityIncomingLinks,
    getEntityRaw,
    getPublishedEntitiesFormattedPage,
    getPublishedEntityFormatted,
    getPublishedPlantSortVisuals,
    updateEntity,
    upsertAttributeValue,
    upsertEntityType,
} from '@gredice/storage';
import { storage } from '../src/storage';
import { createTestDb } from './testDb';

type FormattedSort = {
    id: number;
    information: {
        name: string;
        plant?: {
            id?: number;
            information?: {
                name?: string;
            };
        };
        description?: string;
    };
};

test('raw entity loading preserves active values for retired definitions', async () => {
    createTestDb();
    const suffix = randomUUID();
    const entityTypeName = `retired-definition-${suffix}`;

    await upsertEntityType({
        name: entityTypeName,
        label: `Retired Definition ${suffix}`,
    });
    const retiredDefinitionId = await createAttributeDefinition({
        category: 'information',
        name: 'legacyName',
        label: 'Legacy name',
        entityTypeName,
        dataType: 'text',
    });
    const entityId = await createEntity(entityTypeName);
    await upsertAttributeValue({
        attributeDefinitionId: retiredDefinitionId,
        entityTypeName,
        entityId,
        value: 'Legacy value',
    });

    await deleteAttributeDefinition(retiredDefinitionId);

    const rawEntity = (await getEntitiesRaw(entityTypeName)).find(
        (entity) => entity.id === entityId,
    );
    const retiredAttribute = rawEntity?.attributes.find(
        (attribute) => attribute.attributeDefinitionId === retiredDefinitionId,
    );

    assert.equal(retiredAttribute?.value, 'Legacy value');
    assert.equal(retiredAttribute?.attributeDefinition.isDeleted, true);
    assert.equal(
        rawEntity?.entityType.attributeDefinitions.some(
            (definition) => definition.id === retiredDefinitionId,
        ),
        false,
    );
});

test('raw entity loading preserves definitions after entity type reassignment', async () => {
    createTestDb();
    const suffix = randomUUID();
    const sourceTypeName = `reassigned-source-${suffix}`;
    const targetTypeName = `reassigned-target-${suffix}`;

    await upsertEntityType({
        name: sourceTypeName,
        label: `Reassigned Source ${suffix}`,
    });
    await upsertEntityType({
        name: targetTypeName,
        label: `Reassigned Target ${suffix}`,
    });
    const sourceDefinitionId = await createAttributeDefinition({
        category: 'information',
        name: 'legacyName',
        label: 'Legacy name',
        entityTypeName: sourceTypeName,
        dataType: 'text',
    });
    const targetDefinitionId = await createAttributeDefinition({
        category: 'information',
        name: 'currentName',
        label: 'Current name',
        entityTypeName: targetTypeName,
        dataType: 'text',
    });
    const entityId = await createEntity(sourceTypeName);
    await upsertAttributeValue({
        attributeDefinitionId: sourceDefinitionId,
        entityTypeName: sourceTypeName,
        entityId,
        value: 'Legacy value',
    });

    await updateEntity({ id: entityId, entityTypeName: targetTypeName });
    await updateEntity({ id: entityId, state: 'published' });

    const rawEntity = (await getEntitiesRaw(targetTypeName)).find(
        (entity) => entity.id === entityId,
    );
    const reassignedAttribute = rawEntity?.attributes.find(
        (attribute) => attribute.attributeDefinitionId === sourceDefinitionId,
    );

    assert.equal(reassignedAttribute?.value, 'Legacy value');
    assert.equal(
        reassignedAttribute?.attributeDefinition.entityTypeName,
        sourceTypeName,
    );
    assert.deepEqual(
        rawEntity?.entityType.attributeDefinitions.map(
            (definition) => definition.id,
        ),
        [targetDefinitionId],
    );

    const formattedEntity = (
        await getEntitiesFormatted<{
            id: number;
            information?: { legacyName?: string };
        }>(targetTypeName)
    ).find((entity) => entity.id === entityId);
    assert.equal(formattedEntity?.information?.legacyName, 'Legacy value');
});

test('CMS entity references are resolved by entity ID', async () => {
    createTestDb();
    const suffix = randomUUID();
    const plantTypeName = `ref-plant-${suffix}`;
    const sortTypeName = `ref-sort-${suffix}`;

    await upsertEntityType({
        name: plantTypeName,
        label: `Reference Plant ${suffix}`,
    });
    await upsertEntityType({
        name: sortTypeName,
        label: `Reference Sort ${suffix}`,
    });

    const plantNameDefinitionId = await createAttributeDefinition({
        category: 'information',
        name: 'name',
        label: 'Name',
        entityTypeName: plantTypeName,
        dataType: 'text',
    });
    const sortNameDefinitionId = await createAttributeDefinition({
        category: 'information',
        name: 'name',
        label: 'Name',
        entityTypeName: sortTypeName,
        dataType: 'text',
    });
    const sortPlantDefinitionId = await createAttributeDefinition({
        category: 'information',
        name: 'plant',
        label: 'Plant',
        entityTypeName: sortTypeName,
        dataType: `ref:${plantTypeName}`,
    });

    const plantId = await createEntity(plantTypeName);
    await updateEntity({
        id: plantId,
        entityTypeName: plantTypeName,
        state: 'published',
    });
    await upsertAttributeValue({
        attributeDefinitionId: plantNameDefinitionId,
        entityTypeName: plantTypeName,
        entityId: plantId,
        value: 'Tomato',
    });

    const sortId = await createEntity(sortTypeName);
    await updateEntity({
        id: sortId,
        entityTypeName: sortTypeName,
        state: 'published',
    });
    await upsertAttributeValue({
        attributeDefinitionId: sortNameDefinitionId,
        entityTypeName: sortTypeName,
        entityId: sortId,
        value: 'Cherry Tomato',
    });
    await upsertAttributeValue({
        attributeDefinitionId: sortPlantDefinitionId,
        entityTypeName: sortTypeName,
        entityId: sortId,
        value: String(plantId),
    });

    const nameValueSortId = await createEntity(sortTypeName);
    await updateEntity({
        id: nameValueSortId,
        entityTypeName: sortTypeName,
        state: 'published',
    });
    await upsertAttributeValue({
        attributeDefinitionId: sortNameDefinitionId,
        entityTypeName: sortTypeName,
        entityId: nameValueSortId,
        value: 'Name Value Tomato',
    });
    await upsertAttributeValue({
        attributeDefinitionId: sortPlantDefinitionId,
        entityTypeName: sortTypeName,
        entityId: nameValueSortId,
        value: 'Tomato',
    });

    const formattedSorts =
        await getEntitiesFormatted<FormattedSort>(sortTypeName);
    const formattedSort = formattedSorts.find((sort) => sort.id === sortId);
    const nameValueSort = formattedSorts.find(
        (sort) => sort.id === nameValueSortId,
    );

    assert.equal(formattedSort?.information.plant?.id, plantId);
    assert.equal(formattedSort?.information.plant?.information?.name, 'Tomato');
    assert.equal(nameValueSort?.information.plant, null);

    const incomingLinks = await getEntityIncomingLinks(plantId);
    assert.deepEqual(incomingLinks, [
        {
            entityTypeName: sortTypeName,
            entityTypeLabel: `Reference Sort ${suffix}`,
            entities: [
                {
                    id: sortId,
                    displayName: 'Cherry Tomato',
                    linkedBy: [{ name: 'plant', label: 'Plant' }],
                },
            ],
        },
    ]);
});

type FormattedPlantRelationship = {
    id: number;
    slug: string;
    name: string;
    relationship: 'companion' | 'antagonist';
    information?: {
        name?: string;
    };
};

type FormattedPlant = {
    id: number;
    information?: {
        name?: string;
    };
    relationships?: {
        companions?: FormattedPlantRelationship[];
        antagonists?: FormattedPlantRelationship[];
    };
};

type FormattedPlantSortWithRelationships = FormattedSort & {
    relationships?: FormattedPlant['relationships'];
};

type FormattedPlantHealthOperation = {
    id: number;
    slug: string;
    name: string;
    information?: {
        name?: string;
    };
};

type FormattedPlantHealthIssue = {
    id: number;
    name: string;
    kind: 'disease' | 'pest';
    information?: {
        name?: string;
    };
    operations?: {
        prevention?: FormattedPlantHealthOperation[];
        reduction?: FormattedPlantHealthOperation[];
        alleviation?: FormattedPlantHealthOperation[];
    };
};

type FormattedPlantWithHealth = FormattedPlant & {
    health?: {
        diseases?: FormattedPlantHealthIssue[];
        pests?: FormattedPlantHealthIssue[];
    };
};

type FormattedHealthIssueEntity = {
    id: number;
    relationships?: {
        affectedPlants?: {
            id: number;
            slug: string;
            name: string;
            information?: {
                name?: string;
            };
        }[];
    };
    operations?: {
        prevention?: {
            id: number;
            slug: string;
            name: string;
            information?: {
                name?: string;
            };
        }[];
        reduction?: {
            id: number;
            slug: string;
            name: string;
            information?: {
                name?: string;
            };
        }[];
        alleviation?: {
            id: number;
            slug: string;
            name: string;
            information?: {
                name?: string;
            };
        }[];
    };
};

async function createPlantRelationshipTestData() {
    await upsertEntityType({ name: 'plant', label: 'Plant' });

    const nameDefinitionId = await createAttributeDefinition({
        category: 'information',
        name: 'name',
        label: 'Name',
        entityTypeName: 'plant',
        dataType: 'text',
    });
    const companionDefinitionId = await createAttributeDefinition({
        category: 'relationships',
        name: 'companions',
        label: 'Companions',
        entityTypeName: 'plant',
        dataType: 'ref:plant',
        multiple: true,
    });
    const antagonistDefinitionId = await createAttributeDefinition({
        category: 'relationships',
        name: 'antagonists',
        label: 'Antagonists',
        entityTypeName: 'plant',
        dataType: 'ref:plant',
        multiple: true,
    });

    async function createPlant(name: string, state = 'published') {
        const id = await createEntity('plant');
        await upsertAttributeValue({
            attributeDefinitionId: nameDefinitionId,
            entityTypeName: 'plant',
            entityId: id,
            value: name,
        });
        await updateEntity({ id, state });
        return id;
    }

    return {
        antagonistDefinitionId,
        companionDefinitionId,
        createPlant,
    };
}

async function captureBustCacheKeys(run: () => Promise<void>) {
    const originalDebug = console.debug;
    const cacheKeys: string[] = [];
    console.debug = (...args: unknown[]) => {
        const [message] = args;
        if (typeof message === 'string') {
            const match = message.match(/^Bust cache for key: (.+)$/);
            if (match?.[1]) {
                cacheKeys.push(match[1]);
            }
        }
    };

    try {
        await run();
    } finally {
        console.debug = originalDebug;
    }

    return cacheKeys;
}

function assertFormattedCacheKeys(
    cacheKeys: string[],
    expectedCacheKeys: string[],
) {
    const formattedCacheKeys = cacheKeys.filter((cacheKey) =>
        cacheKey.startsWith('entities:formatted:'),
    );

    assert.equal(
        formattedCacheKeys.length,
        new Set(formattedCacheKeys).size,
        'formatted cache keys should only be busted once',
    );
    assert.deepEqual(
        [...formattedCacheKeys].sort(),
        [...expectedCacheKeys].sort(),
    );
}

async function createEntityReadModelInvalidationTestData() {
    for (const entityTypeName of [
        'brand',
        'operation',
        'plant',
        'plantSort',
        'plantStage',
        'seed',
    ]) {
        await upsertEntityType({
            name: entityTypeName,
            label: entityTypeName,
        });
    }

    const plantNameDefinitionId = await createAttributeDefinition({
        category: 'information',
        name: 'name',
        label: 'Name',
        entityTypeName: 'plant',
        dataType: 'text',
    });
    const brandNameDefinitionId = await createAttributeDefinition({
        category: 'information',
        name: 'name',
        label: 'Name',
        entityTypeName: 'brand',
        dataType: 'text',
    });
    const operationNameDefinitionId = await createAttributeDefinition({
        category: 'information',
        name: 'name',
        label: 'Name',
        entityTypeName: 'operation',
        dataType: 'text',
    });

    await createAttributeDefinition({
        category: 'information',
        name: 'plant',
        label: 'Plant',
        entityTypeName: 'plantSort',
        dataType: 'ref:plant',
    });
    await createAttributeDefinition({
        category: 'information',
        name: 'plantSort',
        label: 'Plant sort',
        entityTypeName: 'seed',
        dataType: 'ref:plantSort',
    });
    await createAttributeDefinition({
        category: 'information',
        name: 'brand',
        label: 'Brand',
        entityTypeName: 'seed',
        dataType: 'ref:brand',
    });
    await createAttributeDefinition({
        category: 'information',
        name: 'stage',
        label: 'Stage',
        entityTypeName: 'operation',
        dataType: 'ref:plantStage',
    });

    return {
        brandNameDefinitionId,
        operationNameDefinitionId,
        plantNameDefinitionId,
    };
}

test('ordinary attribute mutations bust transitive formatted read models', async () => {
    createTestDb();
    const {
        brandNameDefinitionId,
        operationNameDefinitionId,
        plantNameDefinitionId,
    } = await createEntityReadModelInvalidationTestData();
    const plantId = await createEntity('plant');
    const brandId = await createEntity('brand');
    const operationId = await createEntity('operation');

    const plantCacheKeys = await captureBustCacheKeys(async () => {
        await upsertAttributeValue({
            attributeDefinitionId: plantNameDefinitionId,
            entityTypeName: 'plant',
            entityId: plantId,
            value: 'Tomato',
        });
    });
    assertFormattedCacheKeys(plantCacheKeys, [
        'entities:formatted:plant:state:published:locale:default:v2',
        'entities:formatted:plantSort:state:published:locale:default:v2',
        'entities:formatted:seed:state:published:locale:default:v2',
    ]);

    const brandCacheKeys = await captureBustCacheKeys(async () => {
        await upsertAttributeValue({
            attributeDefinitionId: brandNameDefinitionId,
            entityTypeName: 'brand',
            entityId: brandId,
            value: 'Seed brand',
        });
    });
    assertFormattedCacheKeys(brandCacheKeys, [
        'entities:formatted:brand:state:published:locale:default:v1',
        'entities:formatted:seed:state:published:locale:default:v2',
    ]);

    const operationCacheKeys = await captureBustCacheKeys(async () => {
        await upsertAttributeValue({
            attributeDefinitionId: operationNameDefinitionId,
            entityTypeName: 'operation',
            entityId: operationId,
            value: 'Watering',
        });
    });
    assertFormattedCacheKeys(operationCacheKeys, [
        'entities:formatted:operation:state:published:locale:default:v1',
        'entities:formatted:plant:state:published:locale:default:v2',
        'entities:formatted:plantSort:state:published:locale:default:v2',
        'entities:formatted:seed:state:published:locale:default:v2',
    ]);
});

test('entity state and delete mutations bust transitive formatted read models', async () => {
    createTestDb();
    const { operationNameDefinitionId } =
        await createEntityReadModelInvalidationTestData();
    const operationId = await createEntity('operation');
    await upsertAttributeValue({
        attributeDefinitionId: operationNameDefinitionId,
        entityTypeName: 'operation',
        entityId: operationId,
        value: 'Watering',
    });
    const expectedCacheKeys = [
        'entities:formatted:operation:state:published:locale:default:v1',
        'entities:formatted:plant:state:published:locale:default:v2',
        'entities:formatted:plantSort:state:published:locale:default:v2',
        'entities:formatted:seed:state:published:locale:default:v2',
    ];

    const publishedCacheKeys = await captureBustCacheKeys(async () => {
        await updateEntity({ id: operationId, state: 'published' });
    });
    assertFormattedCacheKeys(publishedCacheKeys, expectedCacheKeys);

    const deletedCacheKeys = await captureBustCacheKeys(async () => {
        await deleteEntity(operationId);
    });
    assertFormattedCacheKeys(deletedCacheKeys, expectedCacheKeys);
});

test('retired ref definitions retain invalidation dependencies for active values', async () => {
    createTestDb();
    const suffix = randomUUID();
    const targetTypeName = `cache-target-${suffix}`;
    const dependentTypeName = `cache-dependent-${suffix}`;
    await upsertEntityType({
        name: targetTypeName,
        label: 'Cache target',
    });
    await upsertEntityType({
        name: dependentTypeName,
        label: 'Cache dependent',
    });
    const targetNameDefinitionId = await createAttributeDefinition({
        category: 'information',
        name: 'name',
        label: 'Name',
        entityTypeName: targetTypeName,
        dataType: 'text',
    });
    const retiredReferenceDefinitionId = await createAttributeDefinition({
        category: 'information',
        name: 'target',
        label: 'Target',
        entityTypeName: dependentTypeName,
        dataType: `ref:${targetTypeName}`,
    });
    const targetId = await createEntity(targetTypeName);
    const dependentId = await createEntity(dependentTypeName);
    await upsertAttributeValue({
        attributeDefinitionId: retiredReferenceDefinitionId,
        entityTypeName: dependentTypeName,
        entityId: dependentId,
        value: String(targetId),
    });
    await deleteAttributeDefinition(retiredReferenceDefinitionId);

    const cacheKeys = await captureBustCacheKeys(async () => {
        await upsertAttributeValue({
            attributeDefinitionId: targetNameDefinitionId,
            entityTypeName: targetTypeName,
            entityId: targetId,
            value: 'Updated target',
        });
    });
    assertFormattedCacheKeys(cacheKeys, [
        `entities:formatted:${targetTypeName}:state:published:locale:default:v1`,
        `entities:formatted:${dependentTypeName}:state:published:locale:default:v1`,
    ]);
});

async function createPlantHealthTestData() {
    await upsertEntityType({ name: 'plant', label: 'Plant' });
    await upsertEntityType({ name: 'operation', label: 'Operation' });
    await upsertEntityType({
        name: 'plantDisease',
        label: 'Plant disease',
    });
    await upsertEntityType({
        name: 'plantPest',
        label: 'Plant pest',
    });

    const plantNameDefinitionId = await createAttributeDefinition({
        category: 'information',
        name: 'name',
        label: 'Name',
        entityTypeName: 'plant',
        dataType: 'text',
    });
    const operationNameDefinitionId = await createAttributeDefinition({
        category: 'information',
        name: 'name',
        label: 'Name',
        entityTypeName: 'operation',
        dataType: 'text',
    });

    async function createHealthDefinitions(entityTypeName: string) {
        const nameDefinitionId = await createAttributeDefinition({
            category: 'information',
            name: 'name',
            label: 'Name',
            entityTypeName,
            dataType: 'text',
        });
        const shortDescriptionDefinitionId = await createAttributeDefinition({
            category: 'information',
            name: 'shortDescription',
            label: 'Short description',
            entityTypeName,
            dataType: 'text',
        });
        const symptomsDefinitionId = await createAttributeDefinition({
            category: 'symptoms',
            name: 'symptoms',
            label: 'Symptoms',
            entityTypeName,
            dataType: 'markdown',
        });
        const conditionsDefinitionId = await createAttributeDefinition({
            category: 'conditions',
            name: 'favorableConditions',
            label: 'Favorable conditions',
            entityTypeName,
            dataType: 'markdown',
        });
        const affectedPlantsDefinitionId = await createAttributeDefinition({
            category: 'relationships',
            name: 'affectedPlants',
            label: 'Affected plants',
            entityTypeName,
            dataType: 'ref:plant',
            multiple: true,
        });
        const preventionDefinitionId = await createAttributeDefinition({
            category: 'operations',
            name: 'prevention',
            label: 'Prevention',
            entityTypeName,
            dataType: 'ref:operation',
            multiple: true,
        });
        const reductionDefinitionId = await createAttributeDefinition({
            category: 'operations',
            name: 'reduction',
            label: 'Reduction',
            entityTypeName,
            dataType: 'ref:operation',
            multiple: true,
        });
        const alleviationDefinitionId = await createAttributeDefinition({
            category: 'operations',
            name: 'alleviation',
            label: 'Alleviation',
            entityTypeName,
            dataType: 'ref:operation',
            multiple: true,
        });

        return {
            affectedPlantsDefinitionId,
            alleviationDefinitionId,
            conditionsDefinitionId,
            nameDefinitionId,
            preventionDefinitionId,
            reductionDefinitionId,
            shortDescriptionDefinitionId,
            symptomsDefinitionId,
        };
    }

    const diseaseDefinitions = await createHealthDefinitions('plantDisease');
    const pestDefinitions = await createHealthDefinitions('plantPest');

    async function createPlant(name: string, state = 'published') {
        const id = await createEntity('plant');
        await upsertAttributeValue({
            attributeDefinitionId: plantNameDefinitionId,
            entityTypeName: 'plant',
            entityId: id,
            value: name,
        });
        await updateEntity({ id, state });
        return id;
    }

    async function createOperation(name: string, state = 'published') {
        const id = await createEntity('operation');
        await upsertAttributeValue({
            attributeDefinitionId: operationNameDefinitionId,
            entityTypeName: 'operation',
            entityId: id,
            value: name,
        });
        await updateEntity({ id, state });
        return id;
    }

    async function createHealthIssue({
        entityTypeName,
        name,
        state = 'published',
    }: {
        entityTypeName: 'plantDisease' | 'plantPest';
        name: string;
        state?: string;
    }) {
        const definitions =
            entityTypeName === 'plantDisease'
                ? diseaseDefinitions
                : pestDefinitions;
        const id = await createEntity(entityTypeName);
        await upsertAttributeValue({
            attributeDefinitionId: definitions.nameDefinitionId,
            entityTypeName,
            entityId: id,
            value: name,
        });
        await upsertAttributeValue({
            attributeDefinitionId: definitions.shortDescriptionDefinitionId,
            entityTypeName,
            entityId: id,
            value: `${name} short description`,
        });
        await upsertAttributeValue({
            attributeDefinitionId: definitions.symptomsDefinitionId,
            entityTypeName,
            entityId: id,
            value: `${name} symptoms`,
        });
        await upsertAttributeValue({
            attributeDefinitionId: definitions.conditionsDefinitionId,
            entityTypeName,
            entityId: id,
            value: `${name} favorable conditions`,
        });
        await updateEntity({ id, state });

        return {
            definitions,
            id,
        };
    }

    return {
        createHealthIssue,
        createOperation,
        createPlant,
        diseaseDefinitions,
        pestDefinitions,
    };
}

test('plant companion relationships are reciprocal and shallow', async () => {
    createTestDb();
    const { companionDefinitionId, createPlant } =
        await createPlantRelationshipTestData();
    const tomatoId = await createPlant(`Tomato ${randomUUID()}`);
    const basilId = await createPlant(`Basil ${randomUUID()}`);

    await upsertAttributeValue({
        attributeDefinitionId: companionDefinitionId,
        entityTypeName: 'plant',
        entityId: tomatoId,
        value: String(basilId),
    });

    const formattedPlants = await getEntitiesFormatted<FormattedPlant>('plant');
    const tomato = formattedPlants.find((plant) => plant.id === tomatoId);
    const basil = formattedPlants.find((plant) => plant.id === basilId);

    assert.deepEqual(
        tomato?.relationships?.companions?.map((plant) => ({
            id: plant.id,
            relationship: plant.relationship,
            hasNestedInformation: Boolean(plant.information),
        })),
        [
            {
                id: basilId,
                relationship: 'companion',
                hasNestedInformation: false,
            },
        ],
    );
    assert.deepEqual(
        basil?.relationships?.companions?.map((plant) => ({
            id: plant.id,
            relationship: plant.relationship,
            hasNestedInformation: Boolean(plant.information),
        })),
        [
            {
                id: tomatoId,
                relationship: 'companion',
                hasNestedInformation: false,
            },
        ],
    );

    const formattedBasil = await getEntityFormatted<FormattedPlant>(basilId);
    assert.deepEqual(
        formattedBasil.relationships?.companions?.map((plant) => plant.id),
        [tomatoId],
    );
});

test('plant antagonist relationships are reciprocal', async () => {
    createTestDb();
    const { antagonistDefinitionId, createPlant } =
        await createPlantRelationshipTestData();
    const tomatoId = await createPlant(`Tomato ${randomUUID()}`);
    const fennelId = await createPlant(`Fennel ${randomUUID()}`);

    await upsertAttributeValue({
        attributeDefinitionId: antagonistDefinitionId,
        entityTypeName: 'plant',
        entityId: tomatoId,
        value: String(fennelId),
    });

    const formattedPlants = await getEntitiesFormatted<FormattedPlant>('plant');
    const tomato = formattedPlants.find((plant) => plant.id === tomatoId);
    const fennel = formattedPlants.find((plant) => plant.id === fennelId);

    assert.deepEqual(
        tomato?.relationships?.antagonists?.map((plant) => ({
            id: plant.id,
            relationship: plant.relationship,
        })),
        [{ id: fennelId, relationship: 'antagonist' }],
    );
    assert.deepEqual(
        fennel?.relationships?.antagonists?.map((plant) => ({
            id: plant.id,
            relationship: plant.relationship,
        })),
        [{ id: tomatoId, relationship: 'antagonist' }],
    );
});

test('plant relationships filter self links, duplicates, missing, draft, and deleted targets', async () => {
    createTestDb();
    const { companionDefinitionId, createPlant } =
        await createPlantRelationshipTestData();
    const tomatoId = await createPlant(`Tomato ${randomUUID()}`);
    const basilId = await createPlant(`Basil ${randomUUID()}`);
    const draftId = await createPlant(`Draft ${randomUUID()}`, 'draft');
    const deletedId = await createPlant(`Deleted ${randomUUID()}`);
    await deleteEntity(deletedId);

    await Promise.all([
        upsertAttributeValue({
            attributeDefinitionId: companionDefinitionId,
            entityTypeName: 'plant',
            entityId: tomatoId,
            value: String(basilId),
        }),
        upsertAttributeValue({
            attributeDefinitionId: companionDefinitionId,
            entityTypeName: 'plant',
            entityId: tomatoId,
            value: String(basilId),
        }),
        upsertAttributeValue({
            attributeDefinitionId: companionDefinitionId,
            entityTypeName: 'plant',
            entityId: basilId,
            value: String(tomatoId),
        }),
        upsertAttributeValue({
            attributeDefinitionId: companionDefinitionId,
            entityTypeName: 'plant',
            entityId: tomatoId,
            value: String(tomatoId),
        }),
        upsertAttributeValue({
            attributeDefinitionId: companionDefinitionId,
            entityTypeName: 'plant',
            entityId: tomatoId,
            value: String(draftId),
        }),
        upsertAttributeValue({
            attributeDefinitionId: companionDefinitionId,
            entityTypeName: 'plant',
            entityId: tomatoId,
            value: String(deletedId),
        }),
        upsertAttributeValue({
            attributeDefinitionId: companionDefinitionId,
            entityTypeName: 'plant',
            entityId: tomatoId,
            value: '99999999',
        }),
    ]);

    const formattedPlants = await getEntitiesFormatted<FormattedPlant>('plant');
    const tomato = formattedPlants.find((plant) => plant.id === tomatoId);

    assert.deepEqual(
        tomato?.relationships?.companions?.map((plant) => plant.id),
        [basilId],
    );
});

test('plant relationship mutations bust inherited plant sort relationships cache', async () => {
    createTestDb();
    const { companionDefinitionId, createPlant } =
        await createPlantRelationshipTestData();
    const suffix = randomUUID();
    const tomatoId = await createPlant(`Tomato cache ${suffix}`);
    const basilId = await createPlant(`Basil cache ${suffix}`);

    const createdCacheKeys = await captureBustCacheKeys(async () => {
        await upsertAttributeValue({
            attributeDefinitionId: companionDefinitionId,
            entityTypeName: 'plant',
            entityId: tomatoId,
            value: String(basilId),
        });
    });

    assert.ok(
        createdCacheKeys.includes(
            'entities:formatted:plantSort:state:published:locale:default:v2',
        ),
    );

    const tomato = await getEntityRaw(tomatoId);
    const companionAttribute = tomato?.attributes.find(
        (attribute) =>
            attribute.attributeDefinitionId === companionDefinitionId,
    );
    assert.ok(companionAttribute);

    const deletedCacheKeys = await captureBustCacheKeys(async () => {
        await deleteAttributeValue(companionAttribute.id);
    });

    assert.ok(
        deletedCacheKeys.includes(
            'entities:formatted:plantSort:state:published:locale:default:v2',
        ),
    );
});

test('plant sort attributes and relationships share one published plant read per result', async (t) => {
    const db = createTestDb();
    const suffix = randomUUID();
    const { companionDefinitionId, createPlant } =
        await createPlantRelationshipTestData();

    await upsertEntityType({ name: 'plantSort', label: 'Plant Sort' });
    const sortNameDefinitionId = await createAttributeDefinition({
        category: 'information',
        name: 'name',
        label: 'Name',
        entityTypeName: 'plantSort',
        dataType: 'text',
    });
    const sortPlantDefinitionId = await createAttributeDefinition({
        category: 'information',
        name: 'plant',
        label: 'Plant',
        entityTypeName: 'plantSort',
        dataType: 'ref:plant',
    });
    const sortCompanionDefinitionId = await createAttributeDefinition({
        category: 'relationships',
        name: 'companions',
        label: 'Companions',
        entityTypeName: 'plantSort',
        dataType: 'ref:plant',
        multiple: true,
    });
    const sortAntagonistDefinitionId = await createAttributeDefinition({
        category: 'relationships',
        name: 'antagonists',
        label: 'Antagonists',
        entityTypeName: 'plantSort',
        dataType: 'ref:plant',
        multiple: true,
    });

    const tomatoId = await createPlant(`Tomato ${suffix}`);
    const basilId = await createPlant(`Basil ${suffix}`);
    const fennelId = await createPlant(`Fennel ${suffix}`);
    const marigoldId = await createPlant(`Marigold ${suffix}`);

    await upsertAttributeValue({
        attributeDefinitionId: companionDefinitionId,
        entityTypeName: 'plant',
        entityId: tomatoId,
        value: String(basilId),
    });

    const sortId = await createEntity('plantSort');
    await updateEntity({ id: sortId, state: 'published' });
    await upsertAttributeValue({
        attributeDefinitionId: sortNameDefinitionId,
        entityTypeName: 'plantSort',
        entityId: sortId,
        value: `Cherry Tomato ${suffix}`,
    });
    await upsertAttributeValue({
        attributeDefinitionId: sortPlantDefinitionId,
        entityTypeName: 'plantSort',
        entityId: sortId,
        value: String(tomatoId),
    });
    await upsertAttributeValue({
        attributeDefinitionId: sortCompanionDefinitionId,
        entityTypeName: 'plantSort',
        entityId: sortId,
        value: String(marigoldId),
    });
    await upsertAttributeValue({
        attributeDefinitionId: sortAntagonistDefinitionId,
        entityTypeName: 'plantSort',
        entityId: sortId,
        value: String(fennelId),
    });

    const queries = t.mock.method(db._.session, 'prepareQuery');
    const checkReads = (path: string) => {
        const reads = queries.mock.calls.filter(
            ({ arguments: [query] }) =>
                query.params.includes('plant') &&
                query.params.includes('published'),
        );
        assert.equal(reads.length, 1, path);
        t.diagnostic(`${path} prepared ${queries.mock.callCount()} queries`);
        queries.mock.resetCalls();
    };
    const formattedSorts =
        await getEntitiesFormatted<FormattedPlantSortWithRelationships>(
            'plantSort',
        );
    checkReads('list');
    const formattedSort = formattedSorts.find((sort) => sort.id === sortId);
    assert.equal(formattedSort?.information.plant?.id, tomatoId);

    assert.deepEqual(
        formattedSort?.relationships?.companions?.map((plant) => plant.id),
        [basilId, marigoldId],
    );
    assert.deepEqual(
        formattedSort?.relationships?.antagonists?.map((plant) => plant.id),
        [fennelId],
    );

    const page = await getPublishedEntitiesFormattedPage('plantSort', {
        afterId: sortId - 1,
        limit: 2,
    });
    checkReads('page');
    assert.deepEqual(page[0], formattedSort);
    const detail = await getPublishedEntityFormatted(sortId, 'plantSort');
    checkReads('detail');
    assert.deepEqual(detail, formattedSort);
    const singleFormattedSort =
        await getEntityFormatted<FormattedPlantSortWithRelationships>(sortId);
    checkReads('single');
    assert.deepEqual(singleFormattedSort, formattedSort);

    await updateEntity({ id: basilId, state: 'draft' });
    const refreshed =
        await getEntityFormatted<FormattedPlantSortWithRelationships>(sortId);
    assert.deepEqual(
        refreshed.relationships?.companions?.map((plant) => plant.id),
        [marigoldId],
    );

    // With no reference to expand, the relationship builder must load plants itself.
    const parent = (await getEntityRaw(sortId))?.attributes.find(
        (attribute) =>
            attribute.attributeDefinitionId === sortPlantDefinitionId,
    );
    assert.ok(parent);
    await deleteAttributeValue(parent.id);
    queries.mock.resetCalls();
    const direct =
        await getEntityFormatted<FormattedPlantSortWithRelationships>(sortId);
    checkReads('direct relationships only');
    assert.deepEqual(direct.relationships, refreshed.relationships);

    const formattedPlants = await getEntitiesFormatted<FormattedPlant>('plant');
    const fennel = formattedPlants.find((plant) => plant.id === fennelId);
    assert.equal(fennel?.relationships?.antagonists, undefined);
});

test('plant visuals select requested published varieties and effective attributes of published plants', async () => {
    createTestDb();
    const { createPlant } = await createPlantRelationshipTestData();
    await upsertEntityType({ name: 'plantSort', label: 'Plant Sort' });
    const plantId = await createPlant('Visual tomato');
    const spacing = await createAttributeDefinition({
        entityTypeName: 'plant',
        category: 'attributes',
        name: 'seedingDistance',
        label: 'Spacing',
        dataType: 'number',
    });
    await upsertAttributeValue({
        attributeDefinitionId: spacing,
        entityTypeName: 'plant',
        entityId: plantId,
        value: '7.5',
    });
    const reference = await createAttributeDefinition({
        entityTypeName: 'plantSort',
        category: 'information',
        name: 'plant',
        label: 'Plant',
        dataType: 'ref:plant',
    });
    const parent = await createEntity('plantSort');
    await upsertAttributeValue({
        attributeDefinitionId: reference,
        entityTypeName: 'plantSort',
        entityId: parent,
        value: String(plantId),
    });
    const variant = await createEntity('plantSort');
    await updateEntity({ id: variant, parentId: parent, state: 'published' });
    const draft = await createEntity('plantSort');
    const deleted = await createEntity('plantSort');
    await updateEntity({ id: deleted, state: 'published' });
    await deleteEntity(deleted);
    const rows = await getPublishedPlantSortVisuals([
        parent,
        variant,
        plantId,
        draft,
        deleted,
        variant,
    ]);
    assert.deepEqual(
        rows.map((row) => row.id),
        [variant],
    );
    assert.equal(rows[0].plantName, 'Visual tomato');
    assert.equal(rows[0].seedingDistance, 7.5);
    await updateEntity({ id: plantId, state: 'draft' });
    const [withoutPlant] = await getPublishedPlantSortVisuals([variant]);
    assert.equal(withoutPlant.plantName, null);
    assert.equal(withoutPlant.seedingDistance, null);
});

test('plant health read model derives diseases and pests from affected plant refs', async () => {
    createTestDb();
    const { createHealthIssue, createOperation, createPlant } =
        await createPlantHealthTestData();
    const suffix = randomUUID();
    const tomatoId = await createPlant(`Tomato health ${suffix}`);
    const preventionOperationId = await createOperation(`Prevention ${suffix}`);
    const treatmentOperationId = await createOperation(`Treatment ${suffix}`);
    const disease = await createHealthIssue({
        entityTypeName: 'plantDisease',
        name: `Disease ${suffix}`,
    });
    const pest = await createHealthIssue({
        entityTypeName: 'plantPest',
        name: `Pest ${suffix}`,
    });

    await Promise.all([
        upsertAttributeValue({
            attributeDefinitionId:
                disease.definitions.affectedPlantsDefinitionId,
            entityTypeName: 'plantDisease',
            entityId: disease.id,
            value: String(tomatoId),
        }),
        upsertAttributeValue({
            attributeDefinitionId: disease.definitions.preventionDefinitionId,
            entityTypeName: 'plantDisease',
            entityId: disease.id,
            value: String(preventionOperationId),
        }),
        upsertAttributeValue({
            attributeDefinitionId: pest.definitions.affectedPlantsDefinitionId,
            entityTypeName: 'plantPest',
            entityId: pest.id,
            value: String(tomatoId),
        }),
        upsertAttributeValue({
            attributeDefinitionId: pest.definitions.alleviationDefinitionId,
            entityTypeName: 'plantPest',
            entityId: pest.id,
            value: String(treatmentOperationId),
        }),
    ]);

    const symptomFields = await getCommunityEditableFieldsForEntity({
        entityTypeName: 'plantDisease',
        entityId: disease.id,
        sectionKey: 'symptoms',
    });
    assert.equal(symptomFields[0]?.currentValue, `Disease ${suffix} symptoms`);

    const relationshipFields = await getCommunityEditableFieldsForEntity({
        entityTypeName: 'plantDisease',
        entityId: disease.id,
        sectionKey: 'relationships',
    });
    assert.ok(
        relationshipFields[0]?.options?.some(
            (option) => option.value === String(tomatoId),
        ),
    );

    const operationFields = await getCommunityEditableFieldsForEntity({
        entityTypeName: 'plantDisease',
        entityId: disease.id,
        sectionKey: 'operations',
    });
    assert.ok(
        operationFields[0]?.options?.some(
            (option) => option.value === String(preventionOperationId),
        ),
    );

    const formattedPlants =
        await getEntitiesFormatted<FormattedPlantWithHealth>('plant');
    const tomato = formattedPlants.find((plant) => plant.id === tomatoId);

    assert.deepEqual(
        tomato?.health?.diseases?.map((issue) => ({
            id: issue.id,
            kind: issue.kind,
            hasNestedInformation: Boolean(issue.information),
            preventionOperationIds: issue.operations?.prevention?.map(
                (operation) => operation.id,
            ),
        })),
        [
            {
                id: disease.id,
                kind: 'disease',
                hasNestedInformation: false,
                preventionOperationIds: [preventionOperationId],
            },
        ],
    );
    assert.deepEqual(
        tomato?.health?.pests?.map((issue) => ({
            id: issue.id,
            kind: issue.kind,
            alleviationOperationIds: issue.operations?.alleviation?.map(
                (operation) => operation.id,
            ),
        })),
        [
            {
                id: pest.id,
                kind: 'pest',
                alleviationOperationIds: [treatmentOperationId],
            },
        ],
    );

    const formattedTomato =
        await getEntityFormatted<FormattedPlantWithHealth>(tomatoId);
    assert.deepEqual(
        formattedTomato.health?.diseases?.map((issue) => issue.id),
        [disease.id],
    );
});

test('plant health issue formatting filters duplicate, draft, deleted, and invalid refs', async () => {
    createTestDb();
    const { createHealthIssue, createOperation, createPlant } =
        await createPlantHealthTestData();
    const suffix = randomUUID();
    const tomatoName = `Tomato disease target ${suffix}`;
    const tomatoId = await createPlant(tomatoName);
    const draftPlantId = await createPlant(`Draft target ${suffix}`, 'draft');
    const deletedPlantId = await createPlant(`Deleted target ${suffix}`);
    await deleteEntity(deletedPlantId);
    const preventionOperationName = `Prevention operation ${suffix}`;
    const preventionOperationId = await createOperation(
        preventionOperationName,
    );
    const draftOperationId = await createOperation(
        `Draft operation ${suffix}`,
        'draft',
    );
    const disease = await createHealthIssue({
        entityTypeName: 'plantDisease',
        name: `Duplicate filtered disease ${suffix}`,
    });

    await Promise.all([
        upsertAttributeValue({
            attributeDefinitionId:
                disease.definitions.affectedPlantsDefinitionId,
            entityTypeName: 'plantDisease',
            entityId: disease.id,
            value: String(tomatoId),
        }),
        upsertAttributeValue({
            attributeDefinitionId:
                disease.definitions.affectedPlantsDefinitionId,
            entityTypeName: 'plantDisease',
            entityId: disease.id,
            value: String(tomatoId),
        }),
        upsertAttributeValue({
            attributeDefinitionId:
                disease.definitions.affectedPlantsDefinitionId,
            entityTypeName: 'plantDisease',
            entityId: disease.id,
            value: String(draftPlantId),
        }),
        upsertAttributeValue({
            attributeDefinitionId:
                disease.definitions.affectedPlantsDefinitionId,
            entityTypeName: 'plantDisease',
            entityId: disease.id,
            value: String(deletedPlantId),
        }),
        upsertAttributeValue({
            attributeDefinitionId:
                disease.definitions.affectedPlantsDefinitionId,
            entityTypeName: 'plantDisease',
            entityId: disease.id,
            value: '99999999',
        }),
        upsertAttributeValue({
            attributeDefinitionId: disease.definitions.preventionDefinitionId,
            entityTypeName: 'plantDisease',
            entityId: disease.id,
            value: String(preventionOperationId),
        }),
        upsertAttributeValue({
            attributeDefinitionId: disease.definitions.preventionDefinitionId,
            entityTypeName: 'plantDisease',
            entityId: disease.id,
            value: String(preventionOperationId),
        }),
        upsertAttributeValue({
            attributeDefinitionId: disease.definitions.preventionDefinitionId,
            entityTypeName: 'plantDisease',
            entityId: disease.id,
            value: String(draftOperationId),
        }),
        upsertAttributeValue({
            attributeDefinitionId: disease.definitions.preventionDefinitionId,
            entityTypeName: 'plantDisease',
            entityId: disease.id,
            value: '99999999',
        }),
    ]);

    const formattedDisease =
        await getEntityFormatted<FormattedHealthIssueEntity>(disease.id);

    assert.deepEqual(
        formattedDisease.relationships?.affectedPlants?.map((plant) => ({
            id: plant.id,
            name: plant.name,
            hasNestedInformation: Boolean(plant.information),
        })),
        [
            {
                id: tomatoId,
                name: tomatoName,
                hasNestedInformation: false,
            },
        ],
    );
    assert.deepEqual(
        formattedDisease.operations?.prevention?.map((operation) => ({
            id: operation.id,
            name: operation.name,
            hasNestedInformation: Boolean(operation.information),
        })),
        [
            {
                id: preventionOperationId,
                name: preventionOperationName,
                hasNestedInformation: false,
            },
        ],
    );
});

test('CMS generated image attributes are configured by attribute definitions', async () => {
    createTestDb();
    const suffix = randomUUID();
    const entityTypeName = `generated-image-${suffix}`;

    await upsertEntityType({
        name: entityTypeName,
        label: `Generated Image ${suffix}`,
    });

    const nameDefinitionId = await createAttributeDefinition({
        category: 'information',
        name: 'name',
        label: 'Name',
        entityTypeName,
        dataType: 'text',
    });
    await createAttributeDefinition({
        category: 'image',
        name: 'cover',
        label: 'Cover',
        entityTypeName,
        dataType: 'image',
        defaultValue: generatedImageUrlDefaultValue({
            source: 'information.name',
            template: 'https://cdn.example.test/assets/{encodedValue}.webp',
        }),
        display: true,
    });

    const entityId = await createEntity(entityTypeName);
    await upsertAttributeValue({
        attributeDefinitionId: nameDefinitionId,
        entityTypeName,
        entityId,
        value: 'Snow Block',
    });

    const snowImageValue = JSON.stringify({
        url: 'https://cdn.example.test/assets/Snow%20Block.webp',
    });
    let rawEntity = await getEntityRaw(entityId);
    let imageAttribute = rawEntity?.attributes.find(
        (attribute) =>
            attribute.attributeDefinition.category === 'image' &&
            attribute.attributeDefinition.name === 'cover',
    );
    assert.equal(imageAttribute?.value, snowImageValue);

    const nameAttribute = rawEntity?.attributes.find(
        (attribute) => attribute.attributeDefinitionId === nameDefinitionId,
    );
    assert.ok(nameAttribute);

    await upsertAttributeValue({
        id: nameAttribute.id,
        attributeDefinitionId: nameDefinitionId,
        entityTypeName,
        entityId,
        value: 'Water Block',
    });

    const waterImageValue = JSON.stringify({
        url: 'https://cdn.example.test/assets/Water%20Block.webp',
    });
    rawEntity = await getEntityRaw(entityId);
    imageAttribute = rawEntity?.attributes.find(
        (attribute) =>
            attribute.attributeDefinition.category === 'image' &&
            attribute.attributeDefinition.name === 'cover',
    );
    assert.equal(imageAttribute?.value, waterImageValue);

    await deleteAttributeValue(nameAttribute.id);

    rawEntity = await getEntityRaw(entityId);
    imageAttribute = rawEntity?.attributes.find(
        (attribute) =>
            attribute.attributeDefinition.category === 'image' &&
            attribute.attributeDefinition.name === 'cover',
    );
    assert.equal(imageAttribute, undefined);

    const parentEntityId = await createEntity(entityTypeName);
    await upsertAttributeValue({
        attributeDefinitionId: nameDefinitionId,
        entityTypeName,
        entityId: parentEntityId,
        value: 'Parent Block',
    });

    const childEntityId = await createEntity(entityTypeName);
    await updateEntity({ id: childEntityId, parentId: parentEntityId });
    await upsertAttributeValue({
        attributeDefinitionId: nameDefinitionId,
        entityTypeName,
        entityId: childEntityId,
        value: 'Child Block',
    });

    const childRawEntity = await getEntityRaw(childEntityId);
    imageAttribute = childRawEntity?.attributes.find(
        (attribute) =>
            attribute.attributeDefinition.category === 'image' &&
            attribute.attributeDefinition.name === 'cover',
    );
    assert.equal(
        imageAttribute?.value,
        JSON.stringify({
            url: 'https://cdn.example.test/assets/Child%20Block.webp',
        }),
    );

    const childNameAttribute = childRawEntity?.attributes.find(
        (attribute) =>
            attribute.attributeDefinitionId === nameDefinitionId &&
            attribute.entityId === childEntityId,
    );
    assert.ok(childNameAttribute);

    await deleteAttributeValue(childNameAttribute.id);

    const effectiveChildEntity = (await getEntitiesRaw(entityTypeName)).find(
        (entity) => entity.id === childEntityId,
    );
    imageAttribute = effectiveChildEntity?.attributes.find(
        (attribute) =>
            attribute.attributeDefinition.category === 'image' &&
            attribute.attributeDefinition.name === 'cover',
    );
    assert.equal(
        imageAttribute?.value,
        JSON.stringify({
            url: 'https://cdn.example.test/assets/Parent%20Block.webp',
        }),
    );
});

test('transaction-scoped raw entity reads resolve parents through the transaction', async () => {
    createTestDb();
    const suffix = randomUUID();
    const entityTypeName = `tx-parent-inheritance-${suffix}`;

    await upsertEntityType({
        name: entityTypeName,
        label: `Transaction Parent Inheritance ${suffix}`,
    });
    const nameDefinitionId = await createAttributeDefinition({
        category: 'information',
        name: 'name',
        label: 'Name',
        entityTypeName,
        dataType: 'text',
    });
    const parentEntityId = await createEntity(entityTypeName);
    const childEntityId = await createEntity(entityTypeName);
    await updateEntity({ id: childEntityId, parentId: parentEntityId });

    const sideEffects = createAttributeValueMutationSideEffects();
    const inheritedName = await storage().transaction(async (tx) => {
        await upsertAttributeValue(
            {
                attributeDefinitionId: nameDefinitionId,
                entityTypeName,
                entityId: parentEntityId,
                value: 'Uncommitted Parent',
            },
            undefined,
            { db: tx, sideEffects },
        );
        const child = (
            await getEntitiesRaw(entityTypeName, undefined, tx)
        ).find((entity) => entity.id === childEntityId);
        return child?.attributes.find(
            (attribute) => attribute.attributeDefinitionId === nameDefinitionId,
        )?.value;
    });

    await flushAttributeValueMutationSideEffects(sideEffects);

    assert.equal(inheritedName, 'Uncommitted Parent');
});

test('CMS boolean defaults stay virtual until explicitly overridden', async () => {
    createTestDb();
    const suffix = randomUUID();
    const entityTypeName = `boolean-default-${suffix}`;

    await upsertEntityType({
        name: entityTypeName,
        label: `Boolean Default ${suffix}`,
    });

    const appliesToAllTargetsDefinitionId = await createAttributeDefinition({
        category: 'attributes',
        name: 'appliesToAllTargets',
        label: 'Primjenjivo na sve ciljeve',
        entityTypeName,
        dataType: 'boolean',
        defaultValue: 'false',
        display: false,
        required: false,
    });
    const entityId = await createEntity(entityTypeName);

    let rawEntity = await getEntityRaw(entityId);
    let appliesToAllTargets = rawEntity?.attributes.find(
        (attribute) =>
            attribute.attributeDefinitionId === appliesToAllTargetsDefinitionId,
    );
    assert.equal(appliesToAllTargets?.id, 0);
    assert.equal(appliesToAllTargets?.value, 'false');

    let formattedEntity = await getEntityFormatted<{
        attributes?: {
            appliesToAllTargets?: boolean;
        };
    }>(entityId);
    assert.equal(formattedEntity.attributes?.appliesToAllTargets, false);

    await upsertAttributeValue({
        attributeDefinitionId: appliesToAllTargetsDefinitionId,
        entityTypeName,
        entityId,
        value: 'true',
    });

    rawEntity = await getEntityRaw(entityId);
    appliesToAllTargets = rawEntity?.attributes.find(
        (attribute) =>
            attribute.attributeDefinitionId === appliesToAllTargetsDefinitionId,
    );
    assert.notEqual(appliesToAllTargets?.id, 0);
    assert.equal(appliesToAllTargets?.value, 'true');

    formattedEntity = await getEntityFormatted<{
        attributes?: {
            appliesToAllTargets?: boolean;
        };
    }>(entityId);
    assert.equal(formattedEntity.attributes?.appliesToAllTargets, true);
});

test('CMS entity variants inherit parent attributes and allow override reset', async () => {
    createTestDb();
    const suffix = randomUUID();
    const typeName = `variant-sort-${suffix}`;

    await upsertEntityType({ name: typeName, label: `Variant Sort ${suffix}` });

    const nameDefinitionId = await createAttributeDefinition({
        category: 'information',
        name: 'name',
        label: 'Name',
        entityTypeName: typeName,
        dataType: 'text',
    });
    const descriptionDefinitionId = await createAttributeDefinition({
        category: 'information',
        name: 'description',
        label: 'Description',
        entityTypeName: typeName,
        dataType: 'text',
    });

    const baseEntityId = await createEntity(typeName);
    await upsertAttributeValue({
        attributeDefinitionId: nameDefinitionId,
        entityTypeName: typeName,
        entityId: baseEntityId,
        value: 'Base name',
    });
    await upsertAttributeValue({
        attributeDefinitionId: descriptionDefinitionId,
        entityTypeName: typeName,
        entityId: baseEntityId,
        value: 'Base description',
    });
    await updateEntity({ id: baseEntityId, state: 'published' });

    const variantEntityId = await createEntity(typeName);
    await updateEntity({ id: variantEntityId, parentId: baseEntityId });
    await upsertAttributeValue({
        attributeDefinitionId: nameDefinitionId,
        entityTypeName: typeName,
        entityId: variantEntityId,
        value: 'Variant name',
    });
    await updateEntity({ id: variantEntityId, state: 'published' });

    let formattedEntities = await getEntitiesFormatted<FormattedSort>(typeName);
    let variant = formattedEntities.find(
        (entity) => entity.id === variantEntityId,
    );
    assert.equal(variant?.information.name, 'Variant name');
    assert.equal(variant?.information.description, 'Base description');

    const variantRaw = await getEntityRaw(variantEntityId);
    const variantNameAttribute = variantRaw?.attributes.find(
        (attribute) => attribute.attributeDefinitionId === nameDefinitionId,
    );
    assert.ok(variantNameAttribute);

    await deleteAttributeValue(variantNameAttribute.id);

    formattedEntities = await getEntitiesFormatted<FormattedSort>(typeName);
    variant = formattedEntities.find((entity) => entity.id === variantEntityId);
    assert.equal(variant?.information.name, 'Base name');
    assert.equal(variant?.information.description, 'Base description');
});
