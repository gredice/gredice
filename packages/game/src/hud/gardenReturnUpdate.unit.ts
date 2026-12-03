import assert from 'node:assert/strict';
import test from 'node:test';
import { selectGardenReturnUpdate } from './gardenReturnUpdate';

const bed = {
    id: 21,
    blockId: 'raised-bed',
    name: 'Moja gredica',
    status: 'active',
    fields: [],
};
const field = {
    id: 45,
    active: true,
    positionIndex: 2,
    plantSortId: 31,
    plantStatus: 'planned',
    plantScheduledDate: '2026-07-01T22:30:00Z',
    toBeRemoved: false,
};
const operation = {
    raisedBedId: 21,
    raisedBedFieldId: null,
    scheduledDate: '2026-07-03T08:00:00Z',
};

test('picks an earlier booked sowing on the same Croatian calendar day', () => {
    const update = selectGardenReturnUpdate({
        beds: [{ ...bed, fields: [field] }],
        notifications: [],
        operation,
        today: '2026-07-02',
    });

    assert.equal(update?.kind, 'visit');
    assert.equal(update?.date, field.plantScheduledDate);
    assert.equal(update?.positionIndex, 2);
});

test('ignores a past appointment and dates attached to an already planted field', () => {
    const update = selectGardenReturnUpdate({
        beds: [{ ...bed, fields: [{ ...field, plantStatus: 'sowed' }] }],
        notifications: [],
        operation: { ...operation, scheduledDate: '2026-07-01T10:00:00Z' },
        today: '2026-07-02',
    });

    assert.equal(update, null);
});
