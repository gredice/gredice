import 'server-only';
import { and, asc, eq, getTableColumns, inArray, sql } from 'drizzle-orm';
import { v4 as uuidV4 } from 'uuid';
import { isSelectedRaisedBedPlantingStatusTransitionAllowed } from '../helpers/selectedRaisedBedPlantingLifecycle';
import { events, gardens, raisedBeds } from '../schema';
import { storage } from '../storage';
import type {
    ApprovalRequestCreatePayload,
    ApprovalRequestReviewPayload,
    ApprovalRequestTarget,
    PlantStatusApprovalTarget,
    SelectedPlantStatusApprovalTarget,
} from './events/types';
import {
    createEvent,
    knownEvents,
    knownEventTypes,
    raisedBedPlantingLifecycleStatuses,
} from './eventsRepo';
import { getRaisedBedFieldsWithEvents } from './raisedBedFieldsRepo';
import { getRaisedBedPlanting } from './raisedBedPlantingsRepo';
import {
    getSelectedRaisedBedPlantingTaskForActor,
    type SelectedRaisedBedPlantingTaskCommandIdentity,
    updateSelectedRaisedBedPlantingLifecycleStatus,
} from './raisedBedPlantingTasksRepo';
import type { ScheduleTaskActor } from './scheduleTaskSubmissionsRepo';
import {
    acquireScheduleTaskAdvisoryLock,
    type ScheduleTaskTransaction,
    withPlantingScheduleTaskTransaction,
    withSelectedRaisedBedPlantingScheduleTaskTransaction,
} from './scheduleTaskTransactionsRepo';

export type ApprovalRequestStatus = 'pending' | 'approved' | 'rejected';

export type ApprovalRequest = {
    id: string;
    status: ApprovalRequestStatus;
    target: ApprovalRequestTarget;
    requestedBy: string;
    requestedAt: Date;
    createdAt: Date;
    note?: string | null;
    reviewedBy?: string;
    reviewedAt?: Date;
    reviewNote?: string | null;
};

type ApprovalRequestsFilter = {
    status?: ApprovalRequestStatus;
    kind?: ApprovalRequestTarget['kind'];
};

type CreatePlantStatusApprovalRequestInput = {
    raisedBedId: number;
    positionIndex: number;
    plantCycleEventId: number;
    plantCycleVersionEventId: number;
    requestedStatus: string;
    requestedBy: string;
    raisedBedFieldId?: number | null;
    accountId?: string | null;
    gardenId?: number | null;
    plantSortId?: number | null;
    currentStatus?: string | null;
    effectiveAt?: Date;
    note?: string | null;
};

export class PendingPlantStatusApprovalRequestConflictError extends Error {
    readonly code = 'different_pending_request';

    constructor() {
        super('Već postoji zahtjev za promjenu stanja ove biljke.');
        this.name = 'PendingPlantStatusApprovalRequestConflictError';
    }
}

export class StalePlantStatusApprovalRequestError extends Error {
    readonly code = 'plant_changed';

    constructor() {
        super(
            'Biljka se promijenila nakon slanja zahtjeva. Pregledaj trenutačno stanje i odbij zastarjeli zahtjev. Za novu promjenu potreban je novi zahtjev.',
        );
        this.name = 'StalePlantStatusApprovalRequestError';
    }
}

type StorageClient = ReturnType<typeof storage>;
type DatabaseClient = StorageClient | ScheduleTaskTransaction;

type ApprovePlantStatusApprovalRequestDependencies = {
    appendApprovalEvent: typeof createEvent;
};

const defaultApprovePlantStatusApprovalRequestDependencies: ApprovePlantStatusApprovalRequestDependencies =
    {
        appendApprovalEvent: createEvent,
    };

const approvalRequestEventTypes = [
    knownEventTypes.approvalRequests.create,
    knownEventTypes.approvalRequests.approve,
    knownEventTypes.approvalRequests.reject,
];

