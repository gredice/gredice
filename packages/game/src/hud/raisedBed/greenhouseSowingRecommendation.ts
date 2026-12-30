import {
    isDateWithinCalendarRange,
    type PlantCalendarRange,
} from '@gredice/js/plants';

export function isGreenhouseSowingRecommended(
    plant:
        | { calendar: { propagating?: readonly PlantCalendarRange[] } }
        | null
        | undefined,
    sowingDate: Date,
) {
    return Boolean(
        plant?.calendar.propagating?.some((range) =>
            isDateWithinCalendarRange(sowingDate, range),
        ),
    );
}
