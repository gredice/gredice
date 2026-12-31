import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lastImportIds } from './lastImportIds';

const name = 29;
const color = 30;
const height = 31;

/** History as the page reads it, newest first. */
function history(...revisions: [string, number | null, string][]) {
    return revisions.map(([action, attributeDefinitionId, time], index) => ({
        action,
        attributeDefinitionId,
        createdAt: new Date(`2026-12-27T${time}Z`),
        id: revisions.length - index,
    }));
}

test('every attribute has the last import that changed it', () => {
    const revisions = history(
        ['attributeValue.updated', height, '12:00:00.000'],
        ['entity.imported', null, '11:00:00.000'],
        ['attributeValue.updated', name, '11:00:00.000'],
        ['attributeValue.updated', color, '10:30:00.000'],
        ['entity.imported', null, '10:00:00.000'],
        ['attributeValue.created', color, '10:00:00.000'],
        ['attributeValue.created', name, '10:00:00.000'],
        ['entity.created', null, '09:00:00.000'],
    );

    assert.deepEqual(
        lastImportIds(revisions),
        new Map([
            [name, 7],
            [color, 4],
        ]),
    );
});

test('a record without an import has none', () => {
    assert.equal(
        lastImportIds(history(['attributeValue.updated', name, '11:00:00.000']))
            .size,
        0,
    );
});