const plantingTaskEvidenceStatuses = new Set([
    'blocked',
    'pendingVerification',
    'sowed',
    'sprouted',
    'firstFlowers',
    'firstFruitSet',
    'notSprouted',
    'died',
    'ready',
    'harvested',
    'removed',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function optionalString(value: unknown) {
    return typeof value === 'string' ? value : null;
}

function optionalNumber(value: unknown) {
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function parseDate(value: unknown) {
    if (typeof value !== 'string') {
        return null;
    }

    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function parsePlantStatusTarget(
    value: unknown,
): PlantStatusApprovalTarget | null {
    if (!isRecord(value) || value.kind !== 'raisedBedField.plantStatus') {
        return null;
    }

    const raisedBedId = optionalNumber(value.raisedBedId);
    const positionIndex = optionalNumber(value.positionIndex);
    const requestedStatus = optionalString(value.requestedStatus);
    if (
        raisedBedId === null ||
        positionIndex === null ||
        requestedStatus === null
    ) {
        return null;
    }

    return {
        kind: 'raisedBedField.plantStatus',
        raisedBedId,
        positionIndex,
        plantCycleEventId: optionalNumber(value.plantCycleEventId),
        plantCycleVersionEventId: optionalNumber(
            value.plantCycleVersionEventId,
        ),
        raisedBedFieldId: optionalNumber(value.raisedBedFieldId),
        accountId: optionalString(value.accountId),
        gardenId: optionalNumber(value.gardenId),
        plantSortId: optionalNumber(value.plantSortId),
        currentStatus: optionalString(value.currentStatus),
        requestedStatus,
        effectiveAt: optionalString(value.effectiveAt),
    };
}

function parseSelectedPlantStatusTarget(
    value: unknown,
): SelectedPlantStatusApprovalTarget | null {
    if (!isRecord(value) || value.kind !== 'raisedBedPlanting.plantStatus')
        return null;
    const legacyFields = parsePlantStatusTarget({
        ...value,
        kind: 'raisedBedField.plantStatus',
    });
    const plantingId = optionalNumber(value.plantingId);
    const lifecycleVersionEventId = optionalNumber(
        value.lifecycleVersionEventId,
    );
    const plantSortId = optionalNumber(value.plantSortId);
    const currentStatus = optionalString(value.currentStatus);
    if (
        !legacyFields ||
        plantingId === null ||
        lifecycleVersionEventId === null ||
        plantSortId === null ||
        !currentStatus ||
        !isPositiveSafeInteger(plantingId) ||
        !isPositiveSafeInteger(lifecycleVersionEventId) ||
        !isPositiveSafeInteger(plantSortId)
    )
        return null;
    return {
        kind: 'raisedBedPlanting.plantStatus',
        plantingId,
        lifecycleVersionEventId,
        plantSortId,
        currentStatus,
        raisedBedId: legacyFields.raisedBedId,
        positionIndex: legacyFields.positionIndex,
        accountId: legacyFields.accountId,
        gardenId: legacyFields.gardenId,
        requestedStatus: legacyFields.requestedStatus,
        effectiveAt: legacyFields.effectiveAt,
    };
}

function selectedPlantStatusRequestTarget(
    planting: Awaited<ReturnType<typeof getRaisedBedPlanting>>,
    requestedStatus: string,
) {
    const currentStatus = planting?.lifecycleStatus;
    if (
        !planting?.isActive ||
        planting.isDeleted ||
        planting.configurationSource !== 'selected' ||
        planting.selectedTask?.status !== 'completed' ||
        !currentStatus ||
        currentStatus === 'removed' ||
        currentStatus === 'cancelled'
    )
        return undefined;
    return raisedBedPlantingLifecycleStatuses
        .filter(
            (status) =>
                status !== 'planned' &&
                status !== 'pendingVerification' &&
                status !== 'cancelled',
        )
        .find(
            (status) =>
                status !== currentStatus &&
                status === requestedStatus &&
                isSelectedRaisedBedPlantingStatusTransitionAllowed(
                    currentStatus,
                    status,
                ),
        );
}

type SelectedPlantStatusRequestInput =
    SelectedRaisedBedPlantingTaskCommandIdentity & {
        raisedBedId: number;
        requestedStatus: string;
        effectiveAt?: Date;
        note?: string;
    };

type PlantStatusAutomationRequester =
    | 'automation:raised-bed-image-status-review'
    | 'automation:harvest-operation-status-review';

export async function createSelectedPlantStatusApprovalRequest(
    input: SelectedPlantStatusRequestInput & { actor: ScheduleTaskActor },
) {
    return createSelectedPlantStatusRequest(input);
}

/** Internal automation proposals still require an administrator to apply the change. */
export async function createSelectedPlantStatusAutomationApprovalRequest(
    input: SelectedPlantStatusRequestInput & {
        requestedBy: PlantStatusAutomationRequester;
    },
) {
    if (
        ![
            'automation:raised-bed-image-status-review',
            'automation:harvest-operation-status-review',
        ].includes(input.requestedBy)
    )
        throw new Error('Unsupported automation requester.');
    return createSelectedPlantStatusRequest(input);
}

async function createSelectedPlantStatusRequest(
    input: SelectedPlantStatusRequestInput &
        (
            | { actor: ScheduleTaskActor }
            | { requestedBy: PlantStatusAutomationRequester }
        ),
) {
    return withSelectedRaisedBedPlantingScheduleTaskTransaction(
        input.plantingId,
        async (transaction) => {
            const task =
                'actor' in input
                    ? await getSelectedRaisedBedPlantingTaskForActor(
                          input,
                          transaction,
                      )
                    : (
                          await getRaisedBedPlanting(
                              input.plantingId,
                              transaction,
                          )
                      )?.selectedTask;
            const planting = await getRaisedBedPlanting(
                input.plantingId,
                transaction,
            );
            if (
                !planting ||
                !task ||
                planting.raisedBedId !== input.raisedBedId ||
                task.identity.expectedLifecycleVersionEventId !==
                    input.expectedLifecycleVersionEventId ||
                task.identity.expectedPlantSortId !== input.expectedPlantSortId
            ) {
                throw new Error(
                    'Biljka se promijenila. Osvježi podatke i pokušaj ponovno.',
                );
            }
            if (
                !selectedPlantStatusRequestTarget(
                    planting,
                    input.requestedStatus,
                ) ||
                !planting.lifecycleStatus
            ) {
                throw new Error(
                    'Tražena promjena stanja biljke nije dopuštena.',
                );
            }
            const requests = await getApprovalRequests(
                { status: 'pending', kind: 'raisedBedPlanting.plantStatus' },
                transaction,
            );
            const existing = requests.find(
                (request) =>
                    request.target.kind === 'raisedBedPlanting.plantStatus' &&
                    request.target.plantingId === input.plantingId &&
                    request.target.lifecycleVersionEventId ===
                        input.expectedLifecycleVersionEventId &&
                    request.target.plantSortId === input.expectedPlantSortId &&
                    request.target.currentStatus === planting.lifecycleStatus,
            );
            if (existing) {
                if (existing.target.requestedStatus === input.requestedStatus)
                    return existing;
                throw new PendingPlantStatusApprovalRequestConflictError();
            }
            const [bed] = await transaction
                .select({
                    accountId: raisedBeds.accountId,
                    gardenId: raisedBeds.gardenId,
                })
                .from(raisedBeds)
                .where(eq(raisedBeds.id, planting.raisedBedId));
            const garden = bed?.gardenId
                ? await transaction.query.gardens.findFirst({
                      where: eq(gardens.id, bed.gardenId),
                  })
                : null;
            const fullBed = await transaction.query.raisedBeds.findFirst({
                where: eq(raisedBeds.id, planting.raisedBedId),
            });
            if (
                !bed?.accountId ||
                !garden ||
                garden.isDeleted ||
                garden.isSandbox ||
                !fullBed ||
                fullBed.isDeleted ||
                fullBed.status === 'abandoned'
            )
                throw new Error('Raised bed is unavailable.');
            const requestId = uuidV4();
            const requestedAt = new Date().toISOString();
            const effectiveAt = input.effectiveAt ?? new Date(requestedAt);
            if (
                !Number.isFinite(effectiveAt.getTime()) ||
                effectiveAt.getTime() > Date.now()
            )
                throw new Error('Invalid observation date.');
            await createEvent(
                knownEvents.approvalRequests.createdV1(requestId, {
                    requestedBy:
                        'actor' in input
                            ? input.actor.userId
                            : input.requestedBy,
                    requestedAt,
                    note: input.note,
                    target: {
                        kind: 'raisedBedPlanting.plantStatus',
                        raisedBedId: planting.raisedBedId,
                        positionIndex: planting.anchorPositionIndex,
                        plantingId: planting.id,
                        lifecycleVersionEventId:
                            input.expectedLifecycleVersionEventId,
                        plantSortId: planting.plantSortId,
                        currentStatus: planting.lifecycleStatus,
                        requestedStatus: input.requestedStatus,
                        effectiveAt: effectiveAt.toISOString(),
                        accountId: bed?.accountId,
                        gardenId: bed?.gardenId,
                    },
                }),
                transaction,
            );
            const request = await getApprovalRequest(requestId, transaction);
            if (!request)
                throw new Error(
                    'Zahtjev za odobrenje nije pronađen nakon spremanja.',
                );
            return request;
        },
    );
}

function parseCreatePayload(
    data: unknown,
): ApprovalRequestCreatePayload | null {
    if (!isRecord(data)) {
        return null;
    }

    const target =
        parsePlantStatusTarget(data.target) ??
        parseSelectedPlantStatusTarget(data.target);
    const requestedBy = optionalString(data.requestedBy);
    const requestedAt = optionalString(data.requestedAt);
    if (!target || !requestedBy || !requestedAt) {
        return null;
    }

    return {
        target,
        requestedBy,
        requestedAt,
        note: optionalString(data.note),
    };
}

function parseReviewPayload(
    data: unknown,
): ApprovalRequestReviewPayload | null {
    if (!isRecord(data)) {
        return null;
    }

    const reviewedBy = optionalString(data.reviewedBy);
    const reviewedAt = optionalString(data.reviewedAt);
    if (!reviewedBy || !reviewedAt) {
        return null;
    }

    return {
        reviewedBy,
        reviewedAt,
        note: optionalString(data.note),
    };
}

function isSamePlantStatusTarget(
    left: PlantStatusApprovalTarget,
    right: Pick<PlantStatusApprovalTarget, 'raisedBedId' | 'positionIndex'>,
) {
    return (
        left.raisedBedId === right.raisedBedId &&
        left.positionIndex === right.positionIndex
    );
}

function isSamePlantStatusSnapshot(
    target: PlantStatusApprovalTarget,
    input: CreatePlantStatusApprovalRequestInput,
) {
    return (
        isSamePlantStatusTarget(target, input) &&
        target.plantCycleEventId === input.plantCycleEventId &&
        target.plantCycleVersionEventId === input.plantCycleVersionEventId &&
        (input.raisedBedFieldId == null ||
            target.raisedBedFieldId === input.raisedBedFieldId) &&
        (input.plantSortId == null ||
            target.plantSortId === input.plantSortId) &&
        (input.currentStatus == null ||
            target.currentStatus === input.currentStatus)
    );
}

function canApplyPlantStatusApproval(
    currentStatus: string,
    requestedStatus: string,
) {
    if (currentStatus === requestedStatus) {
        return true;
    }
    if (
        requestedStatus === 'blocked' ||
        requestedStatus === 'pendingVerification'
    ) {
        return false;
    }
    if (
        plantingTaskEvidenceStatuses.has(currentStatus) &&
        (requestedStatus === 'new' || requestedStatus === 'planned')
    ) {
        return false;
    }
    return currentStatus !== 'blocked';
}

function isPositiveSafeInteger(value: number | null | undefined) {
    return (
        typeof value === 'number' && Number.isSafeInteger(value) && value > 0
    );
}

async function acquireApprovalRequestReviewLock(
    transaction: ScheduleTaskTransaction,
    requestId: string,
) {
    await acquireScheduleTaskAdvisoryLock(
        transaction,
        `approval-request:${requestId}`,
    );
}

type ReviewApprovalRequestInput = {
    requestId: string;
    reviewedBy: string;
    status: Exclude<ApprovalRequestStatus, 'pending'>;
    note?: string | null;
};

async function appendApprovalReview(
    input: ReviewApprovalRequestInput,
    transaction: ScheduleTaskTransaction,
    dependencies: ApprovePlantStatusApprovalRequestDependencies = defaultApprovePlantStatusApprovalRequestDependencies,
) {
    const request = await getApprovalRequest(input.requestId, transaction);
    if (!request) {
        throw new Error('Zahtjev za odobrenje nije pronađen.');
    }
    if (request.status !== 'pending') {
        return request;
    }

    const reviewPayload = {
        reviewedBy: input.reviewedBy,
        reviewedAt: new Date().toISOString(),
        note: input.note,
    };
    await dependencies.appendApprovalEvent(
        input.status === 'approved'
            ? knownEvents.approvalRequests.approvedV1(
                  input.requestId,
                  reviewPayload,
              )
            : knownEvents.approvalRequests.rejectedV1(
                  input.requestId,
                  reviewPayload,
              ),
        transaction,
    );

    const reviewedRequest = await getApprovalRequest(
        input.requestId,
        transaction,
    );
    if (!reviewedRequest) {
        throw new Error('Pregledani zahtjev nije pronađen.');
    }
    return reviewedRequest;
}

async function reviewApprovalRequest(
    input: ReviewApprovalRequestInput,
    transaction?: ScheduleTaskTransaction,
) {
    const run = async (tx: ScheduleTaskTransaction) => {
        await acquireApprovalRequestReviewLock(tx, input.requestId);
        return appendApprovalReview(input, tx);
    };

    return transaction
        ? run(transaction)
        : storage().transaction(async (tx) => run(tx));
}

/**
 * The events that pending requests are built from. Leaves out everything up to a
 * request's review, so that reading the pending requests does not load every
 * request ever made. Only a review in the form `appendApprovalReview` writes is
 * trusted here. The replay in `getApprovalRequests` decides about any other.
 *
 * Reads the approval events once. Looking up the review of each event instead
 * can take seconds with 10,000 requests, depending on the plan Postgres picks.
 */
function getUnreviewedApprovalEvents(db: DatabaseClient) {
    const isReview = and(
        inArray(events.type, [
            knownEventTypes.approvalRequests.approve,
            knownEventTypes.approvalRequests.reject,
        ]),
        sql`jsonb_typeof(${events.data} -> 'reviewedBy') = 'string'`,
        sql`(${events.data} ->> 'reviewedBy') <> ''`,
        sql`(${events.data} ->> 'reviewedAt') ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])T([01][0-9]|2[0-3])(:[0-5][0-9]){2}[.][0-9]{3}Z$'`,
    );
    const approvalEvents = db
        .select({
            ...getTableColumns(events),
            isReviewed: sql<boolean | null>`bool_or(${isReview}) over (
                partition by ${events.aggregateId}
                order by ${events.createdAt} desc, ${events.id} desc
            )`.as('is_reviewed'),
        })
        .from(events)
        .where(inArray(events.type, approvalRequestEventTypes))
        .as('approval_events');

    return db
        .select()
        .from(approvalEvents)
        .where(sql`${approvalEvents.isReviewed} is not true`)
        .orderBy(asc(approvalEvents.createdAt), asc(approvalEvents.id));
}

export async function getApprovalRequests(
    filter?: ApprovalRequestsFilter,
    db: DatabaseClient = storage(),
) {
    const approvalEvents =
        filter?.status === 'pending'
            ? await getUnreviewedApprovalEvents(db)
            : await db.query.events.findMany({
                  where: inArray(events.type, approvalRequestEventTypes),
                  orderBy: [asc(events.createdAt), asc(events.id)],
              });

    const requestsById = new Map<string, ApprovalRequest>();

    for (const event of approvalEvents) {
        if (event.type === knownEventTypes.approvalRequests.create) {
            const payload = parseCreatePayload(event.data);
            const requestedAt = parseDate(payload?.requestedAt);
            if (!payload || !requestedAt) {
                continue;
            }

            requestsById.set(event.aggregateId, {
                id: event.aggregateId,
                status: 'pending',
                target: payload.target,
                requestedBy: payload.requestedBy,
                requestedAt,
                createdAt: event.createdAt,
                note: payload.note,
            });
            continue;
        }

        const request = requestsById.get(event.aggregateId);
        if (request?.status !== 'pending') {
            continue;
        }

        const payload = parseReviewPayload(event.data);
        const reviewedAt = parseDate(payload?.reviewedAt);
        if (!payload || !reviewedAt) {
            continue;
        }

        requestsById.set(event.aggregateId, {
            ...request,
            status:
                event.type === knownEventTypes.approvalRequests.approve
                    ? 'approved'
                    : 'rejected',
            reviewedBy: payload.reviewedBy,
            reviewedAt,
            reviewNote: payload.note,
        });
    }

    return [...requestsById.values()]
        .filter((request) =>
            filter?.status ? request.status === filter.status : true,
        )
        .filter((request) =>
            filter?.kind ? request.target.kind === filter.kind : true,
        )
        .sort(
            (left, right) =>
                right.requestedAt.getTime() - left.requestedAt.getTime(),
        );
}

export async function approvePlantStatusApprovalRequest(
    input: {
        requestId: string;
        reviewedBy: string;
        note?: string | null;
    },
    dependencies: ApprovePlantStatusApprovalRequestDependencies = defaultApprovePlantStatusApprovalRequestDependencies,
) {
    const initialRequest = await getApprovalRequest(input.requestId);
    if (!initialRequest) {
        throw new Error('Zahtjev za odobrenje nije pronađen.');
    }
    if (initialRequest.status === 'approved') {
        return initialRequest;
    }
    if (initialRequest.status === 'rejected') {
        throw new Error('Zahtjev za odobrenje već je odbijen.');
    }

    const initialTarget = initialRequest.target;
    const run = async (transaction: ScheduleTaskTransaction) => {
        await acquireApprovalRequestReviewLock(transaction, input.requestId);
        const request = await getApprovalRequest(input.requestId, transaction);
        if (!request) {
            throw new Error('Zahtjev za odobrenje nije pronađen.');
        }
        if (request.status === 'approved') {
            return request;
        }
        if (request.status === 'rejected') {
            throw new Error('Zahtjev za odobrenje već je odbijen.');
        }

        const target = request.target;
        if (target.kind === 'raisedBedPlanting.plantStatus') {
            const planting = await getRaisedBedPlanting(
                target.plantingId,
                transaction,
            );
            const status = selectedPlantStatusRequestTarget(
                planting,
                target.requestedStatus,
            );
            if (
                !planting ||
                planting.raisedBedId !== target.raisedBedId ||
                planting.lifecycleVersionEventId !==
                    target.lifecycleVersionEventId ||
                planting.plantSortId !== target.plantSortId ||
                planting.lifecycleStatus !== target.currentStatus ||
                !status
            ) {
                throw new StalePlantStatusApprovalRequestError();
            }
            await updateSelectedRaisedBedPlantingLifecycleStatus(
                {
                    kind: 'selected',
                    plantingId: target.plantingId,
                    expectedLifecycleVersionEventId:
                        target.lifecycleVersionEventId,
                    expectedPlantSortId: target.plantSortId,
                    actor: { role: 'admin', userId: input.reviewedBy },
                    commandId: request.id,
                    status,
                    effectiveAt: target.effectiveAt ?? undefined,
                },
                transaction,
            );
            return appendApprovalReview(
                { ...input, status: 'approved' },
                transaction,
                dependencies,
            );
        }
        const field = (
            await getRaisedBedFieldsWithEvents(target.raisedBedId, transaction)
        ).find(
            (candidate) =>
                candidate.positionIndex === target.positionIndex &&
                candidate.active,
        );
        const activePlantCycle = field?.plantCycles.find(
            (plantCycle) => plantCycle.active,
        );
        if (
            !field ||
            !activePlantCycle ||
            !isPositiveSafeInteger(target.raisedBedFieldId) ||
            !isPositiveSafeInteger(target.plantSortId) ||
            !isPositiveSafeInteger(target.plantCycleEventId) ||
            !isPositiveSafeInteger(target.plantCycleVersionEventId) ||
            field.id !== target.raisedBedFieldId ||
            field.plantSortId !== target.plantSortId ||
            activePlantCycle.plantPlaceEventId !== target.plantCycleEventId ||
            activePlantCycle.endedEventId !== target.plantCycleVersionEventId ||
            field.plantStatus !== target.currentStatus
        ) {
            throw new StalePlantStatusApprovalRequestError();
        }
        if (
            !target.currentStatus ||
            !canApplyPlantStatusApproval(
                target.currentStatus,
                target.requestedStatus,
            )
        ) {
            throw new Error(
                'Tražena promjena stanja biljke više nije dopuštena.',
            );
        }

        await createEvent(
            knownEvents.raisedBedFields.plantUpdateV1(
                `${target.raisedBedId.toString()}|${target.positionIndex.toString()}`,
                {
                    status: target.requestedStatus,
                    ...(target.effectiveAt
                        ? { effectiveDate: target.effectiveAt }
                        : {}),
                },
            ),
            transaction,
        );

        return appendApprovalReview(
            {
                note: input.note,
                requestId: input.requestId,
                reviewedBy: input.reviewedBy,
                status: 'approved',
            },
            transaction,
            dependencies,
        );
    };
    return initialTarget.kind === 'raisedBedPlanting.plantStatus'
        ? withSelectedRaisedBedPlantingScheduleTaskTransaction(
              initialTarget.plantingId,
              run,
          )
        : withPlantingScheduleTaskTransaction(
              initialTarget.raisedBedId,
              initialTarget.positionIndex,
              run,
          );
}

export async function getApprovalRequest(
    requestId: string,
    db: DatabaseClient = storage(),
) {
    const requests = await getApprovalRequests(undefined, db);
    return requests.find((request) => request.id === requestId) ?? null;
}

export async function getPendingApprovalRequestsCount() {
    const pendingRequests = await getApprovalRequests({ status: 'pending' });
    return pendingRequests.length;
}

export async function createPlantStatusApprovalRequest(
    input: CreatePlantStatusApprovalRequestInput,
) {
    return withPlantingScheduleTaskTransaction(
        input.raisedBedId,
        input.positionIndex,
        async (transaction) => {
            const pendingPlantStatusRequests = await getApprovalRequests(
                {
                    status: 'pending',
                    kind: 'raisedBedField.plantStatus',
                },
                transaction,
            );
            const existingPendingRequest = pendingPlantStatusRequests.find(
                (request) =>
                    request.target.kind === 'raisedBedField.plantStatus' &&
                    isSamePlantStatusSnapshot(request.target, input),
            );

            if (existingPendingRequest) {
                if (
                    existingPendingRequest.target.kind ===
                        'raisedBedField.plantStatus' &&
                    existingPendingRequest.target.requestedStatus ===
                        input.requestedStatus
                ) {
                    return existingPendingRequest;
                }

                throw new PendingPlantStatusApprovalRequestConflictError();
            }

            const requestId = uuidV4();
            const requestedAt = new Date();
            await createEvent(
                knownEvents.approvalRequests.createdV1(requestId, {
                    requestedBy: input.requestedBy,
                    requestedAt: requestedAt.toISOString(),
                    note: input.note,
                    target: {
                        kind: 'raisedBedField.plantStatus',
                        raisedBedId: input.raisedBedId,
                        positionIndex: input.positionIndex,
                        plantCycleEventId: input.plantCycleEventId,
                        plantCycleVersionEventId:
                            input.plantCycleVersionEventId,
                        raisedBedFieldId: input.raisedBedFieldId,
                        accountId: input.accountId,
                        gardenId: input.gardenId,
                        plantSortId: input.plantSortId,
                        currentStatus: input.currentStatus,
                        requestedStatus: input.requestedStatus,
                        effectiveAt: input.effectiveAt?.toISOString() ?? null,
                    },
                }),
                transaction,
            );

            const createdRequest = await getApprovalRequest(
                requestId,
                transaction,
            );
            if (!createdRequest) {
                throw new Error(
                    'Zahtjev za odobrenje nije pronađen nakon spremanja.',
                );
            }

            return createdRequest;
        },
    );
}

export async function approveApprovalRequest(
    requestId: string,
    reviewedBy: string,
    note?: string | null,
    transaction?: ScheduleTaskTransaction,
) {
    return reviewApprovalRequest(
        { note, requestId, reviewedBy, status: 'approved' },
        transaction,
    );
}

export async function rejectApprovalRequest(
    requestId: string,
    reviewedBy: string,
    note?: string | null,
    transaction?: ScheduleTaskTransaction,
) {
    return reviewApprovalRequest(
        { note, requestId, reviewedBy, status: 'rejected' },
        transaction,
    );
}
