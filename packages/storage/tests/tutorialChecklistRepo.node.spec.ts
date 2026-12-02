import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import {
    claimTutorialChecklistTask,
    createAccountInvitation,
    createEntity,
    createEvent,
    createRaisedBed,
    createUserWithPassword,
    earnSunflowers,
    getAllShoppingCarts,
    getOperations,
    getOrCreateShoppingCart,
    getSunflowers,
    getTutorialChecklistState,
    getUser,
    knownEvents,
    knownEventTypes,
    markTutorialChecklistTaskReady,
    setUserFavorite,
    storage,
    TutorialChecklistTaskNotClaimableError,
    tutorialChecklistTaskClaims,
    updateUser,
    upsertEntityType,
    upsertOrRemoveCartItem,
    upsertRaisedBedField,
} from '@gredice/storage';
import {
    createTestBlock,
    createTestGarden,
    ensureFarmId,
} from './helpers/testHelpers';
import { createTestDb } from './testDb';

async function createChecklistTestUser() {
    await ensureFarmId();
    const userName = `checklist-${randomUUID()}@example.test`;
    const userId = await createUserWithPassword(userName, 'password');
    const user = await getUser(userId);
    const accountId = user?.accounts[0]?.accountId;
    if (!accountId) {
        throw new Error('Test user account was not created');
    }
    return { accountId, userId };
}

function findChecklistTask(
    state: Awaited<ReturnType<typeof getTutorialChecklistState>>,
    taskKey: string,
) {
    return state.groups
        .flatMap((group) => group.tasks)
        .find((task) => task.key === taskKey);
}

test('tutorial checklist returns day groups and open tasks', async () => {
    createTestDb();
    const { accountId, userId } = await createChecklistTestUser();

    const state = await getTutorialChecklistState({ accountId, userId });

    assert.deepStrictEqual(
        state.groups.map((group) => group.id),
        ['day-1', 'day-2', 'day-3', 'open'],
    );
    assert.ok(state.totals.totalCount >= 30);
    assert.ok(
        state.groups
            .flatMap((group) => group.tasks)
            .some((task) => task.key === 'order-watering'),
    );
    const allTasks = state.groups.flatMap((group) => group.tasks);
    const onboardingTask = findChecklistTask(
        state,
        'complete-first-raised-bed-onboarding',
    );
    assert.ok(onboardingTask);
    assert.strictEqual(onboardingTask.status, 'available');
    assert.strictEqual(onboardingTask.claimable, false);
    assert.strictEqual(onboardingTask.actionTarget, 'raisedBedOnboarding');
    const openCartTask = allTasks.find((task) => task.key === 'open-cart');
    assert.ok(openCartTask);
    assert.strictEqual(openCartTask.status, 'available');
    assert.strictEqual(openCartTask.claimable, false);
    assert.ok(
        state.groups
            .find((group) => group.id === 'open')
            ?.tasks.some((task) => task.key === 'enter-referral-code'),
    );
    assert.strictEqual(state.totals.claimableCount, 0);
});

test('generated signup name does not complete the profile task', async () => {
    createTestDb();
    const { accountId, userId } = await createChecklistTestUser();

    const initial = findChecklistTask(
        await getTutorialChecklistState({ accountId, userId }),
        'update-profile',
    );
    assert.strictEqual(initial?.status, 'available');

    await updateUser({ id: userId, displayName: 'Moj vrtlar' });
    const edited = findChecklistTask(
        await getTutorialChecklistState({ accountId, userId }),
        'update-profile',
    );
    assert.strictEqual(edited?.status, 'ready');
});

test('tutorial checklist treats an active raised bed as first plan progress', async () => {
    createTestDb();
    const { accountId, userId } = await createChecklistTestUser();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createTestBlock(gardenId, 'checklist-active-bed');

    await createRaisedBed({
        accountId,
        gardenId,
        blockId,
        status: 'active',
    });

    const state = await getTutorialChecklistState({ accountId, userId });
    const task = findChecklistTask(
        state,
        'complete-first-raised-bed-onboarding',
    );

    assert.ok(task);
    assert.strictEqual(task.status, 'ready');
    assert.strictEqual(task.claimable, true);
    assert.strictEqual(task.completed, false);
});

