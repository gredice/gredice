import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { imageObservablePlantFieldStatuses } from '@gredice/js/plants';
import { canUpdatePlantingTaskStatus } from '../../app/admin/schedule/scheduleShared';
import { fieldStatusChangeNotifiesCustomer } from './fieldStatusNotification';

function raisedBed(plantStatus: string, accountId: string | null = 'account') {
    return {
        id: 8,
        accountId,
        gardenId: 3,
        name: 'Gredica 8',
        fields: [
            {
                id: 1,
                active: true,
                positionIndex: 0,
                plantSortId: 14,
                plantStatus,
                plantStatusEventId: 15,
                plantCycles: [
                    {
                        active: true,
                        plantPlaceEventId: 13,
                        endedEventId: 15,
                        startedAt: new Date('2026-08-01T08:00:00Z'),
                        statusChanges: [],
                    },
                ],
            },
        ],
    };
}

let bed = raisedBed('sowed');
const createNotification = mock.fn(async () => 'notification');
const unused = async () => {
    throw new Error('Not used by this test');
};

mock.module('@gredice/storage', {
    exports: {
        assignPlantingTaskUsers: unused,
        cancelPlantingTaskWithRefund: unused,
        createEvent: async () => ({}),
        createNotification,
        getEntityFormatted: async () => ({ information: { name: 'Rajčica' } }),
        getPreviousPlantStatusChangedAtForUpdate: () => undefined,
        getRaisedBed: async () => bed,
        getRaisedBedFieldContext: unused,
        getRaisedBedFieldsWithEvents: async () => bed.fields,
        isPlantStatusEffectiveDateAllowed: () => true,
        knownEvents: { raisedBedFields: { plantUpdateV1: () => ({}) } },
        moveRaisedBedFieldPlantHistory: unused,
        setRaisedBedFieldWeedState: unused,
        submitPlantingTaskCompletion: unused,
        verifyPlantingTaskCompletion: unused,
        withPlantingScheduleTaskTransaction: async (
            _raisedBedId: number,
            _positionIndex: number,
            run: (transaction: unknown) => Promise<unknown>,
        ) => run({}),
    },
});
mock.module('next/cache', { exports: { revalidatePath: () => {} } });
mock.module('../../lib/auth/auth.ts', {
    exports: { auth: async () => ({ userId: 'admin' }) },
});

const { raisedBedFieldUpdatePlant } = await import(
    '../../app/(actions)/raisedBedFieldsActions'
);

async function saveStatus(status: string) {
    createNotification.mock.resetCalls();
    await raisedBedFieldUpdatePlant({
        raisedBedId: 8,
        positionIndex: 0,
        status,
        timestamp: '2026-09-01T10:00:00Z',
        expectedPlantCycleEventId: 13,
        expectedPlantCycleVersionEventId: 15,
        expectedPlantSortId: 14,
        expectedPlantStatus: bed.fields[0].plantStatus,
        expectedPlantStatusEventId: 15,
    });
    return createNotification.mock.callCount();
}

test('the form announces a message exactly when saving a status sends one', async () => {
    for (const current of imageObservablePlantFieldStatuses) {
        for (const next of imageObservablePlantFieldStatuses) {
            if (!canUpdatePlantingTaskStatus(current, next)) continue;
            bed = raisedBed(current);
            assert.equal(
                (await saveStatus(next)) > 0,
                fieldStatusChangeNotifiesCustomer(current, next),
                `${current} -> ${next}`,
            );
        }
    }
});

test('a bed without a customer has nobody to message', async () => {
    bed = raisedBed('sowed', null);
    assert.equal(await saveStatus('sprouted'), 0);
});
