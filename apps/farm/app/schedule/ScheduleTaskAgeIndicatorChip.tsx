import { Chip } from '@gredice/ui/Chip';
import { Timer } from '@gredice/ui/icons';
import {
    getScheduleTaskAgeIndicator,
    isScheduleDatePast,
    type ScheduleTaskAgeIndicator,
} from './scheduleShared';

export function ScheduleTaskOverdueChip({
    compact = false,
    indicator,
}: {
    compact?: boolean;
    indicator?: ScheduleTaskAgeIndicator | null;
}) {
    return (
        <Chip
            size="sm"
            className="rounded-lg text-[0.6875rem] font-semibold"
            color="warning"
            variant="soft"
            startDecorator={compact ? undefined : <Timer aria-hidden />}
            title={indicator?.title}
        >
            {compact ? 'Kasni' : (indicator?.label ?? 'Kasni')}
        </Chip>
    );
}

export function ScheduleTaskAgeIndicatorChip({
    scheduledDate,
}: {
    scheduledDate: Date | string | null | undefined;
}) {
    const indicator = getScheduleTaskAgeIndicator(scheduledDate);
    return indicator || isScheduleDatePast(scheduledDate) ? (
        <ScheduleTaskOverdueChip indicator={indicator} />
    ) : null;
}
