import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { winterCollection } from '@gredice/js/winterCollection';
import {
    createAttributeDefinition,
    getAttributeDefinitions,
    getEntityRaw,
    updateEntity,
    upsertAttributeValue,
    upsertEntityType,
} from '@gredice/storage';
import { createNamedEntity } from '../scripts/lib/createNamedEntity';
import { publishDraftBlocks } from '../scripts/lib/publishDraftBlocks';
import { getDraftBlockSpecs } from '../scripts/lib/upsertDraftBlockEntities';
import { createTestDb } from './testDb';

const blocks = winterCollection.filter(({ name }) =>
    ['WinterSled', 'WinterFox'].includes(name),
);

/** Serves the assets of this checkout, as a finished deployment would. */
const deployed: typeof fetch = async (input) => {
    const { origin, pathname } = new URL(String(input));
    const app = origin === 'https://www.gredice.com' ? 'www' : 'garden';
    return new Response(
        await readFile(
            new URL(`../../../apps/${app}/public${pathname}`, import.meta.url),
        ),
    );
};

async function createDrafts() {
    await upsertEntityType({ name: 'block', label: 'Blok' });
    const specs = getDraftBlockSpecs(blocks);
    const [firstSpec] = specs;
    assert.ok(firstSpec);
    for (const path of Object.keys(firstSpec.attributes)) {
        const [category, name] = path.split('.');
        assert.ok(category && name);
        await createAttributeDefinition({
            category,
            name,
            label: name,
            entityTypeName: 'block',
            dataType: 'text',
        });
    }
    const definitions = new Map(
        (await getAttributeDefinitions('block')).map((definition) => [
            `${definition.category}.${definition.name}`,
            definition,
        ]),
    );
    const ids: number[] = [];
    for (const spec of specs) {
        const nameDefinition = definitions.get('information.name');
        assert.ok(nameDefinition);
        const entityId = await createNamedEntity({
            entityTypeName: 'block',
            name: spec.name,
            nameDefinition,
        });
        ids.push(entityId);
        for (const [path, value] of Object.entries(spec.attributes)) {
            const definition = definitions.get(path);
            assert.ok(definition);
            if (path === 'information.name') continue;
            await upsertAttributeValue({
                entityId,
                entityTypeName: 'block',
                attributeDefinitionId: definition.id,
                order: definition.order,
                value,
            });
        }
    }
    return { ids, definitions };
}

test('publishes reviewed drafts only when every one of them is ready', async (t) => {
    createTestDb();
    t.mock.method(console, 'log', () => undefined);
    const { ids, definitions } = await createDrafts();
    const [sledId, foxId] = ids;
    assert.ok(sledId && foxId);
    const states = () =>
        Promise.all(ids.map(async (id) => (await getEntityRaw(id))?.state));

    // Checking is the default and writes nothing.
    await publishDraftBlocks(blocks, { args: [], read: deployed });
    assert.deepEqual(await states(), ['draft', 'draft']);

    // One image that is not deployed yet holds back the whole collection.
    await assert.rejects(
        publishDraftBlocks(blocks, {
            args: ['--publish'],
            read: async (input) =>
                String(input).endsWith('/blocks/WinterFox_2.webp')
                    ? new Response('older picture')
                    : deployed(input),
        }),
        /Nothing was published\.\nnot deployed: \S*WinterFox_2\.webp/u,
    );
    assert.deepEqual(await states(), ['draft', 'draft']);

    // So does a draft that someone changed after the review.
    const price = definitions.get('prices.sunflowers');
    assert.ok(price);
    const storedPrice = (await getEntityRaw(foxId))?.attributes.find(
        ({ attributeDefinitionId }) => attributeDefinitionId === price.id,
    );
    assert.ok(storedPrice);
    const setPrice = (value: string) =>
        upsertAttributeValue({
            id: storedPrice.id,
            entityId: foxId,
            entityTypeName: 'block',
            attributeDefinitionId: price.id,
            order: price.order,
            value,
        });
    await setPrice('1');
    await assert.rejects(
        publishDraftBlocks(blocks, { args: ['--publish'], read: deployed }),
        /WinterFox: prices\.sunflowers differs/u,
    );
    assert.deepEqual(await states(), ['draft', 'draft']);
    await setPrice('500');

    // A run that stopped half way is finished by the next one.
    await updateEntity({ id: sledId, state: 'published' });
    await publishDraftBlocks(blocks, { args: ['--publish'], read: deployed });
    assert.deepEqual(await states(), ['published', 'published']);
});

test('compares the public directory with the source', async (t) => {
    t.mock.method(console, 'log', () => undefined);
    const rows = blocks.map((block, index) => ({
        id: 900 + index,
        information: { ...block.information, name: block.name },
        attributes: block.attributes,
        prices: { sunflowers: block.sunflowers },
        image: {
            cover: {
                url: `https://www.gredice.com/assets/blocks/${block.name}.webp`,
            },
        },
    }));
    // One row a page, so the second one is found only by following the cursor.
    const directory =
        (items: typeof rows): typeof fetch =>
        async (input) => {
            const page = Number(
                new URL(String(input)).searchParams.get('cursor') ?? 0,
            );
            return Response.json({
                items: items.slice(page, page + 1),
                nextCursor: page + 1 < items.length ? String(page + 1) : null,
            });
        };
    await publishDraftBlocks(blocks, {
        args: ['--verify'],
        read: directory(rows),
    });
    await assert.rejects(
        publishDraftBlocks(blocks, {
            args: ['--verify'],
            read: directory(rows.slice(0, 1)),
        }),
        /does not match/u,
    );
});
