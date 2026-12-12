import assert from 'node:assert/strict';
import test from 'node:test';
import type {
    KnowledgeColumn,
    KnowledgeFilter,
    KnowledgeItem,
    KnowledgeView,
} from '@gredice/storage/knowledge';
import { aggregate, formula, projectRows } from './databaseCalculation';
import {
    databaseFor,
    dateValue,
    defaultDatabase,
    moveDate,
    normalizedDate,
    numeric,
    property,
    visibleRows,
} from './databaseModel';
import {
    matchGroup,
    newFilter,
    orderBy,
    requiredFilters,
    ruleCount,
} from './databaseRules';
import { rescheduledDates, shiftDay } from './databaseTimelineModel';

const db: KnowledgeItem = {
    id: 'db',
    kind: 'archive',
    title: 'Ponude',
    sectionId: 'test',
    version: 1,
    body: '',
    fields: {},
    parentId: null,
    position: 0,
    updatedBy: 'test',
    updatedAt: new Date(),
    trashedAt: null,
    tags: [],
};
function row(
    id: string,
    title: string,
    fields: Record<string, string>,
): KnowledgeItem {
    return {
        ...db,
        id,
        title,
        parentId: db.id,
        fields: { properties: { Naziv: title, ...fields } },
    };
}
const rows = [
    row('a', 'Špinat', {
        Količina: '10',
        Datum: 'April 2, 2026 9:05 PM',
        Status: 'Novo',
        Telefon: '0034',
        Veza: 'b, b',
    }),
    row('b', 'Kupus', {
        Količina: '2,5',
        Datum: '1/23/2026',
        Status: 'Gotovo',
        Telefon: '0021',
        Veza: '',
    }),
];

test('legacy tables retain stable property keys and require no synthetic date or group columns', () => {
    const original = structuredClone(rows);
    const config = databaseFor(db, rows);
    assert.equal(config.titleKey, 'Naziv');
    assert.deepEqual(
        config.columns.map((c) => c.type),
        ['number', 'date', 'select', 'text', 'text'],
    );
    assert.equal(config.views[0].group, undefined);
    const [first] = projectRows(rows, config.columns);
    assert.equal(property(first, 'Datum'), '2026-04-02T21:05');
    assert.deepEqual(rows, original);
    const renamed = databaseFor(
        {
            ...db,
            fields: {
                database: {
                    ...config,
                    columns: config.columns.map((c) =>
                        c.key === 'Količina' ? { ...c, name: 'Komada' } : c,
                    ),
                },
            },
        },
        rows,
    );
    assert.equal(renamed.columns.length, 5);
    assert.equal(renamed.columns[0].name, 'Komada');
    assert.equal(property(first, renamed.columns[0].key), '10');
});
test('Notion dates preserve the original wall time when moved and reject rollover dates', () => {
    assert.equal(
        moveDate('April 2, 2026 12:00 AM', '2026-05-04'),
        '2026-05-04T00:00',
    );
    assert.equal(normalizedDate('May 1, 2026 12:05 PM'), '2026-05-01T12:05');
    assert.equal(dateValue('2. 4. 2026.'), '2026-04-02');
    assert.equal(dateValue('February 29, 2025'), '');
    assert.equal(dateValue('2025-03-01T25:00'), '');
    assert.equal(normalizedDate('TBD'), 'TBD');
    assert.equal(moveDate('2026-04-02T11:23', ''), '');
});
test('saved filters, localized numeric sort and accent insensitive search combine without changing manual order', () => {
    const {
        columns,
        views: [table],
    } = databaseFor(db, rows);
    assert.deepEqual(
        visibleRows(rows, columns, { ...table, sort: 'Količina' }, '').map(
            (r) => r.id,
        ),
        ['b', 'a'],
    );
    assert.deepEqual(
        visibleRows(
            rows,
            columns,
            {
                ...table,
                filters: [
                    {
                        id: 'one',
                        key: 'Količina',
                        operator: 'after',
                        value: '3',
                    },
                    {
                        id: 'two',
                        key: 'Status',
                        operator: 'equals',
                        value: 'novo',
                    },
                ],
            },
            'spinat novo',
        ),
        [rows[0]],
    );
    assert.equal(rows[0].id, 'a');
    assert.equal(
        visibleRows(
            rows,
            columns,
            {
                ...table,
                filters: [
                    { id: 'one', key: 'Veza', operator: 'empty', value: '' },
                ],
            },
            '',
        ).length,
        1,
    );
    assert.equal(defaultDatabase('board').views[0].group, 'status');
    assert.equal(numeric('€ 4,75'), 4.75);
    assert.equal(numeric('1/2'), undefined);
});
test('calculated properties are derived from raw cells and never persisted into the input', () => {
    const cols: KnowledgeColumn[] = [
        { key: 'Količina', name: 'Komada', type: 'number' },
        { key: 'Veza', name: 'Povezano', type: 'relation' },
        {
            key: 'price',
            name: 'Cijena',
            type: 'formula',
            expression: '([Komada] + 1) * 2,5',
        },
        {
            key: 'sum',
            name: 'Ukupno',
            type: 'rollup',
            relation: 'Veza',
            aggregate: 'sum',
            expression: 'Količina',
        },
        {
            key: 'count',
            name: 'Broj',
            type: 'rollup',
            relation: 'Veza',
            aggregate: 'count',
        },
    ];
    const [one, two] = projectRows(rows, cols);
    assert.equal(property(one, 'price'), '27.5');
    assert.equal(property(one, 'sum'), '2.5');
    assert.equal(property(one, 'count'), '1');
    assert.equal(property(two, 'sum'), '');
    assert.equal(property(rows[0], 'price'), '');
    assert.equal(aggregate([1, 2, 3], 'average'), '2');
    assert.equal(aggregate([], 'count'), '0');
    assert.equal(
        formula('-2 + 3 * 4', () => undefined),
        '10',
    );
    for (const input of [
        '1/0',
        '[missing]',
        '1 2',
        'Math.random()',
        '1 + (2',
        `${'-'.repeat(500)}1`,
    ])
        assert.equal(
            formula(input, () => undefined),
            '#GREŠKA',
        );
});

