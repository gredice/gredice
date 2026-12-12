import type { EntityStandardized } from '@gredice/storage';
import { expect, test } from '@playwright/test';
import {
    type ComposeFarmTodayDataInput,
    composeFarmTodayData,
    type FarmTodayOperationInput,
    type FarmTodayOperationsSourceData,
    type FarmTodayPlantingInput,
    type FarmTodayPlantingsSourceData,
    type FarmTodayRaisedBedInput,
    type FarmTodaySelectedPlantingInput,
    type FarmTodaySource,
} from './farmTodayModel';

const userId = 'farmer-1';
const otherUserId = 'farmer-2';
const dateKey = '2026-07-15';
const referenceDate = new Date('2026-07-15T10:00:00.000Z');
const overdueDate = new Date('2026-07-12T10:00:00.000Z');
const todayDate = new Date('2026-07-15T08:00:00.000Z');

function ready<T>(data: T): FarmTodaySource<T> {
    return { status: 'ready', data };
}

function unavailable<T>(): FarmTodaySource<T> {
    return { status: 'unavailable' };
}

function buildField(
    overrides: Partial<FarmTodayPlantingInput> = {},
): FarmTodayPlantingInput {
    return {
        active: true,
        assignedUserId: userId,
        assignedUserIds: [userId],
        id: 201,
        plantScheduledDate: todayDate,
        plantCycles: [
            {
                active: true,
                endedEventId: 1202,
                plantPlaceEventId: 1201,
            },
        ],
        plantSortId: 601,
        plantStatus: 'planned',
        positionIndex: 0,
        raisedBedId: 10,
        sowingLocation: 'direct',
        ...overrides,
    };
}

function buildRaisedBed({
    accountId = 'account-1',
    farmId = 1,
    fields = [],
    gardenId = 1,
    id = 10,
    plantings = [],
    physicalId = `A${id}`,
    status = 'active',
}: {
    accountId?: string;
    farmId?: number;
    fields?: FarmTodayPlantingInput[];
    gardenId?: number;
    id?: number;
    plantings?: FarmTodaySelectedPlantingInput[];
    physicalId?: string;
    status?: string;
} = {}): FarmTodayRaisedBedInput {
    return {
        accountId,
        farmId,
        fields,
        gardenId,
        id,
        plantings,
        physicalId,
        status,
    };
}

function buildOperation(
    overrides: Partial<FarmTodayOperationInput> = {},
): FarmTodayOperationInput {
    return {
        assignedUserId: userId,
        assignedUserIds: [userId],
        entityId: 701,
        farmId: 1,
        id: 101,
        raisedBedFieldId: null,
        raisedBedId: 10,
        scheduledDate: todayDate,
        status: 'planned',
        taskVersionEventId: 1101,
        ...overrides,
    };
}

function buildDefinition({
    duration = 20,
    id = 701,
    label = `Radnja ${id}`,
    visualReward,
}: {
    duration?: number;
    id?: number;
    label?: string;
    visualReward?: 'harvest' | 'watering';
} = {}): EntityStandardized {
    return {
        id,
        attributes: { duration, visualReward },
        information: { label },
    };
}

function emptyPlantings(): FarmTodayPlantingsSourceData {
    return { raisedBeds: [], scheduledFields: [] };
}

function emptyOperations(): FarmTodayOperationsSourceData {
    return {
        authorizationScope: 'farmMembership',
        pendingOperations: [],
        pendingOperationsComplete: true,
        raisedBeds: [],
        raisedBedsComplete: true,
        scheduledOperations: [],
        scheduledOperationsComplete: true,
    };
}

function buildSelectedPlanting({
    completion = null,
    id,
    memberships,
    plantCount,
    plantSortId,
    plantsPerAxis,
    selectedSeedingDistanceCm,
    spanColumns,
    spanRows,
    taskStatus = 'planned',
}: {
    completion?: NonNullable<
        FarmTodaySelectedPlantingInput['selectedTask']
    >['completion'];
    id: number;
    memberships: readonly {
        positionIndex: number;
        raisedBedId?: number;
    }[];
    plantCount: number;
    plantSortId: number;
    plantsPerAxis: number;
    selectedSeedingDistanceCm: number;
    spanColumns: number;
    spanRows: number;
    taskStatus?: NonNullable<
        FarmTodaySelectedPlantingInput['selectedTask']
    >['status'];
}): FarmTodaySelectedPlantingInput {
    return {
        configurationSource: 'selected',
        id,
        memberships: memberships.map(({ positionIndex, raisedBedId }) => ({
            raisedBedField: { positionIndex, raisedBedId: raisedBedId ?? 10 },
        })),
        plantCount,
        plantSortId,
        plantsPerAxis,
        selectedSeedingDistanceCm,
        selectedTask: {
            assignedUserIds: [userId],
            block: null,
            completion,
            identity: {
                expectedLifecycleVersionEventId: 9000 + id,
                expectedPlantSortId: plantSortId,
                kind: 'selected',
                plantingId: id,
            },
            scheduledDate: dateKey,
            sowingLocation: 'direct',
            status: taskStatus,
        },
        spanColumns,
        spanRows,
    };
}

