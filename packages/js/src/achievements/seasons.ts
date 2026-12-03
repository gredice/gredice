export const gardenAchievementTimeZone = 'Europe/Zagreb';

export const growingSeasonNames = ['spring', 'summer', 'autumn'] as const;
export type GrowingSeasonName = (typeof growingSeasonNames)[number];

export type GrowingSeason = {
    year: number;
    name: GrowingSeasonName;
};

const seasonKeyPattern = /^season_(\d{4})_(spring|summer|autumn)$/;
const monthFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: gardenAchievementTimeZone,
    year: 'numeric',
    month: 'numeric',
});

export function seasonAchievementKey(season: GrowingSeason) {
    return `season_${season.year}_${season.name}`;
}

export function parseSeasonAchievementKey(
    key: string,
): GrowingSeason | undefined {
    const match = seasonKeyPattern.exec(key);
    if (!match) return undefined;
    const name = match[2];
    if (name !== 'spring' && name !== 'summer' && name !== 'autumn') {
        return undefined;
    }
    return {
        year: Number(match[1]),
        name,
    };
}

function zonedMonth(date: Date) {
    const utcDay = date.getUTCDate();
    const utcYear = date.getUTCFullYear();

    // Inside every month, converting UTC to Zagreb cannot change the month.
    // Intl handles boundary dates and the displayed Gregorian year of BCE dates.
    if (utcYear > 0 && utcDay > 1 && utcDay < 28) {
        return { year: utcYear, month: date.getUTCMonth() + 1 };
    }

    const parts = monthFormatter.formatToParts(date);
    return {
        year: Number(parts.find((part) => part.type === 'year')?.value),
        month: Number(parts.find((part) => part.type === 'month')?.value),
    };
}

export function getGrowingSeasonForDate(date: Date): GrowingSeason | undefined {
    if (Number.isNaN(date.getTime())) return undefined;
    const { year, month } = zonedMonth(date);
    if (month >= 3 && month <= 5) return { year, name: 'spring' };
    if (month >= 6 && month <= 8) return { year, name: 'summer' };
    if (month >= 9 && month <= 11) return { year, name: 'autumn' };
    return undefined;
}
