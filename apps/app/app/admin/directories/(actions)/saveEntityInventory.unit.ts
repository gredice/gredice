import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';

const stockList = {
    id: 3,
    defaultTrackingType: 'pieces',
    statusAttributeName: 'status',
};
const savedItem = {
    id: 12,
    entityId: 7,
    quantity: 5,
    notes: 'Polica 2',
    additionalFields: { status: 'novo' },
};
const newerItem = { ...savedItem, id: 20, quantity: 1, notes: 'Kutija 5' };

const events: unknown[] = [];
const saves: unknown[] = [];
let list: typeof stockList | undefined = stockList;
/** The items of the list, the newest first. */
let stored: (Omit<typeof savedItem, 'notes'> & { notes: string | null })[] = [
    savedItem,
];

mock.module('@gredice/storage', {
    namedExports: {
        getInventoryConfigByEntityTypeName: async () => list,
        getInventoryItemsByConfig: async () => stored,
        createInventoryItem: async (item: unknown) => {
            saves.push(item);
            return 12;
        },
        updateInventoryItem: async (item: unknown) => saves.push(item),
        createInventoryItemEvent: async (event: unknown) => events.push(event),
    },
});
mock.module('next/cache', { namedExports: { revalidatePath: () => {} } });
mock.module('../../../../lib/auth/auth.ts', {
    namedExports: { auth: async () => {} },
});

const { saveEntityInventory } = await import('./saveEntityInventory.ts');

const noStock = { quantity: '0', notes: '' };

/** What the card sends when it was opened with the `opened` texts. */
function stockForm(
    quantity: string,
    notes: string,
    opened = { quantity: '5', notes: 'Polica 2' },
) {
    const form = new FormData();
    form.set('openedQuantity', opened.quantity);
    form.set('openedNotes', opened.notes);
    form.set('quantity', quantity);
    form.set('notes', notes);
    return form;
}

beforeEach(() => {
    events.length = 0;
    saves.length = 0;
    list = stockList;
    stored = [savedItem];
});

test('a changed quantity is saved and added to the history', async () => {
    const result = await saveEntityInventory(
        'plantSort',
        7,
        12,
        stockForm('0', 'Polica 2'),
    );

    assert.deepEqual(result, { success: true, message: null });
    assert.deepEqual(saves, [{ id: 12, quantity: 0, notes: 'Polica 2' }]);
    assert.deepEqual(events, [
        {
            inventoryItemId: 12,
            action: 'updated',
            previousQuantity: 5,
            newQuantity: 0,
            previousState: 'novo',
            newState: 'novo',
            notes: 'Polica 2',
        },
    ]);
});

test('an emptied note is removed', async () => {
    await saveEntityInventory('plantSort', 7, 12, stockForm('5', ''));

    assert.deepEqual(saves, [{ id: 12, notes: null }]);
    assert.deepEqual(events, []);
});

test('saving without a change adds nothing to the history', async () => {
    await saveEntityInventory('plantSort', 7, 12, stockForm('5', 'Polica 2'));
    await saveEntityInventory('plantSort', 7, 12, stockForm('', 'Polica 2'));
    // Somebody else has already saved the same number.
    stored = [{ ...savedItem, quantity: 3 }];
    await saveEntityInventory('plantSort', 7, 12, stockForm('3', 'Polica 2'));

    assert.deepEqual(saves, []);
    assert.deepEqual(events, []);
});

test('the first stock of a record is added to the history', async () => {
    stored = [];
    await saveEntityInventory(
        'plantSort',
        7,
        null,
        stockForm('3', '', noStock),
    );

    assert.deepEqual(saves, [
        {
            inventoryConfigId: 3,
            entityId: 7,
            trackingType: 'pieces',
            quantity: 3,
            notes: null,
        },
    ]);
    assert.deepEqual(events, [
        {
            inventoryItemId: 12,
            action: 'created',
            previousQuantity: null,
            newQuantity: 3,
            previousState: null,
            newState: null,
            notes: null,
        },
    ]);
});

test('only the item on the card is saved, not a newer one of the record', async () => {
    stored = [newerItem, savedItem];
    await saveEntityInventory('plantSort', 7, 12, stockForm('4', 'Polica 3'));

    assert.deepEqual(saves, [{ id: 12, quantity: 4, notes: 'Polica 3' }]);
    assert.deepEqual(events, [
        {
            inventoryItemId: 12,
            action: 'updated',
            previousQuantity: 5,
            newQuantity: 4,
            previousState: 'novo',
            newState: 'novo',
            notes: 'Polica 3',
        },
    ]);
});

for (const [what, items] of [
    ['was deleted', []],
    ['was deleted and the record has another one', [newerItem]],
    ['was moved to another record', [{ ...savedItem, entityId: 8 }, newerItem]],
] as const) {
    test(`nothing is saved when the item on the card ${what}`, async () => {
        stored = [...items];
        const result = await saveEntityInventory(
            'plantSort',
            7,
            12,
            stockForm('0', 'Polica 3'),
        );

        assert.deepEqual(result, {
            success: false,
            message: 'Ova zaliha više ne postoji. Osvježi stranicu.',
        });
        assert.deepEqual(saves, []);
        assert.deepEqual(events, []);
    });
}

test('nothing is saved into a stock list that was deleted', async () => {
    list = undefined;

    for (const itemId of [12, null]) {
        const result = await saveEntityInventory(
            'plantSort',
            7,
            itemId,
            stockForm('4', 'Polica 2'),
        );
        assert.equal(result.success, false);
    }
    assert.deepEqual(saves, []);
    assert.deepEqual(events, []);
});

test('stock that was added meanwhile is not changed or doubled', async () => {
    const result = await saveEntityInventory(
        'plantSort',
        7,
        null,
        stockForm('3', '', noStock),
    );

    assert.deepEqual(result, {
        success: false,
        message:
            'Za ovaj zapis je u međuvremenu dodana zaliha. Osvježi stranicu.',
    });
    assert.deepEqual(saves, []);
    assert.deepEqual(events, []);
});

test('a changed note leaves a quantity that changed meanwhile alone', async () => {
    stored = [{ ...savedItem, quantity: 3 }];
    await saveEntityInventory('plantSort', 7, 12, stockForm('5', 'Polica 3'));

    assert.deepEqual(saves, [{ id: 12, notes: 'Polica 3' }]);
    assert.deepEqual(events, []);
});

test('a changed quantity leaves a note that changed meanwhile alone', async () => {
    for (const notes of ['Kutija 9', null]) {
        stored = [{ ...savedItem, notes }];
        await saveEntityInventory(
            'plantSort',
            7,
            12,
            stockForm('4', 'Polica 2'),
        );
    }

    assert.deepEqual(saves, [
        { id: 12, quantity: 4, notes: 'Kutija 9' },
        { id: 12, quantity: 4, notes: null },
    ]);
});

test('the history starts from the quantity in stock, not on the page', async () => {
    stored = [{ ...savedItem, quantity: 3 }];
    await saveEntityInventory('plantSort', 7, 12, stockForm('4', 'Polica 2'));

    assert.deepEqual(events, [
        {
            inventoryItemId: 12,
            action: 'updated',
            previousQuantity: 3,
            newQuantity: 4,
            previousState: 'novo',
            newState: 'novo',
            notes: 'Polica 2',
        },
    ]);
});