function buildInput(
    overrides: Partial<ComposeFarmTodayDataInput> = {},
): ComposeFarmTodayDataInput {
    return {
        dateKey,
        farms: ready([{ id: 1, name: 'Gredice farma' }]),
        operationDefinitions: ready([]),
        operations: ready(emptyOperations()),
        plantings: ready(emptyPlantings()),
        plantSorts: ready([]),
        referenceDate,
        userId,
        ...overrides,
    };
}

test('shows immutable density and count for same-field and multi-field selected sowing', () => {
    const densePlanting = buildSelectedPlanting({
        id: 301,
        memberships: [{ positionIndex: 0 }],
        plantCount: 16,
        plantSortId: 601,
        plantsPerAxis: 4,
        selectedSeedingDistanceCm: 7.5,
        spanColumns: 1,
        spanRows: 1,
    });
    const multiFieldPlanting = buildSelectedPlanting({
        id: 302,
        memberships: [
            { positionIndex: 6 },
            { positionIndex: 7 },
            { positionIndex: 0, raisedBedId: 11 },
            { positionIndex: 1, raisedBedId: 11 },
        ],
        plantCount: 1,
        plantSortId: 602,
        plantsPerAxis: 1,
        selectedSeedingDistanceCm: 60,
        spanColumns: 2,
        spanRows: 2,
    });
    const unrelatedRaisedBed = buildRaisedBed({ id: 5, physicalId: 'B' });
    const raisedBed = buildRaisedBed({ physicalId: 'A' });
    const pairedRaisedBed = buildRaisedBed({ id: 11, physicalId: 'A' });
    const result = composeFarmTodayData(
        buildInput({
            plantings: ready({
                raisedBeds: [unrelatedRaisedBed, raisedBed, pairedRaisedBed],
                scheduledFields: [],
                scheduledSelectedPlantings: [
                    { planting: densePlanting, raisedBedId: raisedBed.id },
                    { planting: multiFieldPlanting, raisedBedId: raisedBed.id },
                ],
            }),
            plantSorts: ready([
                { id: 601, information: { name: 'Mrkva' } },
                { id: 602, information: { name: 'Tikvica' } },
            ]),
        }),
    );

    expect(result.status).toBe('ready');
    if (result.status !== 'ready') {
        return;
    }
    expect(result.focusQueue.map(({ label }) => label)).toEqual([
        'Sijanje: Mrkva · 1 × 1 polja · gustoća 4 × 4 · ukupno 16 biljaka · razmak 7.5 cm',
        'Sijanje: Tikvica · 2 × 2 polja · gustoća 1 × 1 · ukupno 1 biljka · razmak 60 cm',
    ]);
    expect(result.focusQueue.map(({ fieldNumbers }) => fieldNumbers)).toEqual([
        [1],
        [7, 8, 10, 11],
    ]);
});

test('keeps an earlier selected completion visible until Admin verification', () => {
    const pendingPlanting = buildSelectedPlanting({
        completion: {
            completedAt: overdueDate,
            completedBy: userId,
            eventId: 9301,
            images: [],
            status: 'pendingVerification',
        },
        id: 303,
        memberships: [{ positionIndex: 2 }],
        plantCount: 4,
        plantSortId: 601,
        plantsPerAxis: 2,
        selectedSeedingDistanceCm: 15,
        spanColumns: 1,
        spanRows: 1,
        taskStatus: 'pendingVerification',
    });
    const raisedBed = buildRaisedBed({ plantings: [pendingPlanting] });
    const result = composeFarmTodayData(
        buildInput({
            plantings: ready({
                raisedBeds: [raisedBed],
                scheduledFields: [],
                scheduledSelectedPlantings: [],
            }),
            plantSorts: ready([{ id: 601, information: { name: 'Bosiljak' } }]),
        }),
    );

    expect(result.status).toBe('ready');
    if (result.status !== 'ready') {
        return;
    }
    expect(result.summary.pendingVerification).toBe(1);
    expect(
        result.attentionItems
            .filter((item) => item.reasons.includes('pendingVerification'))
            .map((item) => item.task.key),
    ).toEqual(['selected-planting:303']);
});

