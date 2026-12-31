import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { FarmOperationsScheduleSection } from '../app/admin/schedule/FarmOperationsScheduleSection';
import { RaisedBedOperationsScheduleSection } from '../app/admin/schedule/RaisedBedOperationsScheduleSection';
import { OptimisticScheduleActionsProvider } from '../app/admin/schedule/useOptimisticScheduleActions';

const router = {
    bfcacheId: 'schedule-tasks',
    back() {},
    forward() {},
    refresh() {},
    push() {},
    replace() {},
    prefetch() {},
};
const day = new Date('2026-12-28T00:00:00Z');
const definitions = [
    { id: 5, information: { label: 'Zalijevanje' } },
    { id: 6, information: { label: 'Plijevljenje' } },
    { id: 7, information: { label: 'Okopavanje' } },
];

/** One task to schedule, one waiting to be verified and one to complete. */
function dayTasks(firstId: number, owner: object) {
    return [
        { entityId: 5, status: 'new', isAccepted: false },
        { entityId: 6, status: 'pendingVerification', isAccepted: true },
        { entityId: 7, status: 'planned', isAccepted: true },
    ].map((task, index) => ({
        ...task,
        id: firstId + index,
        entityTypeName: 'operation',
        taskVersionEventId: 100 + index,
        raisedBedId: null,
        timestamp: day,
        createdAt: day,
        isDeleted: false,
        physicalPositionIndex: '',
        plantName: null,
        ...owner,
    }));
}

export function ScheduleTasksHarness() {
    return (
        <AppRouterContext.Provider value={router}>
            <OptimisticScheduleActionsProvider>
                <div className="space-y-6 bg-background p-4 text-foreground">
                    <RaisedBedOperationsScheduleSection
                        dateKey="2026-12-28"
                        timeZone="Europe/Zagreb"
                        physicalId="B1"
                        firstBedId={50}
                        scheduledOperations={dayTasks(1, {
                            raisedBedId: 50,
                            accountId: 'account-test',
                        })}
                        operationsData={definitions}
                        assignableFarmUsersByOperationId={{}}
                    />
                    <FarmOperationsScheduleSection
                        dateKey="2026-12-28"
                        timeZone="Europe/Zagreb"
                        farm={{ id: 3, name: 'Test' }}
                        scheduledOperations={dayTasks(11, { farmId: 3 })}
                        operationsData={definitions}
                        assignableFarmUsersByOperationId={{}}
                    />
                </div>
            </OptimisticScheduleActionsProvider>
        </AppRouterContext.Provider>
    );
}
