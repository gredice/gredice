import type { ScheduleTaskVersionChange } from './scheduleActionQueue';

export const OPERATION_SCHEDULE_CONFLICT_MESSAGE =
    'Radnja se u međuvremenu promijenila. Osvježi stranicu i pokušaj ponovno.';

export type OperationScheduleActionResult =
    | { success: true; scheduleTaskVersions?: ScheduleTaskVersionChange[] }
    | { success: false; message: string };

export class OperationScheduleConflictError extends Error {
    constructor() {
        super(OPERATION_SCHEDULE_CONFLICT_MESSAGE);
        this.name = 'OperationScheduleConflictError';
    }
}

function isScheduleTaskConflictError(error: unknown): boolean {
    return (
        error instanceof Error &&
        error.name === 'ScheduleTaskSubmissionError' &&
        'code' in error &&
        error.code === 'task_changed'
    );
}

export async function runOperationScheduleAction(
    action: () =>
        | Promise<void>
        | Promise<
              { scheduleTaskVersions: ScheduleTaskVersionChange[] } | undefined
          >,
): Promise<OperationScheduleActionResult> {
    try {
        const result = await action();
        return { success: true, ...result };
    } catch (error) {
        if (
            error instanceof OperationScheduleConflictError ||
            isScheduleTaskConflictError(error)
        ) {
            return {
                success: false,
                message: OPERATION_SCHEDULE_CONFLICT_MESSAGE,
            };
        }

        throw error;
    }
}

export function getOperationScheduleActionFailureMessage(
    result: unknown,
): string | undefined {
    if (Array.isArray(result)) {
        const failures = result.filter(isKeyedScheduleFailure);
        if (failures.length > 0) {
            const reasons = Array.from(
                new Set(failures.map(({ message }) => message)),
            );
            return `Skupna promjena nije uspjela za ${failures.length} od ${result.length} zadataka. ${reasons.join(' ')}`;
        }

        for (const item of result) {
            const message = getOperationScheduleActionFailureMessage(item);
            if (message) {
                return message;
            }
        }
        return undefined;
    }

    if (
        typeof result !== 'object' ||
        result === null ||
        !('success' in result) ||
        result.success !== false ||
        !('message' in result) ||
        typeof result.message !== 'string'
    ) {
        return undefined;
    }

    return result.message;
}

export function isKeyedScheduleFailure(
    result: unknown,
): result is { success: false; key: string; message: string } {
    return (
        typeof result === 'object' &&
        result !== null &&
        'key' in result &&
        typeof result.key === 'string' &&
        'success' in result &&
        result.success === false &&
        'message' in result &&
        typeof result.message === 'string'
    );
}