test('composes mixed operation and planting work without merging pending into completed', () => {
    const operationMine = buildOperation({
        requestNote: '  Sačuvajte zdrave listove.  ',
        id: 101,
        entityId: 701,
        scheduledDate: overdueDate,
    });
    const operationShared = buildOperation({
        assignedUserId: null,
        assignedUserIds: [],
        entityId: 702,
        id: 102,
        scheduledDate: undefined,
    });
    const operationOther = buildOperation({
        assignedUserId: otherUserId,
        assignedUserIds: [otherUserId, userId],
        entityId: 703,
        id: 103,
    });
    const operationPending = buildOperation({
        completedAt: new Date('2026-07-13T08:00:00.000Z'),
        entityId: 704,
        id: 104,
        status: 'pendingVerification',
    });
    const operationCompleted = buildOperation({
        completedAt: todayDate,
        entityId: 705,
        id: 105,
        status: 'completed',
    });
    const plantingMine = buildField({
        id: 201,
        plantScheduledDate: overdueDate,
    });
    const plantingShared = buildField({
        assignedUserId: null,
        assignedUserIds: [],
        id: 202,
        plantScheduledDate: undefined,
    });
    const plantingOther = buildField({
        assignedUserId: otherUserId,
        assignedUserIds: [otherUserId],
        id: 203,
    });
    const plantingPending = buildField({
        id: 204,
        plantSowDate: new Date('2026-07-13T08:00:00.000Z'),
        plantStatus: 'pendingVerification',
    });
    const plantingCompleted = buildField({
        id: 205,
        plantSowDate: todayDate,
        plantStatus: 'sowed',
    });
    const raisedBed = buildRaisedBed({
        fields: [
            plantingMine,
            plantingShared,
            plantingOther,
            plantingPending,
            plantingCompleted,
        ],
    });
    const operationDefinitions = [
        {
            ...buildDefinition({
                id: 701,
                duration: 20,
                visualReward: 'watering',
            }),
            conditions: {
                completionAttachImagesRequired: true,
                completionAttachNotes: true,
            },
        },
        buildDefinition({ id: 702, duration: 10 }),
        buildDefinition({ id: 703 }),
        buildDefinition({ id: 704 }),
        buildDefinition({ id: 705 }),
    ];
    const result = composeFarmTodayData(
        buildInput({
            operationDefinitions: ready(operationDefinitions),
            operations: ready({
                authorizationScope: 'farmMembership',
                pendingOperations: [operationPending],
                pendingOperationsComplete: true,
                raisedBeds: [raisedBed],
                raisedBedsComplete: true,
                scheduledOperations: [
                    operationMine,
                    operationShared,
                    operationOther,
                    operationCompleted,
                ],
                scheduledOperationsComplete: true,
            }),
            plantings: ready({
                raisedBeds: [raisedBed],
                scheduledFields: [
                    plantingMine,
                    plantingShared,
                    plantingOther,
                    plantingCompleted,
                ],
            }),
            plantSorts: ready([{ id: 601, information: { name: 'Rajčica' } }]),
        }),
    );

    expect(result.status).toBe('ready');
    if (result.status !== 'ready') {
        return;
    }

    expect(result.workState).toBe('hasWork');
    expect(result.summary).toEqual({
        assignedToMe: 2,
        completed: 2,
        countsComplete: true,
        overdue: 2,
        pendingVerification: 2,
        remaining: 4,
        remainingDuration: { complete: true, minutes: 40 },
        unassigned: 2,
    });
    expect(result.focusQueue.map((task) => task.key)).toEqual([
        'operation:101',
        'planting:201',
        'operation:102',
        'planting:202',
    ]);
    expect(
        result.attentionItems
            .filter((item) => item.reasons.includes('pendingVerification'))
            .map((item) => item.task.key),
    ).toEqual(['operation:104', 'planting:204']);
    expect(result.focusQueue.map((task) => task.key)).not.toContain(
        'operation:103',
    );
    expect(result.focusQueue.map((task) => task.key)).not.toContain(
        'planting:203',
    );

    const operationTask = result.focusQueue.find(
        (task) => task.key === 'operation:101',
    );
    expect(operationTask?.proofRequirements).toEqual({
        images: 'required',
        notes: 'optional',
    });
    expect(operationTask?.requestNote).toBe('Sačuvajte zdrave listove.');
    expect(operationTask?.href).toBe('/operations/701');
    expect(
        operationTask?.kind === 'operation'
            ? operationTask.operationGroup
            : null,
    ).toBe('watering');
    expect(operationTask?.actionTarget).toEqual({
        expectedEntityId: 701,
        expectedTaskVersionEventId: 1101,
        kind: 'operation',
        operationId: 101,
    });
    const plantingTask = result.focusQueue.find(
        (task) => task.key === 'planting:201',
    );
    expect(plantingTask?.actionTarget).toEqual({
        expectedPlantCycleEventId: 1201,
        expectedPlantCycleVersionEventId: 1202,
        expectedPlantSortId: 601,
        kind: 'planting',
        positionIndex: 0,
        raisedBedId: 10,
    });
});