test('tutorial checklist omits garden sharing and retains previously claimed rewards', async () => {
    createTestDb();
    const { accountId, userId } = await createChecklistTestUser();

    await storage().transaction(async (tx) => {
        await tx.insert(tutorialChecklistTaskClaims).values({
            accountId,
            taskKey: 'make-garden-public',
            rewardSunflowers: 500,
        });
        await earnSunflowers(accountId, 500, 'tutorial:make-garden-public', tx);
    });

    const state = await getTutorialChecklistState({ accountId, userId });

    assert.strictEqual(
        findChecklistTask(state, 'make-garden-public'),
        undefined,
    );
    assert.strictEqual(state.totals.earnedSunflowers, 500);
    assert.strictEqual(await getSunflowers(accountId), 1500);
});

test('tutorial checklist notification settings task becomes claimable after visiting settings', async () => {
    createTestDb();
    const { accountId, userId } = await createChecklistTestUser();

    const state = await markTutorialChecklistTaskReady({
        accountId,
        userId,
        taskKey: 'configure-notifications',
    });
    const task = findChecklistTask(state, 'configure-notifications');

    assert.ok(task);
    assert.strictEqual(task.status, 'ready');
    assert.strictEqual(task.claimable, true);
});

test('tutorial checklist treats pending account invitations as invite progress', async () => {
    createTestDb();
    const { accountId, userId } = await createChecklistTestUser();

    await createAccountInvitation(
        accountId,
        `invite-${randomUUID()}@example.test`,
        userId,
    );

    const state = await getTutorialChecklistState({ accountId, userId });
    const task = findChecklistTask(state, 'invite-account-user');

    assert.ok(task);
    assert.strictEqual(task.status, 'ready');
    assert.strictEqual(task.claimable, true);
});

test('tutorial checklist treats saved favorites as favorite progress', async () => {
    createTestDb();
    const { accountId, userId } = await createChecklistTestUser();
    await upsertEntityType({ name: 'plant', label: 'Plant' });
    const plantId = await createEntity('plant');

    await setUserFavorite({
        userId,
        entityType: 'plant',
        entityId: plantId,
        favorited: true,
    });

    const state = await getTutorialChecklistState({ accountId, userId });
    const task = findChecklistTask(state, 'favorite-one-item');

    assert.ok(task);
    assert.strictEqual(task.actionTarget, 'plantPicker');
    assert.strictEqual(task.status, 'ready');
    assert.strictEqual(task.claimable, true);
});

test('tutorial checklist manual task becomes claimable before reward claim', async () => {
    createTestDb();
    const { accountId, userId } = await createChecklistTestUser();

    const initialState = await getTutorialChecklistState({ accountId, userId });
    const initialTask = initialState.groups
        .flatMap((group) => group.tasks)
        .find((candidate) => candidate.key === 'open-operations');
    assert.ok(initialTask);
    assert.strictEqual(initialTask.status, 'available');
    assert.strictEqual(initialTask.claimable, false);
    assert.strictEqual(initialTask.completed, false);

    await assert.rejects(
        () =>
            claimTutorialChecklistTask({
                accountId,
                userId,
                taskKey: 'open-operations',
            }),
        TutorialChecklistTaskNotClaimableError,
    );
    assert.strictEqual(await getSunflowers(accountId), 1000);

    const readyState = await markTutorialChecklistTaskReady({
        accountId,
        userId,
        taskKey: 'open-operations',
    });
    const readyTask = readyState.groups
        .flatMap((group) => group.tasks)
        .find((candidate) => candidate.key === 'open-operations');
    assert.ok(readyTask);
    assert.strictEqual(readyTask.status, 'ready');
    assert.strictEqual(readyTask.claimable, true);
    assert.strictEqual(readyTask.completed, false);
    assert.strictEqual(await getSunflowers(accountId), 1000);

    await claimTutorialChecklistTask({
        accountId,
        userId,
        taskKey: 'open-operations',
    });

    assert.strictEqual(await getSunflowers(accountId), 1010);
    const state = await getTutorialChecklistState({ accountId, userId });
    const task = state.groups
        .flatMap((group) => group.tasks)
        .find((candidate) => candidate.key === 'open-operations');
    assert.ok(task);
    assert.strictEqual(task.status, 'claimed');
    assert.strictEqual(task.claimable, false);
    assert.strictEqual(task.completed, true);

    await assert.rejects(
        () =>
            claimTutorialChecklistTask({
                accountId,
                userId,
                taskKey: 'open-operations',
            }),
        TutorialChecklistTaskNotClaimableError,
    );
    assert.strictEqual(await getSunflowers(accountId), 1010);
});

