import { ScheduleActionProgress } from '../app/admin/schedule/ScheduleActionProgress';
import { scheduleTaskVersionChange } from '../app/admin/schedule/scheduleActionQueue';
import { useBulkScheduleAction } from '../app/admin/schedule/useBulkScheduleAction';
import { useOptimisticScheduleActions } from '../app/admin/schedule/useOptimisticScheduleActions';

async function changeScheduleAction(
    id: number,
    status: string,
    getVersion: (key: string, expected: number) => number,
) {
    const expectedVersion = getVersion(`operation:${id}`, 10);
    const response = await fetch('/schedule-test-action', {
        method: 'POST',
        body: JSON.stringify({ id, status, expectedVersion }),
    });
    const result = await response.json();
    return result.success
        ? {
              ...result,
              ...scheduleTaskVersionChange(
                  `operation:${id}`,
                  expectedVersion,
                  result.taskVersionEventId ?? expectedVersion + 1,
              ),
          }
        : result;
}

export function ScheduleActionsHarness() {
    const { getOperationPatch, runOptimisticAction } =
        useOptimisticScheduleActions();
    const runBulkScheduleAction = useBulkScheduleAction(
        [],
        [1, 2].map((id) => ({ id, entityId: 55, taskVersionEventId: 10 })),
    );
    return (
        <div className="bg-background p-4 text-foreground">
            <ScheduleActionProgress />
            <button
                type="button"
                onClick={() =>
                    runBulkScheduleAction({
                        type: 'cancel',
                        reason: 'Zatvaranje',
                        shouldRefund: true,
                        shouldNotify: false,
                    })
                }
            >
                Cancel both
            </button>
            {[1, 2].map((id) => (
                <div key={id}>
                    <span data-testid={`value-${id}`}>
                        {getOperationPatch(id)?.status ?? 'planned'}
                    </span>
                    {['completed', 'canceled'].map((status) => (
                        <button
                            key={status}
                            type="button"
                            onClick={() =>
                                runOptimisticAction({
                                    operationPatches: [
                                        { id, patch: { status } },
                                    ],
                                    action: (getVersion) =>
                                        changeScheduleAction(
                                            id,
                                            status,
                                            getVersion,
                                        ),
                                    errorLogMessage: 'Schedule action failed',
                                    errorAlertMessage: 'Promjena nije uspjela.',
                                })
                            }
                        >
                            {id}: {status}
                        </button>
                    ))}
                </div>
            ))}
        </div>
    );
}
