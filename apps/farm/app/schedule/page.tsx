import {
    getTimeZoneDateKey,
    getUser,
    isCalendarDateKey,
} from '@gredice/storage';
import { Suspense } from 'react';
import LoginDialog from '../../components/auth/LoginDialog';
import { auth } from '../../lib/auth/auth';
import { FarmScheduleDay } from './FarmScheduleDay';
import { FarmScheduleNavigationFrame } from './FarmScheduleNavigationFrame';
import { FarmScheduleSectionSkeleton } from './FarmScheduleSectionSkeleton';

import { ScheduleLabelPrintSection } from './ScheduleLabelPrintSection';
import {
    getFarmScheduleDayData,
    getFarmScheduleOperationsData,
    getFarmSchedulePlantSorts,
} from './scheduleData';
import { FARM_SCHEDULE_TIME_ZONE } from './scheduleShared';

export const dynamic = 'force-dynamic';

function parseDateParam(dateParam?: string) {
    return dateParam && isCalendarDateKey(dateParam)
        ? dateParam
        : getTimeZoneDateKey(new Date(), FARM_SCHEDULE_TIME_ZONE);
}

async function getFarmAuth() {
    try {
        return await auth(['farmer', 'admin']);
    } catch {
        return null;
    }
}

async function FarmScheduleContent({
    accountId,
    selectedDateKey,
    print,
    sessionIncarnation,
    userId,
}: {
    accountId: string;
    selectedDateKey: string;
    print: boolean;
    sessionIncarnation: string;
    userId: string;
}) {
    const userPromise = getUser(userId);
    const isToday =
        getTimeZoneDateKey(new Date(), FARM_SCHEDULE_TIME_ZONE) ===
        selectedDateKey;
    const dayDataPromise = getFarmScheduleDayData(
        userId,
        selectedDateKey,
        isToday,
    );
    const operationsDataPromise = getFarmScheduleOperationsData();
    const plantSortsPromise = getFarmSchedulePlantSorts();
    const user = await userPromise;

    return (
        <FarmScheduleNavigationFrame
            userId={userId}
            selectedDateKey={selectedDateKey}
            labelPrintSlot={
                <Suspense fallback={null}>
                    <ScheduleLabelPrintSection
                        key={selectedDateKey + String(print)}
                        defaultOpen={print}
                        dayDataPromise={dayDataPromise}
                        operationsDataPromise={operationsDataPromise}
                        plantSortsPromise={plantSortsPromise}
                        dateKey={selectedDateKey}
                    />
                </Suspense>
            }
        >
            <Suspense fallback={<FarmScheduleSectionSkeleton />}>
                <FarmScheduleDay
                    key={selectedDateKey}
                    accountId={accountId}
                    selectedDateKey={selectedDateKey}
                    dayDataPromise={dayDataPromise}
                    operationsDataPromise={operationsDataPromise}
                    plantSortsPromise={plantSortsPromise}
                    groupPriorityOperations={
                        user?.farmScheduleGroupedWateringEnabled ?? true
                    }
                    sessionIncarnation={sessionIncarnation}
                    userId={userId}
                />
            </Suspense>
        </FarmScheduleNavigationFrame>
    );
}

export default async function FarmSchedulePage({
    searchParams,
}: {
    searchParams: Promise<{ date?: string; print?: string }>;
}) {
    const { date: dateParam, print } = await searchParams;
    const selectedDateKey = parseDateParam(dateParam);
    const authContext = await getFarmAuth();

    return (
        <div className="min-h-[100dvh] w-full bg-background">
            {authContext ? (
                <FarmScheduleContent
                    print={print === '1'}
                    accountId={authContext.accountId}
                    selectedDateKey={selectedDateKey}
                    sessionIncarnation={authContext.sessionIncarnation}
                    userId={authContext.userId}
                />
            ) : (
                <LoginDialog />
            )}
        </div>
    );
}
