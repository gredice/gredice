import assert from 'node:assert/strict';
import test from 'node:test';
import type {
    KnowledgeColumn,
    KnowledgeRelation,
} from '@gredice/storage/knowledge';
import { formula, projectRows } from './databaseCalculation';

test('bounded formula functions, conditional math and localized decimal notation', () => {
    const calc = (expr: string) =>
        formula(expr, (key) => (key === 'Komada' ? 3 : undefined));
    for (const [expr, result] of [
        ['IF([Komada]>0,ROUND(2.345,2),0)', '2.35'],
        ['IF(1=2, 1/0, 42)', '42'],
        ['ROUND(2,345; 2)', '2.35'],
        ['ROUND(-1.005, 2)', '-1.01'],
        ['sum(1,2,3) + abs(-2)', '8'],
        ['MIN(1,2) + MAX(3,4) + AVG(6,8)', '12'],
        ['floor(2.8) + ceil(0.1)', '3'],
        ['1,5 + 2,5', '4'],
        ['1 != 2', '1'],
        ['1 / 0 > 0', '#GREŠKA'],
        ['MAX(1,)', '#GREŠKA'],
        ['Math.floor(1.2)', '#GREŠKA'],
        ['ROUND(1,50)', '#GREŠKA'],
        ['IF(1, 0)', '#GREŠKA'],
        ['unknown(3)', '#GREŠKA'],
        ['IF(1, 2, bad())', '#GREŠKA'],
    ])
        assert.equal(calc(expr), result, expr);
});

test('formula references follow calculated inputs and rollups, and terminate on cycles', () => {
    const columns: KnowledgeColumn[] = [
        {
            name: 'Iznos',
            type: 'formula',
            key: 'sum',
            expression: 'IF([Uključi], [Osnovica] + [Dodatak], 0)',
        },
        { name: 'Uključi', key: 'use', type: 'checkbox' },
        {
            name: 'Osnovica',
            type: 'formula',
            key: 'total',
            expression: '[Iznos 1] * 2',
        },
        { name: 'Iznos 1', type: 'number', key: 'qty' },
        { name: 'Veze', type: 'relation', key: 'rel' },
        {
            name: 'Dodatak',
            type: 'rollup',
            key: 'roll',
            relation: 'rel',
            aggregate: 'sum',
            expression: 'qty',
        },
        { name: 'A', type: 'formula', key: 'a', expression: '[B]' },
        { name: 'B', type: 'formula', key: 'b', expression: '[A]' },
    ];
    const data = [
        {
            id: 'one',
            title: 'Redak',
            fields: { properties: { use: 'true', qty: '5', rel: 'two' } },
        },
        {
            id: 'two',
            title: 'Drugi',
            fields: { properties: { use: 'false', qty: '2', rel: '' } },
        },
    ];
    const projected = projectRows(data, columns);
    assert.equal(Reflect.get(projected[0].fields.properties, 'sum'), '12');
    assert.equal(Reflect.get(projected[1].fields.properties, 'sum'), '0');
    assert.equal(Reflect.get(projected[0].fields.properties, 'a'), '#GREŠKA');
    assert.equal(Object.hasOwn(data[0].fields.properties, 'sum'), false);
});

test('cross-table rollups use live target formulas, ignore other tables and keep snapshots intact', () => {
    const columns: KnowledgeColumn[] = [
        {
            key: 'ids',
            name: 'Veze',
            type: 'relation',
            targetDatabaseId: 'costs',
        },
        {
            key: 'price',
            name: 'Cijena',
            type: 'rollup',
            relation: 'ids',
            expression: 'subtotal',
            aggregate: 'sum',
        },
        {
            key: 'total',
            name: 'Ukupno',
            type: 'formula',
            expression: '[Cijena]*2',
        },
    ];
    const costs: KnowledgeColumn[] = [
        { key: 'input', name: 'Iznos', type: 'number' },
        {
            key: 'subtotal',
            name: 'Zbroj',
            type: 'formula',
            expression: '[Iznos]/2',
        },
    ];
    const relations: KnowledgeRelation[] = [
        { id: 'costs', title: 'Troškovi', columns: costs },
        { id: 'other', title: 'Ostalo', columns: costs },
        {
            id: 'a',
            title: 'A',
            parentId: 'costs',
            properties: { input: '€1.50', subtotal: '99' },
        },
        {
            id: 'b',
            title: 'B',
            parentId: 'costs',
            properties: { input: '2,5' },
        },
        {
            id: 'c',
            title: 'C',
            parentId: 'other',
            properties: { input: '100' },
        },
    ];
    const data = [
        {
            id: 'one',
            parentId: 'orders',
            title: 'Stavka',
            fields: {
                properties: {
                    ids: 'a, b, a, c, missing',
                    price: '12',
                    total: '24',
                },
            },
        },
    ];
    const project = () =>
        projectRows(data, columns, relations)[0].fields.properties;
    assert.equal(project().total, '4');
    assert.equal(data[0].fields.properties.total, '24');
    columns[1].aggregate = 'first';
    assert.equal(project().price, '0.75');
    costs[1].expression = '[Iznos]*3';
    assert.equal(project().total, '9');
});

test('a rollup cycle across two tables terminates with an explicit calculation error', () => {
    const link = (targetDatabaseId: string): KnowledgeColumn[] => [
        { key: 'ids', name: 'Veza', type: 'relation', targetDatabaseId },
        {
            key: 'amount',
            name: 'Iznos',
            type: 'rollup',
            relation: 'ids',
            aggregate: 'sum',
            expression: 'amount',
        },
    ];
    const [row] = projectRows(
        [
            {
                id: 'one',
                parentId: 'a',
                title: 'A',
                fields: { properties: { ids: 'two', amount: '7' } },
            },
        ],
        link('b'),
        [
            { id: 'b', title: 'B', columns: link('a') },
            {
                id: 'two',
                title: 'B2',
                parentId: 'b',
                properties: { ids: 'one', amount: '8' },
            },
        ],
    );
    assert.equal(row.fields.properties.amount, '#GREŠKA');
});
