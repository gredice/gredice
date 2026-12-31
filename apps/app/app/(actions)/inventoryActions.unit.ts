import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { encodeSelectFieldDataType } from '../../lib/inventoryFieldTypes';

type Values = Record<string, unknown>;
type StockItem = Values & { additionalFields: Values | null };

const status = {
    name: 'status',
    dataType: encodeSelectFieldDataType([
        { value: 'new', label: 'Novo' },
        { value: 'used', label: 'Korišteno' },
    ]),
};
const allFields = [
    status,
    { name: 'organic', dataType: 'boolean' },
    { name: 'weight', dataType: 'number' },
    { name: 'expiresAt', dataType: 'date' },
    { name: 'batch', dataType: 'text' },
];

const savedConfig = {
    id: 3,
    label: 'Sjeme',
    defaultTrackingType: 'pieces',
    statusAttributeName: 'status',
    emptyStatusValue: 'used',
    amountAttributeName: 'weight',
    lowCountThreshold: 5,
};
const savedItem: StockItem = {
    id: 12,
    inventoryConfigId: 3,
    entityId: 40,
    trackingType: 'serialNumber',
    serialNumber: 'SN-1',
    quantity: 0,
    lowCountThreshold: 2,
    notes: 'Stara bilješka',
    additionalFields: null,
};

let config: Values = savedConfig;
let item = savedItem;
let fields = allFields;
const events: Values[] = [];

/** Drizzle leaves a column alone for undefined and empties it for null. */
function written(values: Values) {
    return Object.fromEntries(
        Object.entries(values).filter(([, value]) => value !== undefined),
    );
}

