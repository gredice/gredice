import type { ComponentProps } from 'react';
import { ScheduleActionProgress } from '../app/admin/schedule/ScheduleActionProgress';
import { SelectedPlantingScheduleTaskRow } from '../app/admin/schedule/SelectedPlantingScheduleTaskRow';
import { OptimisticScheduleActionsProvider } from '../app/admin/schedule/useOptimisticScheduleActions';

export function SelectedPlantingScheduleRowHarness({
    item,
}: {
    item?: Partial<
        ComponentProps<typeof SelectedPlantingScheduleTaskRow>['item']
    >;
}) {
    return (
        <OptimisticScheduleActionsProvider>
            <ScheduleActionProgress />
            <SelectedPlantingScheduleTaskRow
                farmUsers={[]}
                item={{
                    anchorRaisedBedFieldId: 1,
                    assignedUserIds: [],
                    block: null,
                    completion: {
                        completedAt: '2026-09-01T10:00:00.000Z',
                        images: [],
                        notes: null,
                    },
                    identity: {
                        kind: 'selected',
                        plantingId: 20,
                        expectedPlantSortId: 50,
                        expectedLifecycleVersionEventId: 3,
                    },
                    label: 'Sijanje: Rajčica · 1 × 2 polja',
                    lifecycleStatus: 'sowed',
                    physicalPositionNumbers: [1, 2],
                    plantCount: 2,
                    plantingId: 20,
                    plantName: 'Rajčica',
                    plantsPerAxis: 1,
                    raisedBedId: 8,
                    scheduledDate: null,
                    selectedSeedingDistanceCm: 30,
                    sowingLocation: 'direct',
                    spanColumns: 2,
                    spanRows: 1,
                    status: 'completed',
                    ...item,
                }}
                physicalId="12"
                timeZone="Europe/Zagreb"
            />
        </OptimisticScheduleActionsProvider>
    );
}
