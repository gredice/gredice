import { Printer } from '@gredice/ui/icons';
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { useState } from 'react';
import {
    type FarmScheduleEntry,
    FarmScheduleList,
} from '../app/schedule/FarmScheduleList';
import { FarmScheduleNavigationFrame } from '../app/schedule/FarmScheduleNavigationFrame';
import { FarmScheduleOperationTaskCard } from '../app/schedule/FarmScheduleOperationTaskCard';
import { FarmScheduleTaskRow } from '../app/schedule/FarmScheduleTaskRow';
import { FieldOperationPrintModal } from '../app/schedule/FieldOperationPrintModal';
import { CompleteOperationModalAttemptStory } from './ScheduleTaskAttemptVersionStories';

const entries = [
    {
        id: 'schedule-task-operation-5',
        assignment: 'mine',
        locationId: 'bed-1',
        location: 'Gredica 1',
        label: 'Obrezivanje · Rajčica',
        taskLocation: 'Gredica',
        action: 'Obrezivanje',
        priority: 2,
        durationMinutes: 15,
        state: 'actionable',
    },
    {
        id: 'schedule-task-operation-6',
        assignment: 'other',
        locationId: 'bed-2',
        location: 'Gredica 2',
        label: 'Obrezivanje · Rajčica',
        taskLocation: 'Gredica',
        action: 'Obrezivanje',
        priority: 2,
        durationMinutes: 30,
        state: 'actionable',
    },
] satisfies Omit<FarmScheduleEntry, 'row'>[];

export function FarmScheduleListHarness({
    userId = 'farmer-1',
}: {
    userId?: string;
}) {
    const [selectedDateKey, setDate] = useState('2026-07-15');
    return (
        <AppRouterContext.Provider
            value={{
                bfcacheId: 'test-schedule',
                back() {},
                forward() {},
                refresh() {},
                replace() {},
                prefetch() {},
                push(href) {
                    const date = new URL(
                        href,
                        window.location.href,
                    ).searchParams.get('date');
                    if (date) setDate(date);
                },
            }}
        >
            <FarmScheduleNavigationFrame
                userId={userId}
                selectedDateKey={selectedDateKey}
                labelPrintSlot={
                    <FieldOperationPrintModal
                        title="Dnevne etikete"
                        labelData={[]}
                        description={selectedDateKey}
                        triggerLabel="Etikete"
                        triggerStartDecorator={
                            <Printer aria-hidden className="size-4" />
                        }
                        triggerClassName="h-11 min-w-11 rounded-xl bg-card px-2.5 text-sm max-[480px]:gap-0 max-[480px]:[&>span:last-child]:sr-only"
                    />
                }
            >
                <FarmScheduleList
                    entries={entries.map((entry, index) => {
                        const id = index + 5;
                        const label = 'Obrezivanje · Rajčica';
                        const summary = {
                            taskId: entry.id,
                            location: `${entry.location} · Polje ${id}`,
                            durationMinutes: entry.durationMinutes,
                            requestNote: 'Sačuvajte zdrave listove.',
                        };
                        const date = new Date('2026-07-14');
                        const conditions = {
                            completionAttachImagesRequired: true,
                        };
                        return {
                            ...entry,
                            row: (
                                <FarmScheduleTaskRow
                                    entry={entry}
                                    summary={summary}
                                    label={label}
                                    date={date}
                                >
                                    <FarmScheduleOperationTaskCard
                                        userId="me"
                                        selectedDateKey="2026-07-15"
                                        summary={summary}
                                        operation={{
                                            id,
                                            label,
                                            status: 'planned',
                                            durationMinutes:
                                                entry.durationMinutes,
                                            assignedUser: null,
                                            assignedUserId: null,
                                            assignedUserIds: [
                                                index ? 'other' : 'me',
                                            ],
                                            completionNotes: undefined,
                                            imageUrls: undefined,
                                            entityId: 100,
                                            scheduledDate: date,
                                            taskVersionEventId: 14,
                                        }}
                                        operationData={{ id: 100, conditions }}
                                        completionAction={
                                            <CompleteOperationModalAttemptStory
                                                operationId={id}
                                                expectedEntityId={100}
                                                label={label}
                                                summary={summary}
                                                conditions={conditions}
                                            />
                                        }
                                    />
                                </FarmScheduleTaskRow>
                            ),
                        };
                    })}
                />
            </FarmScheduleNavigationFrame>
        </AppRouterContext.Provider>
    );
}