test('nested AND and OR rules combine with global search and ignore empty groups', () => {
    const {
        columns,
        views: [table],
    } = databaseFor(db, rows);
    const status: KnowledgeFilter = {
        ...newFilter('Status'),
        operator: 'equals',
        value: 'Novo',
    };
    const low: KnowledgeFilter = {
        ...newFilter('Količina'),
        operator: 'before',
        value: '5',
    };
    const view: KnowledgeView = {
        ...table,
        filters: [status],
        groups: [
            {
                id: 'alternative',
                combine: 'or',
                filters: [low],
                groups: [
                    {
                        id: 'case',
                        filters: [{ ...newFilter(), value: 'špin' }],
                    },
                ],
            },
        ],
    };
    assert.deepEqual(visibleRows(rows, columns, view, ''), [rows[0]]);
    assert.deepEqual(visibleRows(rows, columns, view, 'Kupus'), []);
    assert.deepEqual(
        visibleRows(rows, columns, { ...view, combine: 'or' }, ''),
        rows,
    );
    assert.deepEqual(requiredFilters(view), [status]);
    assert.deepEqual(requiredFilters({ ...view, combine: 'or' }), []);
    assert.equal(ruleCount(view), 5);
    assert.equal(
        matchGroup(
            {
                id: 'group',
                combine: 'or',
                filters: [low],
                groups: [{ id: 'empty' }],
            },
            () => false,
        ),
        false,
    );
    assert.equal(
        matchGroup(
            { id: 'group', combine: 'or', groups: [{ id: 'empty' }] },
            () => false,
        ),
        true,
    );
});

test('multi-sort follows property priority, handles ties and retains historical single sorts', () => {
    const {
        columns,
        views: [table],
    } = databaseFor(db, rows);
    const extra = row('c', 'Poriluk', { Količina: '3', Status: 'Novo' });
    const all = [...rows, extra];
    const sorts = [{ key: 'Status', descending: true }, { key: 'Količina' }];
    assert.deepEqual(
        visibleRows(all, columns, { ...table, sorts }, '').map((row) => row.id),
        ['c', 'a', 'b'],
    );
    assert.deepEqual(
        visibleRows(
            all,
            columns,
            { ...table, sorts: [...sorts].reverse() },
            '',
        ).map((row) => row.id),
        ['b', 'c', 'a'],
    );
    assert.deepEqual(orderBy({ ...table, sort: '', descending: true }), [
        { key: '', descending: true },
    ]);
    assert.deepEqual(orderBy({ ...table, sort: 'Status', sorts: [] }), []);
    assert.deepEqual(
        all.map((row) => row.id),
        ['a', 'b', 'c'],
    );
});

test('timeline rescheduling preserves elapsed days, wall time and raw cells across date boundaries', () => {
    const item = row('d', 'Travanj', {
        Od: 'March 28, 2026 9:05 PM',
        Do: '2026-03-30T06:09',
        Status: 'Novo',
    });
    assert.deepEqual(rescheduledDates(item, 'Od', 'Do', '2026-12-31'), {
        Od: '2026-12-31T21:05',
        Do: '2027-01-02T06:09',
    });
    assert.deepEqual(rescheduledDates(item, 'Od', undefined, '2026-04-04'), {
        Od: '2026-04-04T21:05',
    });
    assert.equal(rescheduledDates(item, 'Od', 'Do', '2026-03-28'), undefined);
    assert.equal(rescheduledDates(item, 'Od', 'Do', '9999-12-31'), undefined);
    assert.equal(shiftDay('2028-03-01', -1), '2028-02-29');
    assert.equal(property(item, 'Od'), 'March 28, 2026 9:05 PM');
});