test('tutorial checklist rejects derived task before signal exists', async () => {
    createTestDb();
    const { accountId, userId } = await createChecklistTestUser();

    await assert.rejects(
        () =>
            claimTutorialChecklistTask({
                accountId,
                userId,
                taskKey: 'plant-first',
            }),
        TutorialChecklistTaskNotClaimableError,
    );
});

test('tutorial planting milestones require recorded sowing through drafts, orders and confirmation', async () => {
    createTestDb();
    const { accountId, userId } = await createChecklistTestUser();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createTestBlock(gardenId, 'checklist-bed');
    const raisedBedId = await createRaisedBed({
        accountId,
        blockId,
        gardenId,
        status: 'active',
    });
    const cart = await getOrCreateShoppingCart(accountId);
    assert.ok(cart);

    const positions = Array.from({ length: 9 }, (_, index) => index);
    for (const positionIndex of positions) {
        await upsertOrRemoveCartItem(
            null,
            cart.id,
            (1000 + positionIndex).toString(),
            'plantSort',
            1,
            gardenId,
            raisedBedId,
            positionIndex,
        );
    }

    async function readMilestones() {
        const state = await getTutorialChecklistState({ accountId, userId });
        return [
            findChecklistTask(state, 'plant-first')?.status,
            findChecklistTask(state, 'plant-nine-in-bed')?.status,
            findChecklistTask(state, 'open-diary')?.status,
        ];
    }

    assert.deepEqual(await readMilestones(), [
        'available',
        'available',
        'blocked',
    ]);
    for (const positionIndex of positions) {
        await upsertOrRemoveCartItem(
            null,
            cart.id,
            (1000 + positionIndex).toString(),
            'plantSort',
            0,
            gardenId,
            raisedBedId,
            positionIndex,
        );
        await upsertRaisedBedField({ raisedBedId, positionIndex });
    }
    assert.deepEqual(await readMilestones(), [
        'available',
        'available',
        'blocked',
    ]);
    for (const positionIndex of positions) {
        await createEvent(
            knownEvents.raisedBedFields.plantPlaceV1(
                `${raisedBedId}|${positionIndex}`,
                {
                    plantSortId: (1000 + positionIndex).toString(),
                    scheduledDate: undefined,
                },
            ),
        );
    }
    assert.deepEqual(await readMilestones(), [
        'available',
        'available',
        'blocked',
    ]);

    await createEvent(
        knownEvents.raisedBedFields.plantUpdateV1(`${raisedBedId}|0`, {
            status: 'pendingVerification',
        }),
    );
    assert.deepEqual(await readMilestones(), [
        'available',
        'available',
        'blocked',
    ]);

    for (const positionIndex of positions) {
        await createEvent(
            knownEvents.raisedBedFields.plantUpdateV1(
                `${raisedBedId}|${positionIndex}`,
                { status: 'sowed' },
            ),
        );
        if (positionIndex === 0) {
            assert.deepEqual(await readMilestones(), [
                'ready',
                'available',
                'available',
            ]);
        }
    }
    assert.deepEqual(await readMilestones(), ['ready', 'ready', 'available']);

    await claimTutorialChecklistTask({
        accountId,
        userId,
        taskKey: 'plant-first',
    });
    assert.deepEqual(await readMilestones(), ['claimed', 'ready', 'available']);
    assert.equal(await getSunflowers(accountId), 1100);
});