mock.module('@gredice/storage', {
    namedExports: {
        createInventoryConfig: async () => 3,
        createInventoryItem: async (values: StockItem) => {
            item = { ...values, id: 12 };
            return 12;
        },
        createInventoryItemEvent: async (event: Values) => {
            events.push(event);
        },
        createInventoryItemFieldDefinition: async () => {},
        deleteInventoryConfig: async () => {},
        deleteInventoryItem: async () => {},
        deleteInventoryItemEvent: async () => true,
        deleteInventoryItemFieldDefinition: async () => {},
        getInventoryItem: async () => ({
            ...item,
            inventoryConfig: { ...config, fieldDefinitions: fields },
        }),
        getInventoryItemFieldDefinitions: async () => fields,
        updateInventoryConfig: async (values: Values) => {
            config = { ...config, ...written(values) };
        },
        updateInventoryItem: async (values: Values) => {
            item = { ...item, ...written(values) };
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
    namedExports: { auth: async () => {} },
});

const {
    createInventoryItemAction,
    quickAdjustInventoryItemAction,
    updateInventoryConfigAction,
    updateInventoryItemAction,
} = await import('./inventoryActions.ts');

function form(values: Record<string, string>) {
    const data = new FormData();
    for (const [name, value] of Object.entries(values)) {
        data.set(name, value);
    }
    return data;
}

/** What the edit form sends for the saved item when nothing is changed. */
const untouchedForm = {
    entityId: '40',
    trackingType: 'serialNumber',
    serialNumber: 'SN-1',
    quantity: '0',
    notes: 'Stara bilješka',
    lowCountThreshold: '2',
    field_status: '',
    field_organic: '',
    field_weight: '',
    field_expiresAt: '',
    field_batch: '',
};

async function saveItem(changes: Record<string, string>) {
    await assert.rejects(
        updateInventoryItemAction(
            3,
            12,
            form({ ...untouchedForm, ...changes }),
        ),
        /redirect .*\/3$/,
    );
}

test.beforeEach(() => {
    config = savedConfig;
    item = savedItem;
    fields = allFields;
    events.length = 0;
});

test('emptied fields of a stock list are saved as empty', async () => {
    await assert.rejects(
        updateInventoryConfigAction(
            3,
            form({
                label: 'Sjeme',
                defaultTrackingType: 'pieces',
                statusAttributeName: 'none',
                emptyStatusValue: '',
                amountAttributeName: 'none',
                lowCountThreshold: '',
            }),
        ),
        /redirect .*\/3$/,
    );

    assert.deepEqual(config, {
        ...savedConfig,
        statusAttributeName: null,
        emptyStatusValue: null,
        amountAttributeName: null,
        lowCountThreshold: null,
    });
});

test('emptied fields of a stock item are saved as empty', async () => {
    item = {
        ...savedItem,
        additionalFields: {
            status: 'new',
            organic: true,
            weight: 12.5,
            expiresAt: '2027-01-01',
            batch: 'A7',
            removedField: 'stays',
        },
    };

    await saveItem({
        entityId: 'none',
        serialNumber: '',
        notes: '',
        lowCountThreshold: '',
    });

    assert.deepEqual(item, {
        ...savedItem,
        entityId: null,
        serialNumber: null,
        notes: null,
        lowCountThreshold: null,
        additionalFields: {
            status: null,
            organic: null,
            weight: null,
            expiresAt: null,
            batch: null,
            removedField: 'stays',
        },
    });
    assert.equal(events[0]?.previousState, 'new');
    assert.equal(events[0]?.newState, null);
});

test('a serial number the form does not show is kept', async () => {
    const { serialNumber: _, ...withoutSerialNumber } = untouchedForm;
    await assert.rejects(
        updateInventoryItemAction(
            3,
            12,
            form({ ...withoutSerialNumber, trackingType: 'pieces' }),
        ),
        /redirect/,
    );

    assert.equal(item.serialNumber, 'SN-1');
});

test('changing only the note of a used up item changes nothing else', async () => {
    await saveItem({ notes: 'Nova bilješka' });

    assert.deepEqual(item, { ...savedItem, notes: 'Nova bilješka' });
    assert.deepEqual(events, [
        {
            inventoryItemId: 12,
            action: 'updated',
            previousQuantity: 0,
            newQuantity: 0,
            previousState: null,
            newState: null,
            notes: 'Nova bilješka',
        },
    ]);
});

test('an item that is used up is saved with quantity 0', async () => {
    item = { ...savedItem, quantity: 5 };

    await saveItem({ quantity: '0' });

    assert.equal(item.quantity, 0);
    assert.equal(events.length, 1);
    assert.equal(events[0]?.previousQuantity, 5);
    assert.equal(events[0]?.newQuantity, 0);
});

test('an emptied quantity keeps the saved one', async () => {
    item = { ...savedItem, quantity: 5 };

    await saveItem({ quantity: '' });

    assert.equal(item.quantity, 5);
});

test('a choice the stock list does not have is refused', async () => {
    await assert.rejects(
        updateInventoryItemAction(
            3,
            12,
            form({ ...untouchedForm, field_status: 'lost' }),
        ),
        /Unknown value for select field "status"/,
    );

    assert.equal(item, savedItem);
    assert.deepEqual(events, []);
});

test('filled fields of a stock item are saved by their type', async () => {
    await saveItem({
        entityId: '41',
        quantity: '7',
        field_status: 'used',
        field_organic: 'false',
        field_weight: '0',
        field_batch: ' A 7 ',
    });

    assert.equal(item.entityId, 41);
    assert.equal(item.quantity, 7);
    assert.deepEqual(item.additionalFields, {
        status: 'used',
        organic: false,
        weight: 0,
        batch: ' A 7 ',
    });
    assert.equal(events[0]?.newState, 'used');
});

test('a new item stores nothing for a choice nobody made', async () => {
    await assert.rejects(
        createInventoryItemAction(
            3,
            form({
                entityId: 'none',
                trackingType: 'pieces',
                quantity: '1',
                notes: '',
                field_status: '',
                field_organic: '',
                field_weight: '',
                field_batch: 'A7',
            }),
        ),
        /redirect .*\/3$/,
    );

    assert.deepEqual(item.additionalFields, { batch: 'A7' });
    assert.equal(events[0]?.action, 'created');
    assert.equal(events[0]?.newState, null);
});

test('a quick change of the quantity leaves an unset status alone', async () => {
    await quickAdjustInventoryItemAction(
        3,
        12,
        form({ quantity: '4', state: '', notes: '' }),
    );

    assert.deepEqual(item, { ...savedItem, quantity: 4 });
    assert.deepEqual(events, [
        {
            inventoryItemId: 12,
            action: 'quick-adjustment',
            previousQuantity: 0,
            newQuantity: 4,
            previousState: null,
            newState: null,
            notes: null,
        },
    ]);
});

for (const [dataType, saved, sent, changed] of [
    ['boolean', true, 'true', 'false'],
    ['number', 5, '5', '6'],
] as const) {
    test(`a quick change keeps a ${dataType} status and its type`, async () => {
        fields = [{ name: 'status', dataType }];
        item = { ...savedItem, additionalFields: { status: saved } };

        await quickAdjustInventoryItemAction(
            3,
            12,
            form({ quantity: '4', state: sent }),
        );
        assert.deepEqual(item.additionalFields, { status: saved });
        assert.equal(events[0]?.previousState, sent);
        assert.equal(events[0]?.newState, sent);

        await quickAdjustInventoryItemAction(
            3,
            12,
            form({ quantity: '4', state: changed }),
        );
        assert.equal(typeof item.additionalFields?.status, typeof saved);
        assert.equal(events[1]?.newState, changed);
    });
}

test('a quick change can empty the status', async () => {
    item = { ...savedItem, additionalFields: { status: 'new', batch: 'A7' } };

    await quickAdjustInventoryItemAction(
        3,
        12,
        form({ quantity: '0', state: '' }),
    );

    assert.deepEqual(item.additionalFields, { status: null, batch: 'A7' });
    assert.equal(events[0]?.previousState, 'new');
    assert.equal(events[0]?.newState, null);
});

test('a quick change without a status field keeps the saved status', async () => {
    item = { ...savedItem, additionalFields: { status: 'new' } };

    await quickAdjustInventoryItemAction(3, 12, form({ quantity: '4' }));

    assert.deepEqual(item.additionalFields, { status: 'new' });
    assert.equal(events[0]?.newState, 'new');
});
