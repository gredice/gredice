import { and, eq, isNull, or, sql } from 'drizzle-orm';
import type { KnowledgeInput } from '../knowledge';
import { knowledgeItems as items } from '../schema';
import type { DB } from './knowledgeAccess';
import { KnowledgeError, requireKnowledge } from './knowledgeValidation';

type Place = {
    id: string;
    title: string;
    position: number;
    treeOrder: string | null;
};
// Imported integer positions remain intact. A unique suffix makes equal
// positions sortable without rewriting the other siblings or their histories.
export function treeKey(row: Place) {
    const prefix = (row.position + 2147483648).toString(16).padStart(8, '0');
    const title = Buffer.from(row.title).subarray(0, 80).toString('hex');
    return (
        (row.treeOrder ?? `${prefix}${title}00`) +
        row.id.replaceAll('-', '') +
        '8'
    );
}
function between(low: string | undefined, high: string | undefined) {
    let rank = '';
    for (let i = 0; i < 256; i++) {
        const l = Number.parseInt(low?.[i] ?? '0', 16);
        const h = high ? Number.parseInt(high[i] ?? '0', 16) : 16;
        if (h - l > 1) return rank + Math.floor((l + h) / 2).toString(16);
        rank += l.toString(16);
        if (l < h) high = undefined;
    }
    throw new KnowledgeError('Nije moguće promijeniti redoslijed.');
}

// Called under the same section lock as the versioned document write.
export async function positionPage(
    db: DB,
    id: string,
    data: KnowledgeInput,
    placement: { relativeId: string; after: boolean },
) {
    const rows = await db
        .select({
            id: items.id,
            position: items.position,
            title: items.title,
            treeOrder: sql<string | null>`${items.fields}->>'treeOrder'`,
        })
        .from(items)
        .where(
            and(
                eq(items.sectionId, data.sectionId),
                isNull(items.trashedAt),
                data.parentId
                    ? eq(items.parentId, data.parentId)
                    : isNull(items.parentId),
                or(
                    eq(items.kind, 'page'),
                    and(
                        eq(items.kind, 'archive'),
                        sql`${items.fields}->'properties' is null`,
                    ),
                ),
            ),
        );
    const others = rows
        .filter((r) => r.id !== id)
        .map((row) => ({ id: row.id, key: treeKey(row) }))
        .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    const index = others.findIndex((r) => r.id === placement.relativeId);
    requireKnowledge(
        index !== -1,
        'Odredište se promijenilo. Osvježite popis stranica.',
    );
    const at = index + Number(placement.after);
    return between(others[at - 1]?.key, others[at]?.key);
}
