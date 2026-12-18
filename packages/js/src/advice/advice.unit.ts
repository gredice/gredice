import assert from 'node:assert/strict';
import test from 'node:test';
import { adjacentMonths, adviceMonth, adviceTopic } from './index';

const article = {
    slug: 'novosti/primjer',
    category: 'Dostava',
    contentKind: 'blog',
    tags: ['Vodič'],
    noIndex: false,
    canonicalPath: '/novosti/primjer',
};

test('only opt-in, indexable, self-canonical guides have related reading', () => {
    assert.equal(adviceTopic(article), 'service');
    for (const change of [
        { tags: [] },
        { category: 'Izmjena' },
        { noIndex: true },
        { canonicalPath: '/drugi' },
        { contentKind: 'changelog' },
        { contentKind: 'page' },
    ]) {
        assert.equal(adviceTopic({ ...article, ...change }), null);
    }
    assert.equal(
        adviceTopic({
            ...article,
            category: 'Savjeti za vrt',
            tags: [' LIPANJ ', 'Njega biljaka'],
        }),
        'season',
    );
    assert.equal(
        adviceTopic({ ...article, category: 'Uzgoj biljaka' }),
        'growing',
    );
    assert.equal(
        adviceTopic({ ...article, tags: ['Planovi sadnje'] }),
        'plans',
    );
    assert.equal(
        adviceTopic({
            ...article,
            contentKind: 'page',
            slug: 'planovi-sadnje',
            canonicalPath: null,
        }),
        'plans',
    );
    assert.equal(
        adviceTopic({ ...article, category: 'Priče iz stvarnih vrtova' }),
        'stories',
    );
});

test('editorial month tags follow the year across season boundaries', () => {
    const months =
        'Siječanj Veljača Ožujak Travanj Svibanj Lipanj Srpanj Kolovoz Rujan Listopad Studeni Prosinac'.split(
            ' ',
        );
    assert.deepEqual(
        months.map((month) => adviceMonth(['Savjeti', month])),
        Array.from({ length: 12 }, (_, i) => i + 1),
    );
    assert.equal(adviceMonth(['Jesenski vrt']), null);
    assert.deepEqual(adjacentMonths(12), [11, 1]);
    assert.deepEqual(adjacentMonths(1), [12, 2]);
    assert.deepEqual(adjacentMonths(3), [2, 4]);
});
