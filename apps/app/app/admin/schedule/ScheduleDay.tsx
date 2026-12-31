import { Stack } from '@gredice/ui/Stack';
import { Suspense } from 'react';
import { ScheduleActionsMenu } from './ScheduleActionsMenu';
import { ScheduleDayDeliveriesSection } from './ScheduleDayDeliveriesSection';
import { ScheduleDayDeliveriesSkeleton } from './ScheduleDayDeliveriesSkeleton';
import { ScheduleDayEmptyState } from './ScheduleDayEmptyState';
import { ScheduleDayMarker } from './ScheduleDayMarker';
import { getScheduleDayOperationsSection } from './ScheduleDayOperationsSection';
import { ScheduleDayOperationsSkeleton } from './ScheduleDayOperationsSkeleton';
import { getScheduleDayPlantingsSection } from './ScheduleDayPlantingsSection';
import { ScheduleDayPlantingsSkeleton } from './ScheduleDayPlantingsSkeleton';

interface ScheduleDayProps {
    isToday: boolean;
    date: Date;
}

export function ScheduleDay({ isToday, date }: ScheduleDayProps) {
    const operations = getScheduleDayOperationsSection({ date, isToday });
    const plantings = getScheduleDayPlantingsSection({ date, isToday });
    const actions = Promise.all([plantings, operations]).then(
        ([sowing, tasks]) =>
            !sowing && !tasks ? null : (
                <ScheduleActionsMenu
                    label="Cijeli dan"
                    scope={date.toLocaleDateString('hr-HR', {
                        timeZone: 'Europe/Zagreb',
                    })}
                >
                    {sowing?.actions}
                    {tasks?.actions}
                </ScheduleActionsMenu>
            ),
    );
    return (
        <Stack className="grow" spacing={4}>
            <div className="flex flex-wrap items-center justify-between gap-2">
                <ScheduleDayMarker isToday={isToday} date={date} />
                <Suspense fallback={null}>{actions}</Suspense>
            </div>
            <Suspense fallback={null}>
                <ScheduleDayEmptyState isToday={isToday} date={date} />
            </Suspense>
            <Suspense fallback={<ScheduleDayPlantingsSkeleton />}>
                {plantings.then((section) => section?.content)}
            </Suspense>
            <Suspense fallback={<ScheduleDayOperationsSkeleton />}>
                {operations.then((section) => section?.content)}
            </Suspense>
            <Suspense fallback={<ScheduleDayDeliveriesSkeleton />}>
                <ScheduleDayDeliveriesSection isToday={isToday} date={date} />
            </Suspense>
        </Stack>
    );
}
