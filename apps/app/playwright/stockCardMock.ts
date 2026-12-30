/**
 * Made-up stock for the real `saveEntityInventory`. The items are kept on the
 * page, so a test can read them and change them like a colleague would.
 */
type StockItem = {
    id: number;
    entityId: number;
    lowCountThreshold: number | null;
    notes: string | null;
    quantity: number;
};

const onlyItem: StockItem = {
    id: 12,
    entityId: 7,
    lowCountThreshold: null,
    notes: 'Polica 2',
    quantity: 5,
};

function store(items: StockItem[]) {
    document.documentElement.dataset.stock = JSON.stringify(items);
}

export const auth = async () => {};
export const getInventoryConfigByEntityTypeName = async () => ({
    id: 3,
    defaultTrackingType: 'pieces',
    lowCountThreshold: null,
    statusAttributeName: null,
});
export const getInventoryItemsByConfig = async (): Promise<StockItem[]> => {
    const { stock } = document.documentElement.dataset;
    return stock ? JSON.parse(stock) : [onlyItem];
};
export const createInventoryItem = async (item: Omit<StockItem, 'id'>) => {
    store([{ ...item, id: 30 }, ...(await getInventoryItemsByConfig())]);
    return 30;
};
export const updateInventoryItem = async ({
    id,
    ...values
}: Partial<StockItem>) => {
    const items = await getInventoryItemsByConfig();
    store(
        items.map((item) => (item.id === id ? { ...item, ...values } : item)),
    );
};
export const createInventoryItemEvent = async () => {};
/** The open record page is loaded again, as after a real save. */
export const revalidatePath = (path: string) => {
    if (path === '/admin/directories/plant/7') {
        window.dispatchEvent(new Event('directory-saved'));
    }
};
