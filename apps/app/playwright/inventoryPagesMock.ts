import type * as storage from '@gredice/storage';
import { encodeSelectFieldDataType } from '../lib/inventoryFieldTypes';

type StockItem = NonNullable<
    Awaited<ReturnType<typeof storage.getInventoryItem>>
>;
type StockList = StockItem['inventoryConfig'];
type StockField = StockList['fieldDefinitions'][number];

const saved = {
    createdAt: new Date('2026-12-01T12:00:00Z'),
    updatedAt: new Date('2026-12-01T12:00:00Z'),
    isDeleted: false,
};

function field(
    id: number,
    name: string,
    label: string,
    dataType: string,
    required = false,
): StockField {
    return {
        ...saved,
        id,
        inventoryConfigId: 3,
        name,
        label,
        dataType,
        required,
        order: null,
    };
}

function choice(...labels: string[]) {
    return encodeSelectFieldDataType(
        labels.map((label) => ({ value: label.toLowerCase(), label })),
    );
}

const seeds: StockList = {
    ...saved,
    id: 3,
    entityTypeName: 'plantSort',
    label: 'Sjeme',
    defaultTrackingType: 'pieces',
    statusAttributeName: 'status',
    emptyStatusValue: null,
    amountAttributeName: null,
    lowCountThreshold: null,
    fieldDefinitions: [
        field(1, 'status', 'Status', choice('Novo', 'Otvoreno', 'Korišteno')),
        field(2, 'organic', 'Ekološko', 'boolean'),
        field(3, 'weight', 'Težina', 'number'),
    ],
};
const tools: StockList = {
    ...seeds,
    id: 4,
    label: 'Alati',
    defaultTrackingType: 'serialNumber',
    statusAttributeName: 'works',
    fieldDefinitions: [
        field(4, 'works', 'Ispravno', 'boolean', true),
        field(
            5,
            'shelf',
            'Polica',
            choice('Prva', 'Druga', 'Treća', 'Četvrta', 'Peta', 'Šesta'),
            true,
        ),
    ],
};
const noOptions: StockList = {
    ...seeds,
    id: 5,
    label: 'Lonci',
    statusAttributeName: null,
    fieldDefinitions: [field(6, 'color', 'Boja', choice(), true)],
};
const textStatus: StockList = {
    ...seeds,
    id: 6,
    label: 'Gnojivo',
    fieldDefinitions: [field(7, 'status', 'Status', 'text')],
};
const lists = [seeds, tools, noOptions, textStatus];

const usedUp: StockItem = {
    ...saved,
    id: 12,
    inventoryConfigId: 3,
    inventoryConfig: seeds,
    entityId: null,
    entity: null,
    trackingType: 'pieces',
    serialNumber: null,
    quantity: 0,
    lowCountThreshold: null,
    additionalFields: null,
    notes: 'Stara bilješka',
};
const items: StockItem[] = [
    usedUp,
    {
        ...usedUp,
        id: 13,
        quantity: 5,
        additionalFields: { status: 'novo', organic: false, weight: 2 },
    },
    {
        ...usedUp,
        id: 14,
        inventoryConfigId: 4,
        inventoryConfig: tools,
        additionalFields: { works: true },
    },
    { ...usedUp, id: 15, trackingType: 'serialNumber', serialNumber: 'SN-7' },
    {
        ...usedUp,
        id: 16,
        inventoryConfigId: 6,
        inventoryConfig: textStatus,
        trackingType: 'serialNumber',
        serialNumber: 'SN-8',
        additionalFields: { status: 'novo' },
    },
];

export const auth = async () => {};
// The header belongs to the admin frame around the page.
export const AdminPageHeader = () => null;
export const getEntityTypes = async () => [
    { name: 'plantSort', label: 'Sorta biljke' },
];
export const getEntitiesRaw = async () => [];
export const getEntityDisplayLabels = async () => [];
export const getInventoryConfig = async (id: number) =>
    lists.find((list) => list.id === id);
export const getInventoryStatusItemsByConfigIds = async ([id]: number[]) =>
    id === 3 ? Array.from({ length: 48 }) : [];
export const getInventoryItem = async (id: number) =>
    items.find((item) => item.id === id);
export const getInventoryItemEvents = async () => [];

// Lists the calls on the page, so a test can see what was really sent.
async function record(...call: unknown[]) {
    const { dataset } = document.documentElement;
    dataset.stockCalls = JSON.stringify([
        ...JSON.parse(dataset.stockCalls ?? '[]'),
        call,
    ]);
    await new Promise((resolve) => setTimeout(resolve, 300));
    window.dispatchEvent(new Event('stock-saved'));
}

export const createInventoryConfigAction = (data: FormData) =>
    record('createList', Object.fromEntries(data));
export const updateInventoryConfigAction = (id: number, data: FormData) =>
    record('updateList', id, Object.fromEntries(data));
export const deleteInventoryConfigAction = (id: number) =>
    record('deleteList', id);
export const createInventoryItemFieldDefinitionAction = (
    id: number,
    data: FormData,
) => record('addField', id, data.get('name'));
export const deleteInventoryItemFieldDefinitionAction = async () => {};
export const createInventoryItemAction = (id: number, data: FormData) =>
    record('createItem', id, Object.fromEntries(data));
export const updateInventoryItemAction = (
    _listId: number,
    id: number,
    data: FormData,
) => record('updateItem', id, Object.fromEntries(data));
export const quickAdjustInventoryItemAction = (
    _listId: number,
    id: number,
    data: FormData,
) => {
    const item = items.find((candidate) => candidate.id === id);
    if (item) {
        item.quantity = Number(data.get('quantity'));
        item.additionalFields = {
            ...item.additionalFields,
            status: data.get('state'),
        };
    }
    return record('quickChange', id, Object.fromEntries(data));
};
export const deleteInventoryItemEventAction = async () => {};
