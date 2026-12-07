import { Fragment, type ReactNode } from 'react';
import { Divider } from '../Divider';
import { Stack } from '../Stack';

interface DailyScheduleProps {
    days?: number;
    startDate?: Date;
    /** Draws a divider between days. Turn off when each day renders its own card. */
    divided?: boolean;
    renderDay: (options: {
        date: Date;
        isToday: boolean;
        index: number;
    }) => ReactNode;
}

export function DailySchedule({
    days = 7,
    startDate,
    divided = true,
    renderDay,
}: DailyScheduleProps) {
    const normalizedStartDate = startDate ? new Date(startDate) : new Date();
    normalizedStartDate.setHours(0, 0, 0, 0);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const dates = Array.from({ length: days }, (_, index) => {
        const date = new Date(normalizedStartDate);
        date.setDate(date.getDate() + index);
        return date;
    });

    return (
        <Stack spacing={4}>
            {dates.map((date, index) => (
                <Fragment key={date.toISOString()}>
                    {renderDay({
                        date,
                        isToday: date.toDateString() === today.toDateString(),
                        index,
                    })}
                    {divided && index < dates.length - 1 && <Divider />}
                </Fragment>
            ))}
        </Stack>
    );
}