test('shows the greenhouse transplant quantity in Today operation work', () => {
    const greenhouseParsley = buildField({
        id: 211,
        plantSortId: 213,
        sowingLocation: 'greenhouse',
    });
    const raisedBed = buildRaisedBed({ fields: [greenhouseParsley] });
    const transplanting = buildOperation({
        entityId: 593,
        id: 111,
        raisedBedFieldId: greenhouseParsley.id,
    });
    const result = composeFarmTodayData(
        buildInput({
            operationDefinitions: ready([
                buildDefinition({
                    id: 593,
                    label: 'Presađivanje presadnica',
                }),
            ]),
            operations: ready({
                authorizationScope: 'farmMembership',
                pendingOperations: [],
                pendingOperationsComplete: true,
                raisedBeds: [raisedBed],
                raisedBedsComplete: true,
                scheduledOperations: [transplanting],
                scheduledOperationsComplete: true,
            }),
            plantSorts: ready([
                {
                    id: 213,
                    information: {
                        name: 'Peršin lisnati',
                        plant: {
                            id: 148,
                            attributes: { seedingDistance: 15 },
                        },
                    },
                },
            ]),
        }),
    );

    expect(result.status).toBe('ready');
    if (result.status !== 'ready') {
        return;
    }
    expect(result.focusQueue.map(({ label }) => label)).toEqual([
        'Presađivanje presadnica: Peršin lisnati · presaditi 4 biljke u polje',
    ]);
});

test('keeps physical positions continuous across raised-bed blocks', () => {
    const firstField = buildField({ id: 201, raisedBedId: 10 });
    const secondField = buildField({ id: 202, raisedBedId: 11 });
    const firstRaisedBed = buildRaisedBed({
        fields: [firstField],
        id: 10,
        physicalId: '15',
    });
    const secondRaisedBed = buildRaisedBed({
        fields: [secondField],
        id: 11,
        physicalId: '15',
    });
    const result = composeFarmTodayData(
        buildInput({
            plantings: ready({
                raisedBeds: [firstRaisedBed, secondRaisedBed],
                scheduledFields: [firstField, secondField],
            }),
            plantSorts: ready([{ id: 601, information: { name: 'Rajčica' } }]),
        }),
    );

    expect(result.status).toBe('ready');
    if (result.status !== 'ready') {
        return;
    }

    const positionByTaskKey = new Map(
        result.focusQueue.map((task) => [
            task.key,
            task.location.kind === 'farm' ? null : task.location.positionNumber,
        ]),
    );
    expect(positionByTaskKey.get('planting:201')).toBe(1);
    expect(positionByTaskKey.get('planting:202')).toBe(10);
});

test('hides actionable work on abandoned beds but keeps blocker history visible', () => {
    const plannedPlanting = buildField({ id: 201 });
    const blockedPlanting = buildField({
        blockedAt: todayDate,
        id: 202,
        plantStatus: 'blocked',
    });
    const raisedBed = buildRaisedBed({
        fields: [plannedPlanting, blockedPlanting],
        status: 'abandoned',
    });
    const plannedOperation = buildOperation({ id: 101 });
    const blockedOperation = buildOperation({
        blockedAt: todayDate,
        id: 102,
        status: 'blocked',
    });
    const result = composeFarmTodayData(
        buildInput({
            operationDefinitions: ready([buildDefinition()]),
            operations: ready({
                authorizationScope: 'farmMembership',
                pendingOperations: [],
                pendingOperationsComplete: true,
                raisedBeds: [raisedBed],
                raisedBedsComplete: true,
                scheduledOperations: [plannedOperation, blockedOperation],
                scheduledOperationsComplete: true,
            }),
            plantings: ready({
                raisedBeds: [raisedBed],
                scheduledFields: [plannedPlanting, blockedPlanting],
            }),
            plantSorts: ready([{ id: 601, information: { name: 'Rajčica' } }]),
        }),
    );

    expect(result.status).toBe('ready');
    if (result.status !== 'ready') {
        return;
    }

    expect(result.focusQueue).toEqual([]);
    expect(result.attentionItems.map((item) => item.task.key)).toEqual([
        'operation:102',
        'planting:202',
    ]);
});

