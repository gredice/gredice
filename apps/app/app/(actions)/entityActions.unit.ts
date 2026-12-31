import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';

const storage = await import('@gredice/storage');

type Values = Record<string, unknown>;

const plantType = {
    id: 5,
    name: 'plant',
    label: 'Biljke',
    icon: 'Sprout',
    categoryId: 2,
};
const savedTypes: Values[] = [];
const rows: Values[] = [];
// Stands for a missing value that has a default, it is in no row yet.
const missingValue = { id: 0, attributeDefinitionId: 30, value: '5' };

mock.module('@gredice/storage', {
    namedExports: {
        ...storage,
        getEntityTypes: async () => [plantType],
        upsertEntityType: async (type: Values) => savedTypes.push(type),
        getEntityRaw: async (id: number) =>
            id === 7
                ? {
                      id,
                      entityTypeName: 'plant',
                      attributes: rows.length > 0 ? rows : [missingValue],
                  }
                : null,
        upsertAttributeValue: async (value: Values) => {
            const row = rows.find(({ id }) => id === value.id);
            if (row) {
                Object.assign(row, value);
            } else {
                rows.push({ ...value, id: rows.length + 1 });
            }
        },
    },
});
mock.module('next/cache', { namedExports: { revalidatePath: () => {} } });
mock.module('next/navigation', {
    namedExports: {
        redirect: (path: string) => {
            throw new Error(`redirect ${path}`);
        },
    },
});
mock.module('../../lib/auth/auth.ts', {
    namedExports: {
        auth: async () => ({ userId: 'admin-1', user: { userName: 'Ana' } }),
    },
});
mock.module('../../lib/revalidation/publicDirectoryPages.ts', {
    namedExports: {
        revalidatePublicDirectoryPagesForEntityType: async () => {},
        revalidatePublicDirectoryPagesForEntityTypes: async () => {},
    },
});

const { handleValueSave, updateEntityTypeFromEditPage } = await import(
    './entityActions.ts'
);

function typeForm(changes: Record<string, string> = {}) {
    const form = new FormData();
    const values = {
        id: '5',
        name: 'plant',
        label: 'Biljke',
        icon: 'Sprout',
        categoryId: '2',
        isRoot: 'true',
        inventorySourceAttributeDefinitionId: 'none',
        ...changes,
    };
    for (const [name, value] of Object.entries(values)) {
        form.set(name, value);
    }
    return form;
}

const companion: Parameters<typeof handleValueSave>[2] = {
    id: 30,
    category: 'attributes',
    createdAt: new Date(),
    dataType: 'ref:plant',
    defaultValue: null,
    description: null,
    display: false,
    entityTypeName: 'plant',
    isDeleted: false,
    label: 'Slična biljka',
    multiple: false,
    name: 'similar',
    order: null,
    required: false,
    unit: null,
    updatedAt: new Date(),
};

beforeEach(() => {
    savedTypes.length = 0;
    rows.length = 0;
});

test('"Bez kategorije" removes the category of a record type', async () => {
    await assert.rejects(
        updateEntityTypeFromEditPage(typeForm({ categoryId: 'none' })),
        { message: 'redirect /admin/directories/plant' },
    );
    assert.equal(savedTypes[0]?.categoryId, null);

    await assert.rejects(updateEntityTypeFromEditPage(typeForm()));
    assert.equal(savedTypes[1]?.categoryId, 2);
});

test('a page opened before the key became read-only cannot change it', async () => {
    await assert.rejects(
        updateEntityTypeFromEditPage(typeForm({ name: 'biljka' })),
        /Naziv tipa zapisa ne može se mijenjati/,
    );
    assert.deepEqual(savedTypes, []);

    await assert.rejects(updateEntityTypeFromEditPage(typeForm()), {
        message: 'redirect /admin/directories/plant',
    });
    assert.equal('name' in (savedTypes[0] ?? {}), false);
});

test('a reference that cannot be saved comes back with the reason', async () => {
    assert.deepEqual(await handleValueSave('plant', 7, companion, 1, '99'), {
        success: false,
        message: 'Odabrani povezani zapis nije pronađen.',
    });
    assert.deepEqual(await handleValueSave('plant', 7, companion, 1, '7'), {
        success: false,
        message: 'Zapis ne može biti povezan sam sa sobom.',
    });
    assert.deepEqual(rows, []);
});

test('two saves before the page refreshes change one row', async () => {
    const height = { ...companion, dataType: 'number', name: 'height' };
    const photos = { ...height, id: 31, multiple: true, name: 'photos' };
    const stored = () => rows.map(({ id, value }) => [id, value]);

    await handleValueSave('plant', 7, height, undefined, '1');
    await handleValueSave('plant', 7, height, undefined, '2');
    assert.deepEqual(stored(), [[1, '2']]);

    // „Dodaj” still adds a row each time.
    await handleValueSave('plant', 7, photos);
    await handleValueSave('plant', 7, photos);
    assert.deepEqual(stored(), [
        [1, '2'],
        [2, null],
        [3, null],
    ]);
});
