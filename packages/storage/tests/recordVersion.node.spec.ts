import assert from 'node:assert/strict';
import test from 'node:test';
import { changesNothing } from '../src/repositories/recordVersion';

const row = {
    id: 1,
    title: 'Rajčica',
    note: null,
    tags: ['vrt', 'ljeto'],
    graph: { nodes: [{ id: 'a', config: { days: 3, hour: 8 } }] },
    publishedAt: new Date('2026-12-28T07:00:00Z'),
    updatedAt: new Date('2026-12-26T10:00:00Z'),
};

test('values that are already stored change nothing', () => {
    assert.equal(changesNothing({}, row), true);
    assert.equal(
        changesNothing(
            {
                title: 'Rajčica',
                note: null,
                tags: ['vrt', 'ljeto'],
                publishedAt: new Date('2026-12-28T07:00:00Z'),
            },
            row,
        ),
        true,
    );
});

test('a skipped column and another order of JSON keys are no change', () => {
    assert.equal(changesNothing({ title: undefined }, row), true);
    assert.equal(
        changesNothing(
            {
                graph: {
                    nodes: [
                        {
                            config: { hour: 8, days: 3, note: undefined },
                            id: 'a',
                        },
                    ],
                },
            },
            row,
        ),
        true,
    );
});

test('every real difference is a change', () => {
    for (const values of [
        { title: 'Rajčica ' },
        { title: null },
        { note: '' },
        { tags: ['ljeto', 'vrt'] },
        { tags: [] },
        { graph: { nodes: [] } },
        { publishedAt: null },
        { publishedAt: new Date('2026-12-28T07:00:01Z') },
        { title: 'Rajčica', note: 'novo' },
    ]) {
        assert.equal(
            changesNothing(values, row),
            false,
            JSON.stringify(values),
        );
    }
});
