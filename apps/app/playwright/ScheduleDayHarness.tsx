import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { type ReactNode, useEffect, useState } from 'react';
import { ScheduleActionsMenu } from '../app/admin/schedule/ScheduleActionsMenu';
import { getScheduleDayOperationsSection } from '../app/admin/schedule/ScheduleDayOperationsSection';
import { getScheduleDayPlantingsSection } from '../app/admin/schedule/ScheduleDayPlantingsSection';
import { OptimisticScheduleActionsProvider } from '../app/admin/schedule/useOptimisticScheduleActions';

const day = { date: new Date('2026-12-28T00:00:00Z'), isToday: false };

/** The sowings and tasks of a day, put together as `ScheduleDay` does it. */
export function ScheduleDayHarness() {
    const [content, setContent] = useState<ReactNode>(null);

    useEffect(() => {
        void Promise.all([
            getScheduleDayPlantingsSection(day),
            getScheduleDayOperationsSection(day),
        ]).then(([sowing, tasks]) =>
            setContent(
                <>
                    <ScheduleActionsMenu label="Cijeli dan" scope="28. 12.">
                        {sowing?.actions}
                        {tasks?.actions}
                    </ScheduleActionsMenu>
                    {sowing?.content}
                    {tasks?.content}
                </>,
            ),
        );
    }, []);

    return (
        <AppRouterContext.Provider
            value={{
                bfcacheId: 'schedule-day',
                back() {},
                forward() {},
                refresh() {},
                push() {},
                replace() {},
                prefetch() {},
            }}
        >
            <OptimisticScheduleActionsProvider>
                <div className="space-y-6 bg-background p-4 text-foreground">
                    {content}
                </div>
            </OptimisticScheduleActionsProvider>
        </AppRouterContext.Provider>
    );
}
