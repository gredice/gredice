import { getCmsPageSectionComponent } from '@gredice/storage/cmsPageSections';
import type { CmsPageSectionData } from './CmsPageFormTypes';

export function isRecord(value: unknown): value is Record<string, unknown> {
    return Boolean(value) && typeof value === 'object';
}

function itemsWithIds(items: unknown[], listKey: string): unknown[] {
    const usedIds = new Set(items.filter(isRecord).map((item) => item.id));
    let number = 0;
    function nextId() {
        do {
            number += 1;
        } while (usedIds.has(`${listKey}-${number}`));
        return `${listKey}-${number}`;
    }

    return items.map((item) =>
        isRecord(item)
            ? {
                  ...item,
                  id:
                      typeof item.id === 'string' && item.id
                          ? item.id
                          : nextId(),
                  ...(Array.isArray(item.ctas)
                      ? { ctas: itemsWithIds(item.ctas, 'ctas') }
                      : {}),
              }
            : item,
    );
}

/**
 * The editor needs an id for every list item. A missing one follows from the
 * list itself, so the server and the browser give the same and only opening a
 * page is no change.
 */
export function sectionWithItemIds(data: CmsPageSectionData) {
    const next: CmsPageSectionData = { ...data };
    const fields = getCmsPageSectionComponent(data.component)?.fields ?? [];
    for (const { key, type } of fields) {
        const items = data[key];
        if (
            (type === 'cta-list' || type === 'feature-list') &&
            Array.isArray(items)
        ) {
            next[key] = itemsWithIds(items, key);
        }
    }
    return next;
}
