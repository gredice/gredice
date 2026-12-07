import { CopySummaryButton } from './CopySummaryButton';

interface ScheduleDayHeaderProps {
    approvedTasksCount: number;
    summaryCopyText: string;
}

export function ScheduleDayHeader({
    approvedTasksCount,
    summaryCopyText,
}: ScheduleDayHeaderProps) {
    return (
        <CopySummaryButton
            disabled={approvedTasksCount === 0}
            summaryText={summaryCopyText}
        />
    );
}
