import assert from 'node:assert/strict';
import test from 'node:test';
import {
    getLastLivingPlantStatus,
    isLivingPlantStatus,
} from './livingPlantStatus';

test('a plant is alive from sprouting until it is harvested', () => {
    for (const status of [
        'sprouted',
        'firstFlowers',
        'firstFruitSet',
        'ready',
        'harvested',
    ]) {
        assert.equal(isLivingPlantStatus(status), true, status);
    }
    for (const status of ['new', 'sowed', 'died', 'removed', null, undefined]) {
        assert.equal(isLivingPlantStatus(status), false, String(status));
    }
});

test('the last living status comes from the active cycle', () => {
    assert.equal(
        getLastLivingPlantStatus([
            {
                active: false,
                statusChanges: [{ status: 'sprouted' }, { status: 'ready' }],
            },
            {
                active: true,
                statusChanges: [
                    { status: 'sowed' },
                    { status: 'sprouted' },
                    { status: 'firstFruitSet' },
                    { status: 'died' },
                ],
            },
        ]),
        'firstFruitSet',
    );
});

test('a plant with no history, or none alive, has no last living status', () => {
    assert.equal(getLastLivingPlantStatus(undefined), undefined);
    assert.equal(getLastLivingPlantStatus([]), undefined);
    assert.equal(
        getLastLivingPlantStatus([
            {
                active: true,
                statusChanges: [{ status: 'sowed' }, { status: 'died' }],
            },
        ]),
        undefined,
    );
});
