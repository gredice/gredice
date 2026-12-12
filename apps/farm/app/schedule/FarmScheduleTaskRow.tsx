import type { ReactNode } from 'react';
import { FarmTaskRowContent } from '../../components/FarmTaskRowContent';
import type { FarmScheduleEntry } from './FarmScheduleList';
import { FarmTaskDetail, type FarmTaskSummary } from './FarmTaskDetail';
import { isScheduleDatePast } from './scheduleShared';

export function FarmScheduleTaskRow({
    entry,
    summary,
    label,
    date,
    children,
}: {
    entry: Omit<FarmScheduleEntry, 'row'>;
    summary: FarmTaskSummary;
    label: string;
    date: Date | string | null | undefined;
    children: ReactNode;
}) {
    const overdue = entry.state === 'actionable' && isScheduleDatePast(date);
    return (
        <FarmTaskDetail
            label={label}
            taskId={entry.id}
            trigger={
                <button
                    type="button"
                    id={entry.id}
                    className="flex w-full min-w-0 scroll-mt-20 items-center gap-2 px-3 py-2.5 text-left hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring max-[359px]:px-2 [&[data-schedule-task-restored]]:ring-2 [&[data-schedule-task-restored]]:ring-primary"
                >
                    <FarmTaskRowContent
                        label={label}
                        summary={summary}
                        state={entry.state}
                        assignment={entry.assignment}
                        overdue={overdue}
                        planting={Boolean(summary.sowingDestination)}
                    />
                </button>
            }
        >
            {children}
        </FarmTaskDetail>
    );
}
