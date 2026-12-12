import assert from 'node:assert/strict';
import test from 'node:test';
import type { KnowledgeColumn } from '@gredice/storage/knowledge';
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
