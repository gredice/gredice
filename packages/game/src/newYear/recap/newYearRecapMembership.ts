import { dayKeyToUtcDate, timeZoneDayKey } from '@gredice/js/dates';
import { croatianPlural } from '@gredice/js/i18n';
import { newYearCelebration } from '@gredice/js/newYear';

const dayMs = 24 * 60 * 60 * 1000;

function count(value: number, one: string, few: string, many: string) {
    // A no-break space, so a line never ends with the bare number.
    return `${value}\u00a0${croatianPlural(value, { one, few, many })}`;
}

/** The calendar day in Zagreb, as UTC midnight so a day always has 24 hours. */
function zagrebDay(value: Date | string) {
    return dayKeyToUtcDate(timeZoneDayKey(value, newYearCelebration.timeZone));
}

function daysInMonth(year: number, month: number) {
    return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

export type NewYearRecapMembership = {
    /** A whole sentence, such as "S Gredicama si 1 godinu i 3 mjeseca". */
    sentence: string;
    /** For the shared picture, such as "1 godina i 3 mjeseca s Gredicama". */
    card: string;
    /** Whether the recap year was the first one, or not even that yet. */
    joined: 'before' | 'during' | 'after';
};

/**
 * How long someone is with Gredice, in calendar days, months and years in
 * Zagreb. Whoever joined on the 31st, or on 29 February, turns a month or a
 * year older on the last day of a shorter month, as on public profiles.
 */
export function getNewYearRecapMembership(
    memberSince: string,
    now: Date,
    recapYear: number,
): NewYearRecapMembership | null {
    const joinedDay = zagrebDay(memberSince);
    const today = zagrebDay(now);
    if (!joinedDay || !today) return null;

    const joinedYear = joinedDay.getUTCFullYear();
    const joined =
        joinedYear < recapYear
            ? 'before'
            : joinedYear === recapYear
              ? 'during'
              : 'after';

    const days = Math.round((today.getTime() - joinedDay.getTime()) / dayMs);
    if (days <= 0) {
        return {
            sentence: 'Od danas si dio Gredica',
            card: 'Prvi dan s Gredicama',
            joined,
        };
    }

    const anniversaryDay = Math.min(
        joinedDay.getUTCDate(),
        daysInMonth(today.getUTCFullYear(), today.getUTCMonth()),
    );
    const totalMonths =
        (today.getUTCFullYear() - joinedYear) * 12 +
        today.getUTCMonth() -
        joinedDay.getUTCMonth() -
        (today.getUTCDate() < anniversaryDay ? 1 : 0);

    if (totalMonths < 1) {
        const duration = count(days, 'dan', 'dana', 'dana');
        return {
            sentence: `S Gredicama si ${duration}`,
            card: `${duration} s Gredicama`,
            joined,
        };
    }

    const years = Math.floor(totalMonths / 12);
    const months = totalMonths % 12;
    const monthsText =
        months > 0 ? count(months, 'mjesec', 'mjeseca', 'mjeseci') : null;
    // The sentence takes the accusative, the picture the nominative.
    const duration = (yearForm: string) =>
        [
            years > 0 ? count(years, yearForm, 'godine', 'godina') : null,
            monthsText,
        ]
            .filter((part) => part !== null)
            .join(' i ');
    return {
        sentence: `S Gredicama si ${duration('godinu')}`,
        card: `${duration('godina')} s Gredicama`,
        joined,
    };
}