test('keeps shared work actionable but omits other-farmer and unrelated-farm details', () => {
    const sharedOperation = buildOperation({
        assignedUserId: null,
        assignedUserIds: [],
        entityId: 711,
        id: 111,
    });
    const otherOperation = buildOperation({
        assignedUserId: otherUserId,
        assignedUserIds: [otherUserId],
        entityId: 712,
        id: 112,
    });
    const malformedOperation = buildOperation({
        entityId: 713,
        farmId: 1,
        id: 113,
        raisedBedId: 999,
    });
    const unrelatedFarmOperation = buildOperation({
        entityId: 714,
        farmId: 2,
        id: 114,
        raisedBedId: null,
    });
    const mismatchedFarmOperation = buildOperation({
        entityId: 715,
        farmId: 2,
        id: 115,
        raisedBedId: 10,
    });
    const unrelatedField = buildField({ id: 299, raisedBedId: 99 });
    const result = composeFarmTodayData(
        buildInput({
            operationDefinitions: ready([
                buildDefinition({ id: 711, label: 'Zajednička radnja' }),
                buildDefinition({ id: 712, label: 'Tuđa tajna radnja' }),
                buildDefinition({ id: 713, label: 'Kriva lokacija' }),
                buildDefinition({ id: 714, label: 'Radnja tuđe farme' }),
                buildDefinition({ id: 715, label: 'Krivi vlasnik gredice' }),
            ]),
            operations: ready({
                authorizationScope: 'farmMembership',
                pendingOperations: [],
                pendingOperationsComplete: true,
                raisedBeds: [buildRaisedBed()],
                raisedBedsComplete: true,
                scheduledOperations: [
                    sharedOperation,
                    otherOperation,
                    malformedOperation,
                    unrelatedFarmOperation,
                    mismatchedFarmOperation,
                ],
                scheduledOperationsComplete: true,
            }),
            plantings: ready({
                raisedBeds: [
                    buildRaisedBed(),
                    buildRaisedBed({
                        farmId: 2,
                        fields: [unrelatedField],
                        id: 99,
                    }),
                ],
                scheduledFields: [unrelatedField],
            }),
        }),
    );

    expect(result.status).toBe('ready');
    if (result.status !== 'ready') {
        return;
    }

    expect(result.focusQueue.map((task) => task.key)).toEqual([
        'operation:111',
    ]);
    expect(result.summary.assignedToMe).toBe(0);
    expect(result.summary.unassigned).toBe(1);
    expect(
        result.attentionItems.find((item) => item.task.key === 'operation:111')
            ?.reasons,
    ).toContain('unassigned');
    expect(JSON.stringify(result)).not.toContain('Tuđa tajna radnja');
    expect(JSON.stringify(result)).not.toContain('Kriva lokacija');
    expect(JSON.stringify(result)).not.toContain('Radnja tuđe farme');
    expect(JSON.stringify(result)).not.toContain('Krivi vlasnik gredice');
    expect(JSON.stringify(result)).not.toContain('planting:299');
});

test('uses the primary operation assignee until completion authorization supports multiple assignees', () => {
    const result = composeFarmTodayData(
        buildInput({
            operationDefinitions: ready([buildDefinition()]),
            operations: ready({
                authorizationScope: 'farmMembership',
                pendingOperations: [],
                pendingOperationsComplete: true,
                raisedBeds: [buildRaisedBed()],
                raisedBedsComplete: true,
                scheduledOperations: [
                    buildOperation({
                        assignedUserId: otherUserId,
                        assignedUserIds: [otherUserId, userId],
                    }),
                ],
                scheduledOperationsComplete: true,
            }),
        }),
    );

    expect(result.status).toBe('ready');
    if (result.status !== 'ready') {
        return;
    }
    expect(result.workState).toBe('noAssignedWork');
    expect(result.focusQueue).toEqual([]);
    expect(result.summary.remaining).toBe(0);
});

test('uses array-only operation assignments when the primary assignee is missing', () => {
    const mine = buildOperation({
        assignedUserId: null,
        assignedUserIds: [otherUserId, userId],
        id: 121,
    });
    const other = buildOperation({
        assignedUserId: null,
        assignedUserIds: [otherUserId],
        id: 122,
    });
    const result = composeFarmTodayData(
        buildInput({
            operationDefinitions: ready([buildDefinition()]),
            operations: ready({
                authorizationScope: 'farmMembership',
                pendingOperations: [],
                pendingOperationsComplete: true,
                raisedBeds: [buildRaisedBed()],
                raisedBedsComplete: true,
                scheduledOperations: [mine, other],
                scheduledOperationsComplete: true,
            }),
        }),
    );

    expect(result.status).toBe('ready');
    if (result.status !== 'ready') {
        return;
    }
    expect(result.focusQueue.map((task) => task.key)).toEqual([
        'operation:121',
    ]);
    expect(result.summary.assignedToMe).toBe(1);
});

