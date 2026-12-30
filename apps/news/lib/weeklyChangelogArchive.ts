import { normalizeNewsFilterValue } from './newsFilters.ts';
import type { ChangelogWeek, ChangelogWeekEntry } from './weeklyChangelog.ts';

type ArchiveMonth = {
    monthKey: string;
    monthLabel: string;
    pendingWeek?: ChangelogWeek;
    weeks: { week: ChangelogWeek; highlight: ChangelogWeekEntry }[];
};

export function groupArchiveWeeks(weeks: ChangelogWeek[], activeTag?: string) {
    const months = new Map<string, ArchiveMonth>();
    const key = normalizeNewsFilterValue(activeTag);

    for (const week of weeks) {
        // Lead with the matching update, but keep the link and count for the whole week.
        const highlight = key
            ? week.entries.find((entry) =>
                  entry.tags.some(
                      (tag) => normalizeNewsFilterValue(tag) === key,
                  ),
              )
            : week.entries[0];
        if (!highlight && (key || !week.isCurrentWeek)) continue;

        let month = months.get(week.monthKey);
        if (!month) {
            month = {
                monthKey: week.monthKey,
                monthLabel: week.monthLabel,
                weeks: [],
            };
            months.set(week.monthKey, month);
        }

        if (highlight) {
            month.weeks.push({ week, highlight });
        } else {
            month.pendingWeek = week;
        }
    }
    return Array.from(months.values());
}
