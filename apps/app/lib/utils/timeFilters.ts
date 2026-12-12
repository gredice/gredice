import {
    addCalendarDays,
    getTimeZoneDateKey,
    getTimeZoneDayRange,
    isCalendarDateKey,
} from '@gredice/storage/timezoneUtils';

const zone = 'Europe/Zagreb';

type TimeFilterRange = { fromDate?: Date; toDate?: Date };

export function getTimeFilterRange(
    filterValue: string,
    now = new Date(),
): TimeFilterRange {
    if (!filterValue || filterValue === 'all') return {};
    const today = getTimeZoneDateKey(now, zone);
    const monthStart = `${today.slice(0, 7)}-01`;
    const year = Number(today.slice(0, 4));

    function range(start: string, end = today) {
        return {
            fromDate: getTimeZoneDayRange(start, zone).from,
            toDate: getTimeZoneDayRange(end, zone).to,
        };
    }

    switch (filterValue) {
        case 'today':
            return range(today);
        case 'tomorrow': {
            const tomorrow = addCalendarDays(today, 1);
            return range(tomorrow, tomorrow);
        }
        case 'next-7-days':
            return range(today, addCalendarDays(today, 6));
        case 'yesterday': {
            const yesterday = addCalendarDays(today, -1);
            return range(yesterday, yesterday);
        }
        case 'last-7-days':
        case 'last-14-days':
        case 'last-30-days':
        case 'last-90-days':
            return range(
                addCalendarDays(today, 1 - Number(filterValue.split('-')[1])),
            );
        case 'this-month':
            return range(monthStart);
        case 'last-month': {
            const lastDay = addCalendarDays(monthStart, -1);
            return range(`${lastDay.slice(0, 7)}-01`, lastDay);
        }
        case 'this-year':
            return range(`${year}-01-01`);
        case 'last-year':
            return range(`${year - 1}-01-01`, `${year - 1}-12-31`);
        default: {
            const [start, end, ...extra] = filterValue.split('..');
            if (
                start &&
                end &&
                !extra.length &&
                isCalendarDateKey(start) &&
                isCalendarDateKey(end) &&
                end < '9999-12-31' &&
                start <= end
            ) {
                return range(start, end);
            }
            return {};
        }
    }
}

export function inTimeFilterRange(
    value: Date | null | undefined,
    { fromDate, toDate }: TimeFilterRange,
) {
    if (!value) return !fromDate && !toDate;
    return (!fromDate || value >= fromDate) && (!toDate || value <= toDate);
}
