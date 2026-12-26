import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import {
    acceptOperation,
    closeStorage,
    createAccount,
    createEvent,
    createOperation,
    knownEvents,
    raisedBeds,
    storage,
    upsertRaisedBedField,
} from '@gredice/storage';
import {
    createTestGarden,
    ensureFarmId,
} from '../../../packages/storage/tests/helpers/testHelpers';
import {
    getScheduleDayData,
    getScheduleUnconfirmedTaskCount,
} from '../app/admin/schedule/scheduleData';
import { countScheduleTasksAwaitingConfirmation } from '../app/admin/schedule/scheduleDayFilters';
import {
    getPendingAdminApprovalTaskCount,
    getPendingAdminApprovalTasks,
} from './approvalTasks';

const storageIntegrationEnabled =
    process.env.TEST_ENV === '1' && Boolean(process.env.POSTGRES_URL);
const day = 24 * 60 * 60 * 1000;

after(async () => {
    if (storageIntegrationEnabled) await closeStorage();
});

async function countTasksOnPages() {
    return {
        schedule: countScheduleTasksAwaitingConfirmation(
            await getScheduleDayData(new Date(), true),
        ),
        approvals: (await getPendingAdminApprovalTasks()).length,
    };
}

test('sidebar counts match the tasks on the schedule and approval pages', {
    skip: !storageIntegrationEnabled,
}, async () => {
    const before = await countTasksOnPages();
    const yesterday = new Date(Date.now() - day);
    const scheduled = { scheduledDate: yesterday.toISOString() };
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const [raisedBed] = await storage()
        .insert(raisedBeds)
        .values({ name: 'Gredica', physicalId: '7', accountId, gardenId })
        .returning({ id: raisedBeds.id });
    assert.ok(raisedBed);

    // The first sowing still has to be confirmed, the third one verified.
    const statuses = [undefined, 'planned', 'pendingVerification', 'sowed'];
    for (const [positionIndex, status] of statuses.entries()) {
        const aggregateId = `${raisedBed.id}|${positionIndex}`;
        await upsertRaisedBedField({
            raisedBedId: raisedBed.id,
            positionIndex,
        });
        await createEvent(
            knownEvents.raisedBedFields.plantPlaceV1(aggregateId, {
                plantSortId: '99',
                ...scheduled,
            }),
        );
        if (status) {
            await createEvent(
                knownEvents.raisedBedFields.plantUpdateV1(aggregateId, {
                    status,
                }),
            );
        }
    }

    const addOperation = () =>
        createOperation({
            entityId: 1,
            entityTypeName: 'operation',
            accountId,
            farmId,
            timestamp: yesterday,
        });
    // Two operations still have to be accepted, the last one verified.
    await addOperation();
    await createEvent(
        knownEvents.operations.scheduledV1(
            String(await addOperation()),
            scheduled,
        ),
    );
    await acceptOperation(await addOperation());
    await createEvent(
        knownEvents.operations.completedV1(String(await addOperation()), {
            completedBy: 'farmer-1',
        }),
    );

    const onPages = await countTasksOnPages();
    assert.deepEqual(
        {
            schedule: await getScheduleUnconfirmedTaskCount(),
            approvals: await getPendingAdminApprovalTaskCount(),
        },
        onPages,
    );
    assert.deepEqual(
        {
            schedule: onPages.schedule - before.schedule,
            approvals: onPages.approvals - before.approvals,
        },
        { schedule: 3, approvals: 2 },
    );
});
