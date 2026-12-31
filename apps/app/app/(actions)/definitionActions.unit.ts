import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';

type Values = Record<string, unknown>;

const saved: Values[] = [];
const created: Values[] = [];
const categories = [
    { id: 1, name: 'information', label: 'Informacije', isDeleted: false },
    { id: 2, name: 'attributes', label: 'Svojstva', isDeleted: false },
    { id: 3, name: 'stara', label: 'Stara', isDeleted: true },
].map((category) => ({ ...category, entityTypeName: 'plant' }));
const definitions = [
    { id: 30, category: 'nestala', name: 'height' },
    { id: 32, category: 'information', name: 'height' },
    { id: 33, category: 'attributes', name: 'color' },
];

mock.module('@gredice/storage', {
    namedExports: {
        createAttributeDefinition: async (definition: Values) => {
            created.push(definition);
            return 31;
        },
        createAttributeDefinitionCategory: async (category: Values) =>
            created.push(category),
        deleteAttributeDefinition: async () => {},
        getAttributeDefinition: async () => ({
            id: 30,
            category: 'nestala',
            entityTypeName: 'plant',
            name: 'height',
        }),
        getAttributeDefinitionCategories: async () => categories,
        getAttributeDefinitions: async () => definitions,
        updateAttributeDefinition: async (definition: Values) =>
            saved.push(definition),
        updateAttributeDefinitionCategory: async (category: Values) =>
            saved.push(category),
    },
});
mock.module('next/cache', { namedExports: { revalidatePath: () => {} } });
mock.module('next/navigation', { namedExports: { redirect: () => {} } });
mock.module('../../lib/auth/auth.ts', {
    namedExports: { auth: async () => {} },
});
mock.module('../../lib/revalidation/publicDirectoryPages.ts', {
    namedExports: {
        revalidatePublicDirectoryPagesForEntityType: async () => {},
    },
});

const {
    createAttributeDefinitionCategoryFromForm,
    upsertAttributeDefinition,
    upsertAttributeDefinitionCategory,
} = await import('./definitionActions.ts');

const keyIsFixed = /Oznaka se ne može mijenjati/;

function createCategory(name: string, label: string) {
    const form = new FormData();
    form.set('name', name);
    form.set('label', label);
    return createAttributeDefinitionCategoryFromForm('plant', form);
}

beforeEach(() => {
    saved.length = 0;
    created.length = 0;
});

test('the key of an attribute stays, everything else can change', async () => {
    await assert.rejects(
        upsertAttributeDefinition({ id: 30, name: 'visina' }),
        keyIsFixed,
    );
    await assert.rejects(
        upsertAttributeDefinition({ id: 30, entityTypeName: 'seed' }),
        keyIsFixed,
    );
    assert.deepEqual(saved, []);

    await upsertAttributeDefinition({
        id: 30,
        name: 'height',
        label: 'Visina',
    });
    assert.deepEqual(saved, [{ id: 30, name: 'height', label: 'Visina' }]);
});

test('an attribute only moves to a category that exists', async () => {
    for (const category of ['Svojstva', 'stara']) {
        await assert.rejects(
            upsertAttributeDefinition({ id: 30, category }),
            /Odabrana kategorija ne postoji/,
        );
    }
    assert.deepEqual(saved, []);

    // Its category is gone, which must not stop other changes.
    await upsertAttributeDefinition({ id: 30, category: 'nestala' });
    await upsertAttributeDefinition({ id: 30, category: 'attributes' });
    assert.deepEqual(saved, [
        { id: 30, category: 'nestala' },
        { id: 30, category: 'attributes' },
    ]);
});

test('an attribute does not move next to one with the same key', async () => {
    assert.deepEqual(
        await upsertAttributeDefinition({ id: 30, category: 'information' }),
        {
            id: 30,
            message:
                'Kategorija „Informacije” već ima atribut s oznakom „height”.',
        },
    );
    assert.deepEqual(saved, []);

    assert.deepEqual(
        await upsertAttributeDefinition({ id: 30, category: 'attributes' }),
        { id: 30 },
    );
    assert.deepEqual(saved, [{ id: 30, category: 'attributes' }]);
});

test('the key of an attribute category stays', async () => {
    await assert.rejects(
        upsertAttributeDefinitionCategory({ id: 2, name: 'svojstva' }),
        keyIsFixed,
    );
    assert.deepEqual(saved, []);

    await upsertAttributeDefinitionCategory({ id: 2, label: 'Osobine' });
    assert.deepEqual(saved, [{ id: 2, label: 'Osobine' }]);
});

test('a new attribute and a new category still choose their key', async () => {
    const attribute = {
        category: 'attributes',
        dataType: 'text',
        entityTypeName: 'plant',
        label: 'Boja',
        name: 'color',
    };
    const category = {
        entityTypeName: 'plant',
        label: 'Sadnja',
        name: 'planting',
    };

    assert.deepEqual(await upsertAttributeDefinition(attribute), { id: 31 });
    await upsertAttributeDefinitionCategory(category);
    assert.deepEqual(created, [attribute, category]);
});

test('a new category needs a key and a label', async () => {
    for (const [name, label] of [
        ['', ''],
        ['  ', 'Sadnja'],
        ['planting', ' '],
    ]) {
        assert.deepEqual(await createCategory(name, label), {
            success: false,
            message: 'Upiši naziv i labelu.',
        });
    }
    assert.deepEqual(created, []);
});

test('a new category cannot take a key its record type already has', async () => {
    assert.deepEqual(await createCategory(' attributes ', 'Osobine'), {
        success: false,
        message: 'Naziv „attributes” već ima kategorija „Svojstva”.',
    });
    assert.deepEqual(created, []);

    // The key of a deleted category is free again.
    for (const name of [' planting ', 'stara']) {
        assert.deepEqual(await createCategory(name, ' Sadnja '), {
            success: true,
            message: null,
        });
    }
    assert.deepEqual(created, [
        { entityTypeName: 'plant', label: 'Sadnja', name: 'planting' },
        { entityTypeName: 'plant', label: 'Sadnja', name: 'stara' },
    ]);
});