test('tutorial field visits ignore old ready events and require an eligible field', async () => {
    createTestDb();
    const { accountId, userId } = await createChecklistTestUser();
    const gardenId = await createTestGarden({
        accountId,
        farmId: await ensureFarmId(),
    });
    const blockId = await createTestBlock(gardenId, 'Raised_Bed');
    const raisedBedId = await createRaisedBed({
        accountId,
        blockId,
        gardenId,
        status: 'active',
    });
    const evidence = { gardenId, raisedBedId, positionIndex: 0 };

    await createEvent({
        aggregateId: accountId,
        type: knownEventTypes.tutorialChecklist.taskReady,
        version: 1,
        data: { taskKey: 'open-diary', userId },
    });
    await assert.rejects(
        () =>
            markTutorialChecklistTaskReady({
                accountId,
                userId,
                taskKey: 'open-diary',
                evidence,
            }),
        TutorialChecklistTaskNotClaimableError,
    );

    await upsertRaisedBedField({ raisedBedId, positionIndex: 0 });
    await createEvent(
        knownEvents.raisedBedFields.plantPlaceV1(`${raisedBedId}|0`, {
            plantSortId: '101',
            scheduledDate: undefined,
        }),
    );
    await createEvent(
        knownEvents.raisedBedFields.plantUpdateV1(`${raisedBedId}|0`, {
            status: 'sowed',
        }),
    );
    const state = await getTutorialChecklistState({ accountId, userId });
    for (const taskKey of ['open-diary', 'review-planted-field']) {
        const task = findChecklistTask(state, taskKey);
        assert.equal(task?.status, 'available');
        assert.equal(task.plantedFields?.[0]?.raisedBedId, raisedBedId);
        await assert.rejects(
            () =>
                markTutorialChecklistTaskReady({ accountId, userId, taskKey }),
            TutorialChecklistTaskNotClaimableError,
        );
        await assert.rejects(
            () =>
                markTutorialChecklistTaskReady({
                    accountId,
                    userId,
                    taskKey,
                    evidence: { ...evidence, positionIndex: 1 },
                }),
            TutorialChecklistTaskNotClaimableError,
        );
        const ready = await markTutorialChecklistTaskReady({
            accountId,
            userId,
            taskKey,
            evidence,
        });
        assert.equal(findChecklistTask(ready, taskKey)?.status, 'ready');
    }
});

test('tutorial care rewards water and wait equally while preserving old claims', async () => {
    createTestDb();
    const taskKey = 'order-watering';
    const farmId = await ensureFarmId();

    for (const decision of ['water', 'wait'] as const) {
        const { accountId, userId } = await createChecklistTestUser();
        const gardenId = await createTestGarden({ accountId, farmId });
        const blockId = await createTestBlock(gardenId, 'Raised_Bed');
        const raisedBedId = await createRaisedBed({
            accountId,
            blockId,
            gardenId,
            status: decision === 'wait' ? 'new' : 'active',
        });
        const initial = await getTutorialChecklistState({ accountId, userId });
        const careTask = findChecklistTask(initial, taskKey);
        assert.equal(careTask?.status, 'available');
        assert.ok(
            careTask.careBeds?.some((bed) => bed.raisedBedId === raisedBedId),
        );
        await assert.rejects(
            () =>
                markTutorialChecklistTaskReady({
                    accountId,
                    userId,
                    taskKey,
                    evidence: { gardenId, raisedBedId },
                }),
            TutorialChecklistTaskNotClaimableError,
        );
        const input = {
            accountId,
            userId,
            taskKey,
            evidence: { decision, gardenId, raisedBedId },
        };
        const ready = await markTutorialChecklistTaskReady(input);
        assert.equal(findChecklistTask(ready, taskKey)?.status, 'ready');
        await claimTutorialChecklistTask({ accountId, userId, taskKey });
        const repeated = await markTutorialChecklistTaskReady(input);
        assert.equal(findChecklistTask(repeated, taskKey)?.status, 'claimed');
        assert.equal(await getSunflowers(accountId), 2000);
        assert.equal((await getOperations(accountId)).length, 0);
        const carts = await getAllShoppingCarts({
            status: null,
            filter: { accountId },
        });
        assert.equal(carts.flatMap((cart) => cart.items).length, 0);
    }

    const { accountId, userId } = await createChecklistTestUser();
    await storage().insert(tutorialChecklistTaskClaims).values({
        accountId,
        taskKey,
        rewardSunflowers: 1000,
    });
    const state = await getTutorialChecklistState({ accountId, userId });
    assert.equal(findChecklistTask(state, taskKey)?.status, 'claimed');
    assert.equal(state.totals.earnedSunflowers, 1000);
});
