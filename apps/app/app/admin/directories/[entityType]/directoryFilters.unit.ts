import assert from 'node:assert/strict';
import test from 'node:test';
import { filterDirectorySelection } from './directoryFilters.ts';

const definitions = [
    {
        id: 1,
        category: 'information',
        label: 'Naziv',
        defaultValue: null,
        required: true,
    },
];
const entries = [
    { id: 7, state: 'draft', attributes: [] },
    {
        id: 12,
        state: 'draft',
        attributes: [{ attributeDefinitionId: 1, value: 'Sijanje' }],
    },
    {
        id: 14,
        state: 'published',
        attributes: [{ attributeDefinitionId: 1, value: 'Zalijevanje' }],
    },
];

test('directory operations accept legacy CSV and combine presence and status conditions', () => {
    assert.deepEqual(
        filterDirectorySelection(entries, definitions, { operations: '7,12' }),
        entries.slice(0, 2),
    );
    assert.deepEqual(
        filterDirectorySelection(entries, definitions, {
            operations: '!14',
            completion: '!incomplete',
            state: 'draft,published',
        }),
        [entries[1]],
    );
    assert.deepEqual(
        filterDirectorySelection(entries, definitions, {
            state: '!published',
            completion: 'incomplete',
        }),
        [entries[0]],
    );
});

test('missing operation IDs and stale state choices never turn exclusions into all records', () => {
    for (const filters of [
        { operations: '!404' },
        { operations: '7,404' },
        { operations: '!' },
        { operations: '!7,' },
        { operations: '12,12' },
        { state: '!archived' },
        { completion: 'done' },
    ]) {
        assert.deepEqual(
            filterDirectorySelection(entries, definitions, filters),
            [],
        );
    }
});