test('treats planting multi-assignment containing the current user as mine', () => {
    const field = buildField({
        assignedUserId: otherUserId,
        assignedUserIds: [otherUserId, userId],
    });
    const assignedElsewhere = buildField({
        assignedUserId: userId,
        assignedUserIds: [otherUserId],
        id: 202,
    });
    const result = composeFarmTodayData(
        buildInput({
            plantings: ready({
                raisedBeds: [
                    buildRaisedBed({ fields: [field, assignedElsewhere] }),
                ],
                scheduledFields: [field, assignedElsewhere],
            }),
            plantSorts: ready([{ id: 601, information: { name: 'Rajčica' } }]),
        }),
    );

    expect(result.status).toBe('ready');
    if (result.status !== 'ready') {
        return;
    }
    expect(result.focusQueue.map((task) => task.key)).toEqual(['planting:201']);
    expect(result.summary.assignedToMe).toBe(1);
    expect(result.summary.unassigned).toBe(0);
});

test('uses Zagreb day boundaries for overdue state and deterministic focus order', () => {
    const justBeforeZagrebMidnight = new Date('2026-07-14T21:59:59.000Z');
    const atZagrebMidnight = new Date('2026-07-14T22:00:00.000Z');
    const overdue = buildField({
        id: 211,
        plantScheduledDate: justBeforeZagrebMidnight,
    });
    const today = buildField({
        id: 212,
        plantScheduledDate: atZagrebMidnight,
    });
    const undated = buildField({
        id: 213,
        plantScheduledDate: undefined,
    });
    const raisedBed = buildRaisedBed({ fields: [overdue, today, undated] });
    const result = composeFarmTodayData(
        buildInput({
            plantings: ready({
                raisedBeds: [raisedBed],
                scheduledFields: [today, undated, overdue],
            }),
            plantSorts: ready([{ id: 601, information: { name: 'Rajčica' } }]),
        }),
    );

    expect(result.status).toBe('ready');
    if (result.status !== 'ready') {
        return;
    }
    expect(result.summary.overdue).toBe(1);
    expect(result.focusQueue.map((task) => task.key)).toEqual([
        'planting:211',
        'planting:212',
        'planting:213',
    ]);
});

test('surfaces durable blocked work as attention with its reason and timestamp', () => {
    const operationBlockedAt = new Date('2026-07-15T08:30:00.000Z');
    const plantingBlockedAt = new Date('2026-07-15T09:00:00.000Z');
    const blockedOperation = buildOperation({
        blockedAt: operationBlockedAt,
        blockReasonLabel: 'Nedostaje materijal',
        id: 141,
        status: 'blocked',
    });
    const blockedPlanting = buildField({
        blockedAt: plantingBlockedAt,
        blockReasonLabel: 'Lokacija nije spremna',
        id: 241,
        plantStatus: 'blocked',
    });
    const raisedBed = buildRaisedBed({ fields: [blockedPlanting] });
    const result = composeFarmTodayData(
        buildInput({
            operationDefinitions: ready([buildDefinition()]),
            operations: ready({
                authorizationScope: 'farmMembership',
                pendingOperations: [],
                pendingOperationsComplete: true,
                raisedBeds: [raisedBed],
                raisedBedsComplete: true,
                scheduledOperations: [blockedOperation],
                scheduledOperationsComplete: true,
            }),
            plantings: ready({
                raisedBeds: [raisedBed],
                scheduledFields: [blockedPlanting],
            }),
            plantSorts: ready([{ id: 601, information: { name: 'Rajčica' } }]),
        }),
    );

    expect(result.status).toBe('ready');
    if (result.status !== 'ready') {
        return;
    }

    expect(result.focusQueue).toEqual([]);
    expect(result.summary).toEqual({
        assignedToMe: 0,
        completed: 0,
        countsComplete: true,
        overdue: 0,
        pendingVerification: 0,
        remaining: 0,
        remainingDuration: { complete: true, minutes: 0 },
        unassigned: 0,
    });
    expect(
        result.attentionItems.map(({ reasons, task }) => ({
            blocker: task.blocker,
            key: task.key,
            occurredAt: task.occurredAt,
            reasons,
            state: task.state,
        })),
    ).toEqual([
        {
            blocker: {
                occurredAt: operationBlockedAt.toISOString(),
                reason: 'Nedostaje materijal',
            },
            key: 'operation:141',
            occurredAt: operationBlockedAt.toISOString(),
            reasons: ['blocked'],
            state: 'blocked',
        },
        {
            blocker: {
                occurredAt: plantingBlockedAt.toISOString(),
                reason: 'Lokacija nije spremna',
            },
            key: 'planting:241',
            occurredAt: plantingBlockedAt.toISOString(),
            reasons: ['blocked'],
            state: 'blocked',
        },
    ]);
    expect(result.workState).toBe('hasWork');
});

