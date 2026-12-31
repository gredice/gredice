import 'server-only';
import { and, eq, like, or, type SQL, sql } from 'drizzle-orm';
import { events } from '../schema';
import { knownEventTypes } from './events';
import type { ScheduleTaskTransaction } from './scheduleTaskTransactionsRepo';

const creditReason = sql<string>`${events.data}->>'reason'`;

async function hasCredit(
    transaction: ScheduleTaskTransaction,
    accountId: string,
    withReason: SQL | undefined,
) {
    const credit = await transaction.query.events.findFirst({
        columns: { id: true },
        where: and(
            eq(events.aggregateId, accountId),
            eq(events.type, knownEventTypes.accounts.earnSunflowers),
            withReason,
        ),
    });
    return credit !== undefined;
}

/**
 * A canceled task can be reopened and canceled again. The customer keeps the
 * first refund, so the task must not be refunded a second time.
 */
export function wasOperationRefunded(
    transaction: ScheduleTaskTransaction,
    accountId: string,
    operationId: number,
) {
    return hasCredit(
        transaction,
        accountId,
        eq(creditReason, `refund:operation:${operationId.toString()}`),
    );
}

/**
 * A sowing can come back after its refund: an admin can delete its cancellation
 * or its "not sprouted" status from the history of the bed. It keeps the id of
 * its cycle when it is moved to another field or its bed is merged into another
 * one, so only that id counts and not the bed and position in the reason.
 */
export function wasPlantCycleRefunded(
    transaction: ScheduleTaskTransaction,
    accountId: string,
    plantPlaceEventId: number,
) {
    const cycle = plantPlaceEventId.toString();
    return hasCredit(
        transaction,
        accountId,
        or(
            like(creditReason, `refund:raisedBedField:%:${cycle}`),
            eq(creditReason, `refund:not-sprouted:legacy:${cycle}`),
        ),
    );
}
