import { type ReactNode, useEffect, useState } from 'react';
import EditInventoryConfigPage from '../app/admin/inventory/[inventoryId]/edit/page';
import InventoryItemPage from '../app/admin/inventory/[inventoryId]/items/[itemId]/page';
import CreateInventoryItemPage from '../app/admin/inventory/[inventoryId]/items/create/page';
import CreateInventoryPage from '../app/admin/inventory/create/page';

type Ids = { params: Promise<{ inventoryId: string; itemId: string }> };

const pages = {
    createList: () => CreateInventoryPage(),
    editList: (ids: Ids) => EditInventoryConfigPage(ids),
    createItem: (ids: Ids) => CreateInventoryItemPage(ids),
    editItem: (ids: Ids) => InventoryItemPage(ids),
};

/** Real server pages on made-up data, loaded again after every save. */
export function InventoryPagesHarness({
    inventoryId = '3',
    itemId = '12',
    page,
}: {
    inventoryId?: string;
    itemId?: string;
    page: keyof typeof pages;
}) {
    const [content, setContent] = useState<ReactNode>(null);

    useEffect(() => {
        const params = Promise.resolve({ inventoryId, itemId });
        function load() {
            void pages[page]({ params }).then(setContent);
        }

        load();
        window.addEventListener('stock-saved', load);
        return () => window.removeEventListener('stock-saved', load);
    }, [inventoryId, itemId, page]);

    return (
        <main>
            <a href="/admin/inventory">Popis zaliha</a>
            {content}
        </main>
    );
}
