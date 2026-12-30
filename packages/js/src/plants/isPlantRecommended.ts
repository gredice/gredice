import {
    isDateWithinCalendarRange,
    type PlantCalendarRange,
} from './calendarRange';

/** Day-level recommendation. The monthly archive includes any overlapping window. */
export function isPlantRecommended(
    plant: {
        calendar?: {
            sowing?: readonly PlantCalendarRange[];
            propagating?: readonly PlantCalendarRange[];
        };
    },
    date = new Date(),
): boolean {
    const { calendar } = plant;
    const matches = (range: PlantCalendarRange) =>
        isDateWithinCalendarRange(date, range);
    return Boolean(
        calendar?.sowing?.some(matches) || calendar?.propagating?.some(matches),
    );
}
