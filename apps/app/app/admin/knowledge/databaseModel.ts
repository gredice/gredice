import {
    type KnowledgeColumn,
    type KnowledgeDatabase,
    type KnowledgeItem,
    type KnowledgeView,
    knowledgeDay,
    knowledgeTitleKey,
} from '@gredice/storage/knowledge';

import { matchGroup, orderBy } from './databaseRules';

export type DatabaseViewProps = {
    rows: KnowledgeItem[];
    columns: KnowledgeColumn[];
    allRows: KnowledgeItem[];
    column: KnowledgeColumn;
    canEdit: boolean;
    pending: boolean;
    today: string;
    base: '/knowledge' | '/admin/knowledge';
    onChange: (
        row: KnowledgeItem,
        key: string,
        value: string,
    ) => Promise<boolean>;
    onPlace?: (
        row: KnowledgeItem,
        group: string,
        target?: KnowledgeItem,
        after?: boolean,
    ) => void;
    onCreate: (values: Record<string, string>) => void;
};

export const typeLabels = {
    text: 'Tekst',
    number: 'Broj',
    date: 'Datum',
    checkbox: 'Potvrdni okvir',
    select: 'Odabir',
    multi: 'Višestruki odabir',
    person: 'Osoba',
    url: 'Poveznica',
    relation: 'Veza sa stranicom',
    formula: 'Formula',
    rollup: 'Sažetak veze',
};
export const viewLabels = {
    table: 'Tablica',
    board: 'Ploča',
    calendar: 'Kalendar',
    list: 'Popis',
    gallery: 'Galerija',
    timeline: 'Vremenska crta',
};
export const operatorLabels = {
    contains: 'sadrži',
    equals: 'je',
    not: 'nije',
    empty: 'je prazno',
    filled: 'nije prazno',
    before: 'manje od',
    after: 'veće od',
};
export const titleKey = '';
export const titleColumn: KnowledgeColumn = {
    key: titleKey,
    name: 'Naslov',
    type: 'text',
};
export function computed(column: KnowledgeColumn) {
    return column.type === 'formula' || column.type === 'rollup';
}
export function canGroup(c: KnowledgeColumn) {
    return c.type === 'text' || c.type === 'select' || c.type === 'person';
}
export function property(
    row: Pick<KnowledgeItem, 'title' | 'fields'>,
    key: string,
) {
    if (key === titleKey) return row.title;
    const values = row.fields.properties;
    return values && Object.hasOwn(values, key) ? values[key] : '';
}
export function optionsFor(column: KnowledgeColumn, rows: KnowledgeItem[]) {
    const values = new Set(column.options ?? []);
    for (const row of rows) {
        const value = property(row, column.key);
        if (!value) continue;
        if (column.type === 'multi') {
            for (const part of value.split(','))
                if (part.trim()) values.add(part.trim());
        } else values.add(value);
    }
    return [...values];
}
export function defaultDatabase(
    view: KnowledgeView['type'] = 'table',
): KnowledgeDatabase {
    return {
        columns: [
            {
                key: 'status',
                name: 'Status',
                type: 'select',
                options: ['Za napraviti', 'U tijeku', 'Gotovo'],
            },
            { key: 'owner', name: 'Osoba', type: 'person' },
            { key: 'date', name: 'Datum', type: 'date' },
        ],
        views: [
            {
                id: view,
                name: viewLabels[view],
                type: view,
                group: 'status',
                date: 'date',
            },
        ],
    };
}
export function numeric(value: string) {
    if (!value.trim()) return;
    const raw = value
        .trim()
        .replace(/^€\s*|\s*€$/g, '')
        .trim();
    if (!/^-?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(raw)) return;
    const n = Number(raw.replace(',', '.'));
    if (Number.isFinite(n)) return n;
}
// Notion exports can include local wall time. It must not be reinterpreted
// as UTC or lost when a card is dragged to another day.
export function dateParts(value: string) {
    const time = /(?:T| )(\d{1,2}):([0-5]\d)(?: (AM|PM))?$/i.exec(value);
    const day = knowledgeDay(time ? value.slice(0, time.index) : value);
    if (!day) return;
    if (!time) return { day, time: '' };
    let hour = Number(time[1]);
    if (time[3]) {
        if (hour < 1 || hour > 12) return;
        hour = (hour % 12) + (time[3].toUpperCase() === 'PM' ? 12 : 0);
    }
    if (hour > 23) return;
    return { day, time: `${String(hour).padStart(2, '0')}:${time[2]}` };
}
export function dateValue(value: string) {
    return dateParts(value)?.day ?? '';
}
export function moveDate(value: string, day: string) {
    const time = dateParts(value)?.time;
    return time && day ? `${day}T${time}` : day;
}
export function normalizedDate(value: string) {
    const parts = dateParts(value);
    return parts
        ? parts.time
            ? `${parts.day}T${parts.time}`
            : parts.day
        : value;
}
function infer(key: string, rows: KnowledgeItem[]): KnowledgeColumn {
    const column: KnowledgeColumn = { key, name: key, type: 'text' };
    const values = optionsFor(column, rows);
    if (values.length && values.every((v) => dateValue(v)))
        column.type = 'date';
    else if (values.length && values.every((v) => /^https?:\/\//i.test(v)))
        column.type = 'url';
    else if (
        values.length &&
        values.every((v) => ['true', 'false'].includes(v))
    )
        column.type = 'checkbox';
    else if (
        /^(status|prioritet|priority|category|kategorija|stanje)$/i.test(key)
    )
        column.type = 'select';
    else if (/^(tags|tagovi|oznake)$/i.test(key)) column.type = 'multi';
    else if (/^(owner|assignee|osoba|zaduženje)$/i.test(key))
        column.type = 'person';
    else if (
        values.length &&
        values.every((v) => numeric(v) !== undefined) &&
        !/telefon|mobitel|phone/i.test(key)
    )
        column.type = 'number';
    return column;
}
// Metadata is inferred in memory for legacy imports. Loading a page never
// modifies its data. A property key survives renames and remains exportable.
export function databaseFor(
    parent: KnowledgeItem,
    rows: KnowledgeItem[],
): KnowledgeDatabase {
    const saved = parent.fields.database;
    const columns = [...(saved?.columns ?? [])];
    const keys = new Set(columns.map((c) => c.key));
    const title =
        saved?.titleKey ??
        (!saved
            ? knowledgeTitleKey(rows[0]?.fields.properties ?? {})
            : undefined);
    for (const row of rows) {
        for (const key of Object.keys(row.fields.properties ?? {})) {
            if (!key || key === title || keys.has(key)) continue;
            keys.add(key);
            columns.push(infer(key, rows));
        }
    }
    return {
        ...saved,
        titleKey: title,
        columns,
        views: saved?.views ?? [
            { id: 'table', name: viewLabels.table, type: 'table' },
        ],
    };
}
export function visibleRows(
    rows: KnowledgeItem[],
    columns: KnowledgeColumn[],
    view: KnowledgeView,
    query: string,
) {
    const norm = (value: string) =>
        value
            .toLocaleLowerCase('hr')
            .normalize('NFD')
            .replace(/\p{M}/gu, '')
            .replaceAll('đ', 'd');
    const words = norm(query).trim().split(/\s+/).filter(Boolean);
    const byKey = new Map(columns.map((c) => [c.key, c]));
    const compare = (key: string, a: string, b: string) => {
        const col = byKey.get(key);
        if (col && (col.type === 'number' || computed(col))) {
            const x = numeric(a),
                y = numeric(b);
            if (x !== undefined && y !== undefined) return x - y;
        }
        if (col?.type === 'date')
            return normalizedDate(a).localeCompare(normalizedDate(b));
        return a.localeCompare(b, 'hr', { numeric: true, sensitivity: 'base' });
    };
    const filtered = rows.filter((row) => {
        if (words.length) {
            const text = norm(
                [
                    row.title,
                    row.body,
                    ...Object.values(row.fields.properties ?? {}),
                ].join(' '),
            );
            if (!words.every((word) => text.includes(word))) return false;
        }
        return matchGroup(view, ({ key, operator, value }) => {
            const raw = property(row, key);
            switch (operator) {
                case 'contains':
                    return norm(raw).includes(norm(value));
                case 'equals':
                    return norm(raw) === norm(value);
                case 'not':
                    return norm(raw) !== norm(value);
                case 'empty':
                    return !raw.trim();
                case 'filled':
                    return !!raw.trim();
                case 'before':
                    return !!raw && compare(key, raw, value) < 0;
                case 'after':
                    return !!raw && compare(key, raw, value) > 0;
                default:
                    return false;
            }
        });
    });
    const sorts = orderBy(view);
    if (sorts.length)
        filtered.sort((a, b) => {
            for (const { key, descending } of sorts) {
                const result = compare(key, property(a, key), property(b, key));
                if (result !== 0) return descending ? -result : result;
            }
            return 0;
        });
    return filtered;
}