test('returns explicit no-farm, empty, no-assigned-work, and all-done states', () => {
    expect(composeFarmTodayData(buildInput({ farms: ready([]) }))).toEqual({
        dataIssues: [],
        dateKey,
        status: 'noFarm',
    });

    const empty = composeFarmTodayData(buildInput());
    expect(empty.status).toBe('ready');
    if (empty.status === 'ready') {
        expect(empty.workState).toBe('empty');
    }

    const otherField = buildField({
        assignedUserId: otherUserId,
        assignedUserIds: [otherUserId],
    });
    const noAssignedWork = composeFarmTodayData(
        buildInput({
            plantings: ready({
                raisedBeds: [buildRaisedBed({ fields: [otherField] })],
                scheduledFields: [otherField],
            }),
        }),
    );
    expect(noAssignedWork.status).toBe('ready');
    if (noAssignedWork.status === 'ready') {
        expect(noAssignedWork.workState).toBe('noAssignedWork');
    }

    const completed = buildField({ plantStatus: 'sowed' });
    const allDone = composeFarmTodayData(
        buildInput({
            plantings: ready({
                raisedBeds: [buildRaisedBed({ fields: [completed] })],
                scheduledFields: [completed],
            }),
            plantSorts: ready([{ id: 601, information: { name: 'Rajčica' } }]),
        }),
    );
    expect(allDone.status).toBe('ready');
    if (allDone.status === 'ready') {
        expect(allDone.workState).toBe('allDone');
        expect(allDone.summary.completed).toBe(1);
    }
});

test('keeps available work in partial results and never turns total source failure into empty', () => {
    const operation = buildOperation({ farmId: null });
    const partial = composeFarmTodayData(
        buildInput({
            operationDefinitions: unavailable(),
            operations: ready({
                authorizationScope: 'farmMembership',
                pendingOperations: [],
                pendingOperationsComplete: true,
                raisedBeds: [],
                raisedBedsComplete: false,
                scheduledOperations: [operation],
                scheduledOperationsComplete: true,
            }),
            plantings: unavailable(),
        }),
    );

    expect(partial.status).toBe('partial');
    if (partial.status === 'partial') {
        expect(partial.workState).toBe('hasWork');
        expect(partial.summary.countsComplete).toBe(false);
        expect(partial.focusQueue).toHaveLength(1);
        expect(partial.focusQueue[0]?.location).toEqual({
            farmId: null,
            groupKey: 'missing-10|garden:null|account:null|farm:null',
            kind: 'raisedBed',
            label: 'Gredica 10',
            physicalId: null,
            positionIndex: null,
            positionNumber: null,
            raisedBedId: 10,
        });
        expect(partial.focusQueue[0]?.durationMinutes).toBeNull();
        expect(partial.focusQueue[0]?.proofRequirements).toEqual({
            images: 'unknown',
            notes: 'unknown',
        });
        expect(partial.summary.remainingDuration).toEqual({
            complete: false,
            minutes: 0,
        });
        expect(partial.dataIssues).toEqual([
            'plantingsUnavailable',
            'operationDefinitionsUnavailable',
        ]);
    }

    const field = buildField();
    const oppositePartial = composeFarmTodayData(
        buildInput({
            operations: unavailable(),
            plantings: ready({
                raisedBeds: [buildRaisedBed({ fields: [field] })],
                scheduledFields: [field],
            }),
            plantSorts: ready([{ id: 601, information: { name: 'Rajčica' } }]),
        }),
    );
    expect(oppositePartial.status).toBe('partial');
    if (oppositePartial.status === 'partial') {
        expect(oppositePartial.workState).toBe('hasWork');
        expect(oppositePartial.summary.countsComplete).toBe(false);
        expect(oppositePartial.focusQueue.map((task) => task.key)).toEqual([
            'planting:201',
        ]);
        expect(oppositePartial.dataIssues).toEqual(['operationsUnavailable']);
    }

    const subreadPartial = composeFarmTodayData(
        buildInput({
            operationDefinitions: ready([buildDefinition()]),
            operations: ready({
                authorizationScope: 'farmMembership',
                pendingOperations: [],
                pendingOperationsComplete: false,
                raisedBeds: [buildRaisedBed()],
                raisedBedsComplete: true,
                scheduledOperations: [operation],
                scheduledOperationsComplete: true,
            }),
        }),
    );
    expect(subreadPartial.status).toBe('partial');
    if (subreadPartial.status === 'partial') {
        expect(subreadPartial.workState).toBe('hasWork');
        expect(subreadPartial.summary.countsComplete).toBe(false);
        expect(subreadPartial.dataIssues).toEqual([
            'pendingOperationsUnavailable',
        ]);
    }

    const knownPending = buildOperation({
        id: 131,
        status: 'pendingVerification',
    });
    const reverseSubreadPartial = composeFarmTodayData(
        buildInput({
            operationDefinitions: ready([buildDefinition()]),
            operations: ready({
                authorizationScope: 'farmMembership',
                pendingOperations: [knownPending],
                pendingOperationsComplete: true,
                raisedBeds: [buildRaisedBed()],
                raisedBedsComplete: true,
                scheduledOperations: [],
                scheduledOperationsComplete: false,
            }),
        }),
    );
    expect(reverseSubreadPartial.status).toBe('partial');
    if (reverseSubreadPartial.status === 'partial') {
        expect(reverseSubreadPartial.workState).toBe('incomplete');
        expect(reverseSubreadPartial.summary.pendingVerification).toBe(1);
        expect(
            reverseSubreadPartial.attentionItems.map((item) => item.task.key),
        ).toContain('operation:131');
        expect(reverseSubreadPartial.dataIssues).toEqual([
            'scheduledOperationsUnavailable',
        ]);
    }

    const incompleteEmpty = composeFarmTodayData(
        buildInput({ operations: unavailable() }),
    );
    expect(incompleteEmpty.status).toBe('partial');
    if (incompleteEmpty.status === 'partial') {
        expect(incompleteEmpty.workState).toBe('incomplete');
        expect(incompleteEmpty.summary.countsComplete).toBe(false);
        expect(incompleteEmpty.summary.remainingDuration.complete).toBe(false);
    }

    expect(
        composeFarmTodayData(
            buildInput({
                operations: unavailable(),
                plantings: unavailable(),
            }),
        ),
    ).toEqual({
        dataIssues: ['plantingsUnavailable', 'operationsUnavailable'],
        dateKey,
        status: 'unavailable',
    });

    expect(composeFarmTodayData(buildInput({ farms: unavailable() }))).toEqual({
        dataIssues: ['farmsUnavailable'],
        dateKey,
        status: 'unavailable',
    });
});

