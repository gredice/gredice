import assert from 'node:assert/strict';
import test from 'node:test';
import {
    attributeDefinitions,
    attributeValues,
    entities,
    entityTypes,
    events,
    getAttributeDefinitions,
    getPublicPriceCatalog,
    getPublishedPriceList,
    getPublishedPriceListArchive,
    getPublishedPriceLists,
    publishPublicPriceList,
    storage,
} from '@gredice/storage';
import { eq, inArray } from 'drizzle-orm';
import { createTestDb } from './testDb';

test('publication supports parentless sorts, deduplicates prices and preserves older downloads after changes', async (t) => {
    createTestDb();
    const entityTypeName = 'plantSort';
    const incompleteTypes = ['plant', 'plantSort', 'operation', 'hqLocations'];
    await storage()
        .insert(entityTypes)
        .values(incompleteTypes.map((name) => ({ name, label: name })))
        .onConflictDoNothing();
    const incomplete = await storage()
        .insert(entities)
        .values(
            incompleteTypes.map((name) => ({
                entityTypeName: name,
                state: 'published',
            })),
        )
        .returning();
    t.after(async () => {
        await storage()
            .delete(entities)
            .where(
                inArray(
                    entities.id,
                    incomplete.map((entry) => entry.id),
                ),
            );
    });
    const catalog = await getPublicPriceCatalog();
    assert.ok(
        incomplete.every(
            (entry) => !catalog.some((price) => price.entityId === entry.id),
        ),
    );
    const existingDefinitions = await getAttributeDefinitions(entityTypeName);
    const definitions = [];
    for (const definition of [
        { category: 'information', name: 'name', dataType: 'text' },
        { category: 'prices', name: 'perPlant', dataType: 'number' },
    ]) {
        const existing = existingDefinitions.find(
            (entry) =>
                entry.category === definition.category &&
                entry.name === definition.name,
        );
        if (existing) {
            definitions.push(existing);
        } else {
            const [created] = await storage()
                .insert(attributeDefinitions)
                .values({
                    ...definition,
                    entityTypeName,
                    label: definition.name,
                })
                .returning();
            definitions.push(created);
        }
    }
    const [sort] = await storage()
        .insert(entities)
        .values({
            entityTypeName,
            state: 'published',
        })
        .returning();
    t.after(async () => {
        await storage()
            .delete(attributeValues)
            .where(eq(attributeValues.entityId, sort.id));
        await storage().delete(entities).where(eq(entities.id, sort.id));
    });
    const [, price] = await storage()
        .insert(attributeValues)
        .values(
            definitions.map((definition) => ({
                entityId: sort.id,
                entityTypeName,
                attributeDefinitionId: definition.id,
                value:
                    definition.name === 'name'
                        ? 'Samostalna sorta za cjenik'
                        : '2.50',
            })),
        )
        .returning();
    const first = await publishPublicPriceList();
    const again = await publishPublicPriceList();
    assert.equal(first.id, again.id);
    assert.equal(first.csv, again.csv);
    assert.match(
        first.filename,
        new RegExp(
            `^86171547809_web_Ulica-Julija-Knifera-3-Zagreb_GREDICE_USLUGE_${first.id}_\\d{8}_\\d{4}\\.csv$`,
        ),
    );
    assert.ok(
        first.csv.startsWith(
            '\uFEFF"Naziv usluge";"Maloprodajna cijena";"Posebni oblik prodaje";"Bazna cijena";',
        ),
    );
    assert.ok(first.csv.includes('Uzgoj: Samostalna sorta za cjenik'));
    assert.ok(first.csv.includes(`"plantSort:${sort.id}";"sadnja";"EUR"`));
    assert.deepEqual(await getPublishedPriceList(first.id), first);
    await storage()
        .update(attributeValues)
        .set({ value: '3.50' })
        .where(eq(attributeValues.id, price.id));
    const changed = await publishPublicPriceList();
    assert.notEqual(changed.id, first.id);
    assert.notEqual(changed.csv, first.csv);
    assert.deepEqual(await getPublishedPriceList(), changed);
    assert.deepEqual(await getPublishedPriceList(first.id), first);
});

test('the archive retains 30 days of publications and 15 days after replacement across a long gap', async () => {
    createTestDb();
    const publication = (csv: string, date: string) => ({
        type: 'pricing.catalog.published',
        aggregateId: 'public-service-price-list',
        version: 1,
        data: { csv, day: date.slice(0, 10) },
        createdAt: new Date(date),
    });
    const replacement = '2026-02-10T12:00:00Z';
    const update = '2026-02-11T12:00:00Z';
    const [old, privateEvent, otherList, first, second, current] =
        await storage()
            .insert(events)
            .values([
                publication('old', '2026-01-01'),
                {
                    ...publication('private', '2026-02-09'),
                    type: 'account.private',
                },
                { ...publication('other', '2026-02-09'), aggregateId: 'other' },
                publication('first', replacement),
                publication('second', update),
                publication('current', update),
            ])
            .returning();

    async function checkArchive(at: string, expected: number[]) {
        const now = new Date(at);
        const index = await getPublishedPriceListArchive(now);
        const archive = await getPublishedPriceLists(now);
        assert.deepEqual(
            index.map((entry) => entry.id),
            expected,
        );
        assert.deepEqual(
            index,
            archive.map(({ id, createdAt }) => ({ id, createdAt })),
        );
    }

    // A future publication in the same cache day cannot replace the current list.
    await checkArchive('2026-02-10T11:59:59Z', [old.id]);
    await checkArchive(replacement, [first.id, old.id]);

    // Later publications do not restart the old list's replacement clock.
    const recent = [current.id, second.id, first.id];
    await checkArchive('2026-02-25T12:00:00Z', [...recent, old.id]);
    await checkArchive('2026-02-25T12:00:00.001Z', recent);
    await checkArchive('2026-03-12T12:00:00Z', recent);
    await checkArchive('2026-03-12T12:00:00.001Z', [current.id, second.id]);
    await checkArchive('2026-03-13T12:00:00.001Z', [current.id]);

    const legacy = await getPublishedPriceList(old.id);
    assert.equal(legacy?.csv, 'old');
    assert.equal(
        legacy?.filename,
        `web_Ulica-Julija-Knifera-3-Zagreb_GREDICE_${old.id}_20260101T000000000Z.csv`,
    );
    assert.equal(await getPublishedPriceList(privateEvent.id), null);
    assert.equal(await getPublishedPriceList(otherList.id), null);
});
