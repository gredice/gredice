import assert from 'node:assert/strict';
import test from 'node:test';
import { planEntityImport } from './entityImportPlan';

let nextId = 1;

function field(
    name: string,
    dataType = 'text',
    options: { category?: string; multiple?: boolean } = {},
) {
    return {
        id: nextId++,
        category: 'information',
        dataType,
        entityTypeName: 'plant',
        label: name,
        multiple: false,
        name,
        required: false,
        ...options,
    };
}

function stored(definition: { id: number }, value: string | null) {
    return { attributeDefinitionId: definition.id, value };
}

test('a file is matched with the fields of the record', () => {
    const name = field('name');
    const height = field('height', 'number');
    const cover = field('cover', 'image');

    const plan = planEntityImport(
        {
            name: 'Rajčica',
            height: 12.5,
            cover: { url: 'https://example.test/a.png' },
            taste: 'slatko',
        },
        [name, height, cover],
        [stored(name, 'Paradajz')],
    );

    assert.deepEqual(plan.problems, []);
    assert.deepEqual(plan.skipped, ['taste']);
    assert.deepEqual(
        plan.fields.map(({ definition, values }) => [definition.id, values]),
        [
            [name.id, ['Rajčica']],
            [height.id, ['12.5']],
            [cover.id, ['{"url":"https://example.test/a.png"}']],
        ],
    );
});

for (const [dataType, value, text] of [
    ['text', 'Crvena', 'Crvena'],
    ['text', 12, '12'],
    ['barcode', 3850123456789, '3850123456789'],
    ['markdown', '# Naslov', '# Naslov'],
    ['number', 12, '12'],
    ['number', '12,5', '12.5'],
    ['number', 0, '0'],
    ['boolean', false, 'false'],
    ['boolean', 'true', 'true'],
    ['range', { max: 5, min: 1 }, '{"min":1,"max":5}'],
    ['range|0|10', '{"min":1,"max":5}', '{"min":1,"max":5}'],
    ['image', { url: '/a.png', alt: 'x' }, '{"url":"/a.png"}'],
    ['json', [{ a: 1 }], '[{"a":1}]'],
    ['json|label:string', { label: 'x' }, '{"label":"x"}'],
    ['json|label:string', '{"label":"x"}', '{"label":"x"}'],
    ['ref:plant', 42, '42'],
    ['ref:plant', '42', '42'],
] as const) {
    test(`a ${dataType} field takes ${JSON.stringify(value)}`, () => {
        const plan = planEntityImport(
            { value },
            [field('value', dataType)],
            [],
        );
        assert.deepEqual(plan.problems, []);
        assert.deepEqual(plan.fields[0]?.values, [text]);
        assert.deepEqual(plan.fields[0]?.newValues, [text]);
    });
}

for (const [dataType, value, message] of [
    ['text', { a: 1 }, 'mora biti tekst'],
    ['text', ['a'], 'mora biti tekst'],
    ['text', true, 'mora biti tekst'],
    ['number', 'puno', 'mora biti broj, npr. 12.5'],
    ['number', [1], 'mora biti broj, npr. 12.5'],
    ['number', 1e30, 'mora biti broj, npr. 12.5'],
    ['boolean', 'da', 'mora biti true ili false'],
    ['boolean', 1, 'mora biti true ili false'],
    ['range', { min: 1 }, 'mora biti raspon, npr. {"min": 1, "max": 5}'],
    ['range', '1-5', 'mora biti raspon, npr. {"min": 1, "max": 5}'],
    ['image', 'a.png', 'mora biti slika, npr. {"url": "https://…"}'],
    ['image', { url: 'a.png' }, 'mora biti slika, npr. {"url": "https://…"}'],
    [
        'image',
        { url: '//example.test/a.png' },
        'mora biti slika, npr. {"url": "https://…"}',
    ],
    ['json', 'null', 'mora biti JSON objekt ili popis'],
    ['json|a:string', [1], 'mora biti JSON objekt, npr. {"oznaka": "…"}'],
    ['ref:plant', 'Rajčica', 'mora biti broj povezanog zapisa, npr. 42'],
    ['ref:plant', { id: 42 }, 'mora biti broj povezanog zapisa, npr. 42'],
    ['ref:plant', 0, 'mora biti broj povezanog zapisa, npr. 42'],
] as const) {
    test(`a ${dataType} field refuses ${JSON.stringify(value)}`, () => {
        const plan = planEntityImport(
            { value },
            [field('value', dataType)],
            [],
        );
        assert.deepEqual(plan.problems, [{ name: 'value', message }]);
        assert.deepEqual(plan.fields, []);
    });
}

test('a field that allows several values takes a list and nothing else', () => {
    const friends = field('friends', 'ref:plant', { multiple: true });
    const attributes = [stored(friends, '3'), stored(friends, '4')];
    const read = (value: unknown) =>
        planEntityImport({ friends: value }, [friends], attributes);

    assert.deepEqual(read([4, 5, null]).fields[0]?.values, ['4', '5']);
    assert.deepEqual(read([4, 5, null]).fields[0]?.newValues, ['5']);
    assert.deepEqual(read([]).fields[0]?.values, []);
    assert.deepEqual(read(null).fields[0]?.values, []);
    assert.deepEqual(read(5).problems, [
        { name: 'friends', message: 'mora biti popis, npr. ["a", "b"]' },
    ]);
    assert.deepEqual(read([5, '5']).problems, [
        { name: 'friends', message: 'isti zapis je naveden više puta' },
    ]);
});

test('a name used in two categories has to say which one', () => {
    const first = field('label');
    const second = field('label', 'text', { category: 'pakiranje' });
    const definitions = [first, second];

    assert.deepEqual(
        planEntityImport({ label: 'x' }, definitions, []).problems,
        [
            {
                name: 'label',
                message:
                    'postoji u više kategorija, navedi ga kao information.label ili pakiranje.label',
            },
        ],
    );
    assert.deepEqual(
        planEntityImport(
            { 'pakiranje.label': 'x' },
            definitions,
            [],
        ).fields.map(({ definition }) => definition.id),
        [second.id],
    );
    assert.deepEqual(
        planEntityImport({ label: 'x', 'information.label': 'y' }, [first], [])
            .problems,
        [{ name: 'information.label', message: 'polje je navedeno više puta' }],
    );
});

test('an empty value empties the field', () => {
    const name = field('name');
    for (const value of [null, '']) {
        const plan = planEntityImport(
            { name: value },
            [name],
            [stored(name, 'Paradajz')],
        );
        assert.deepEqual(plan.fields[0]?.values, []);
        assert.deepEqual(plan.fields[0]?.newValues, [null]);
    }
    assert.deepEqual(
        planEntityImport({ name: null }, [name], []).fields[0]?.newValues,
        [],
    );
});
