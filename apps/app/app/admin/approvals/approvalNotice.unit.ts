import assert from 'node:assert/strict';
import test from 'node:test';
import type { AdminApprovalTask } from '../../../src/approvalTasks';
import { approvalNotice } from './approvalNotice.ts';

const base = {
    id: 'task',
    title: 'Zadatak',
    description: 'Polje 1: Rajčica',
    receivedAt: new Date('2026-12-20T10:00:00Z'),
    accountId: 'account-test',
};

const verifiedTasks: AdminApprovalTask[] = [
    {
        ...base,
        kind: 'scheduleOperationVerification',
        operationId: 42,
        operationDefinition: { information: {}, image: null },
        expectedEntityId: 5,
        expectedTaskVersionEventId: 10,
    },
    {
        ...base,
        kind: 'schedulePlantingVerification',
        expectedPlantCycleEventId: 20,
        expectedPlantCycleVersionEventId: 25,
        expectedPlantSortId: 50,
        raisedBedId: 118,
        positionIndex: 8,
    },
    {
        ...base,
        kind: 'selectedPlantingVerification',
        identity: {
            kind: 'selected',
            plantingId: 20,
            expectedLifecycleVersionEventId: 30,
            expectedPlantSortId: 40,
        },
    },
];

function plantStatusRequest(requestedStatus: string): AdminApprovalTask {
    return {
        ...base,
        kind: 'plantStatusRequest',
        requestId: 'request',
        requestedBy: 'Vrtlar',
        currentStatus: 'sowed',
        requestedStatus,
    };
}

test('verified work and sowings tell the customer', () => {
    for (const task of verifiedTasks) {
        assert.equal(approvalNotice(task), 'Kupac će dobiti obavijest.');
    }
});

test('nothing is announced for a task without a customer', () => {
    for (const task of [
        ...verifiedTasks,
        plantStatusRequest('sprouted'),
        plantStatusRequest('notSprouted'),
    ]) {
        assert.equal(approvalNotice({ ...task, accountId: null }), null);
    }
});

test('„Nije proklijala” names the refund, the deduction and the message', () => {
    const notice = approvalNotice(plantStatusRequest('notSprouted')) ?? '';
    assert.match(notice, /najmanje 15 dana/);
    assert.match(notice, /kupac dobiva natrag plaćeni iznos/);
    assert.match(notice, /farmeru se oduzima 50 %/);
    assert.match(notice, /Kupac će dobiti obavijest\.$/);
});