test('retains tasks with safe fallbacks when individual directory entries are missing', () => {
    const field = buildField();
    const operation = buildOperation();
    const result = composeFarmTodayData(
        buildInput({
            operationDefinitions: ready([]),
            operations: ready({
                authorizationScope: 'farmMembership',
                pendingOperations: [],
                pendingOperationsComplete: true,
                raisedBeds: [buildRaisedBed()],
                raisedBedsComplete: true,
                scheduledOperations: [operation],
                scheduledOperationsComplete: true,
            }),
            plantings: ready({
                raisedBeds: [buildRaisedBed({ fields: [field] })],
                scheduledFields: [field],
            }),
            plantSorts: ready([]),
        }),
    );

    expect(result.status).toBe('partial');
    if (result.status !== 'partial') {
        return;
    }
    expect(result.focusQueue.map((task) => task.label)).toEqual([
        'Radnja #701',
        'Sijanje: Nepoznata biljka',
    ]);
    expect(result.dataIssues).toEqual([
        'plantSortMetadataMissing',
        'operationDefinitionMissing',
    ]);
});

test('resolves a selected operation to its crop and all fields even when the anchor is shared', () => {
    const planting = buildSelectedPlanting({
        id: 301,
        memberships: [{ positionIndex: 5 }, { positionIndex: 2 }],
        plantSortId: 602,
        plantCount: 2,
        plantsPerAxis: 1,
        spanColumns: 1,
        spanRows: 2,
        selectedSeedingDistanceCm: 20,
    });
    const result = composeFarmTodayData(
        buildInput({
            operations: ready({
                ...emptyOperations(),
                raisedBeds: [
                    buildRaisedBed({
                        fields: [buildField({ positionIndex: 2 })],
                        plantings: [planting],
                    }),
                ],
                scheduledOperations: [
                    buildOperation({ raisedBedFieldId: 201, plantingId: 301 }),
                ],
            }),
            plantSorts: ready([
                { id: 601, information: { name: 'Salata' } },
                { id: 602, information: { name: 'Rajčica' } },
            ]),
            operationDefinitions: ready([buildDefinition({ id: 701 })]),
        }),
    );
    expect(result.status).toBe('ready');
    if ('focusQueue' in result)
        expect(result.focusQueue[0]).toMatchObject({
            plantingId: 301,
            plantSortId: 602,
            cropName: 'Rajčica',
            fieldNumbers: [3, 6],
        });
});
