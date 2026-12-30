import {
    calendarRows,
    noCalendarPeriods,
    type PlantCalendar,
} from '../../../lib/plants/regionalCalendar';
import { PlantMonthCalendar } from '../PlantMonthCalendar';

export type PlantYearCalendarProps = {
    activities: PlantCalendar;
    plantName?: string;
    now?: Date;
};

export function PlantYearCalendar({
    activities,
    now,
    plantName = '',
}: PlantYearCalendarProps) {
    const rows = calendarRows(plantName, activities)
        .filter(({ period }) => period)
        .map(({ color, key, shortName, description, ranges }) => ({
            color,
            key,
            label: shortName,
            title: description,
            ranges,
        }));
    if (!rows.length) return <p className="p-3 text-sm">{noCalendarPeriods}</p>;
    return <PlantMonthCalendar rows={rows} now={now} />;
}
