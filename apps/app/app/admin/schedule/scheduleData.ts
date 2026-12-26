import 'server-only';

import {
    cacheScheduleRead,
    DEFAULT_ADMIN_TIME_ZONE,
    getAllOperations,
    getAllRaisedBeds,
    getBlockedOperations,
    getDeliveryRequestsSummary,
    getEntitiesFormatted,
    getSetting,
    isAdminGeneralSettingValue,
    SettingsKeys,
    scheduleCacheKeys,
    scheduleCacheTtls,
} from '@gredice/storage';
import { cache } from 'react';
import type { EntityStandardized } from '../../../lib/@types/EntityStandardized';
import { getAdminPlantingsToReview } from '../../../src/adminNavigationData';
import { adminRequestCount } from '../../../src/adminRequestReads';
import {
    countScheduleTasksAwaitingConfirmation,
    getDayDeliveryRequests,
    getScheduledFieldsForDay,
    getScheduledOperationsForDay,
    getScheduledSelectedPlantingsForDay,
} from './scheduleDayFilters';
import {
    scheduleOperationDefinition,
    schedulePlantSort,
} from './schedulePresentation';
import { getScheduleCalendarDateKey } from './scheduleTimeZone';

const operationsBackDays = 90;

function startOfToday() {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    return date;
}

function startOfDaysAgo(days: number) {
    const date = startOfToday();
    date.setDate(date.getDate() - days);
    return date;
}

function dedupeById<T extends { id: number }>(items: T[]) {
    return Array.from(new Map(items.map((item) => [item.id, item])).values());
}

export const getScheduleRaisedBeds = cache(async () => {
    return getAllRaisedBeds();
});

export const getSchedulePlantSorts = cache(async () => {
    const sorts = await getEntitiesFormatted<EntityStandardized>('plantSort');
    return new Map(
        (sorts ?? []).map((sort) => [sort.id, schedulePlantSort(sort)]),
    );
});

export const getScheduleOperationsData = cache(async () => {
    const definitions =
        await getEntitiesFormatted<EntityStandardized>('operation');
    return (definitions ?? []).map(scheduleOperationDefinition);
});

export const getScheduleTimeZone = cache(async () => {
    const setting = await getSetting(SettingsKeys.AdminGeneral);

    return isAdminGeneralSettingValue(setting?.value)
        ? setting.value.timeZone
        : DEFAULT_ADMIN_TIME_ZONE;
});

export const getScheduleOperations = cache(async () => {
    const from = startOfDaysAgo(operationsBackDays);
    const completedFrom = startOfToday();

    return cacheScheduleRead(
        scheduleCacheKeys.adminActiveOperations(from, completedFrom),
        async () => {
            const [
                newOrScheduledOperations,
                pendingVerificationOperations,
                completedOperationsTodayOrLater,
                blockedOperations,
            ] = await Promise.all([
                getAllOperations({
                    from,
                    status: ['new', 'planned'],
                }),
                getAllOperations({
                    completedFrom: from,
                    status: 'pendingVerification',
                }),
                getAllOperations({
                    completedFrom,
                    status: 'completed',
                }),
                getBlockedOperations(),
            ]);

            const operations = [
                ...newOrScheduledOperations,
                ...pendingVerificationOperations,
                ...completedOperationsTodayOrLater,
                ...blockedOperations,
            ].sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());

            return dedupeById(operations);
        },
        scheduleCacheTtls.operations,
    );
});

export const getScheduleDeliveryRequests = cache(async () => {
    return getDeliveryRequestsSummary();
});

const getScheduleDayDataByDateKey = cache(
    async (dateKey: string, isToday: boolean) => {
        const timeZone = await getScheduleTimeZone();

        return cacheScheduleRead(
            `${scheduleCacheKeys.adminDay(dateKey, isToday)}:timeZone:${encodeURIComponent(timeZone)}`,
            async () => {
                const [raisedBeds, operations, deliveryRequests] =
                    await Promise.all([
                        getScheduleRaisedBeds(),
                        getScheduleOperations(),
                        getScheduleDeliveryRequests(),
                    ]);

                return {
                    dateKey,
                    raisedBeds,
                    timeZone,
                    scheduledFields: getScheduledFieldsForDay(
                        isToday,
                        dateKey,
                        raisedBeds,
                        timeZone,
                    ),
                    scheduledSelectedPlantings:
                        getScheduledSelectedPlantingsForDay(
                            isToday,
                            dateKey,
                            raisedBeds,
                            timeZone,
                        ),
                    scheduledOperations: getScheduledOperationsForDay(
                        isToday,
                        dateKey,
                        operations,
                        timeZone,
                    ),
                    todaysDeliveryRequests: getDayDeliveryRequests(
                        isToday,
                        dateKey,
                        deliveryRequests,
                        timeZone,
                    ),
                };
            },
            scheduleCacheTtls.day,
        );
    },
);

export function getScheduleDayData(date: Date, isToday: boolean) {
    return getScheduleDayDataByDateKey(
        getScheduleCalendarDateKey(date),
        isToday,
    );
}

/**
 * Today's schedule tasks (including overdue ones) still awaiting confirmation.
 * Loads only the tasks that `countScheduleTasksAwaitingConfirmation` can count,
 * not the whole day, because the sidebar shows this on every admin page.
 */
export const getScheduleUnconfirmedTaskCount = adminRequestCount(
    'navigation.unconfirmed-schedule-count',
    async () => {
        const [timeZone, raisedBeds, operations] = await Promise.all([
            getScheduleTimeZone(),
            getAdminPlantingsToReview(),
            getAllOperations({
                from: startOfDaysAgo(operationsBackDays),
                status: ['new', 'planned'],
                isAccepted: false,
            }),
        ]);
        const dateKey = getScheduleCalendarDateKey(new Date());

        return countScheduleTasksAwaitingConfirmation({
            scheduledFields: getScheduledFieldsForDay(
                true,
                dateKey,
                raisedBeds,
                timeZone,
            ),
            scheduledOperations: getScheduledOperationsForDay(
                true,
                dateKey,
                operations,
                timeZone,
            ),
        });
    },
);
