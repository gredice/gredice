import { GameTimerIcon } from '@gredice/ui/GameIcons';
import { ArrowRight } from '@gredice/ui/icons';
import { Typography } from '@gredice/ui/Typography';
import type { ChangelogWeek } from '../lib/weeklyChangelog';
import { groupArchiveWeeks } from '../lib/weeklyChangelogArchive';
import { EmptyNewsState } from './EmptyNewsState';
import { NewsArchiveNavigation } from './NewsArchiveNavigation';
import { NewsLink } from './NewsLink';
import { NewsTagFilters } from './NewsTagFilters';
import { WeeklyChangelogCard } from './WeeklyChangelogCard';

export type WeeklyChangelogProps = {
    dropdownTags: string[];
    primaryTags: string[];
    weeks: ChangelogWeek[];
};

export function WeeklyChangelogTimeline({
    activeTag,
    dropdownTags,
    primaryTags,
    weeks,
}: WeeklyChangelogProps & { activeTag?: string }) {
    const months = groupArchiveWeeks(weeks, activeTag);
    const latest = months.find((month) => month.weeks.length);

    return (
        <>
            <NewsArchiveNavigation active="changelog">
                {(primaryTags.length > 0 || dropdownTags.length > 0) && (
                    <NewsTagFilters
                        activeTag={activeTag}
                        dropdownTags={dropdownTags}
                        primaryTags={primaryTags}
                    />
                )}
            </NewsArchiveNavigation>
            {months.length === 0 && (
                <EmptyNewsState title="Nema tjednih pregleda">
                    Za ovu temu još nema objavljenih promjena.
                </EmptyNewsState>
            )}
            {months.map((month) => (
                <section
                    key={month.monthKey}
                    className="grid min-w-0 gap-4 sm:gap-5"
                >
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                        <Typography
                            level="h2"
                            className="text-2xl first-letter:uppercase sm:text-3xl"
                        >
                            {month.monthLabel}
                        </Typography>
                        {month.pendingWeek && (
                            <article>
                                <NewsLink
                                    className="flex min-h-11 items-center gap-1.5 rounded-md text-sm font-medium text-secondary-foreground hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                                    href={month.pendingWeek.href}
                                >
                                    <GameTimerIcon
                                        aria-hidden
                                        className="size-7 shrink-0"
                                    />
                                    <span className="sm:hidden">
                                        Tjedan u tijeku
                                    </span>
                                    <span className="hidden sm:inline">
                                        Ovaj tjedan još nema promjena
                                    </span>
                                    <span className="sr-only">
                                        {month.pendingWeek.rangeLabel}
                                    </span>
                                    <ArrowRight
                                        aria-hidden
                                        className="size-4 shrink-0"
                                    />
                                </NewsLink>
                            </article>
                        )}
                    </div>
                    {month.weeks.length > 0 && (
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:gap-6">
                            {month.weeks.map(({ week, highlight }, index) => (
                                <WeeklyChangelogCard
                                    key={week.weekKey}
                                    week={week}
                                    highlight={highlight}
                                    featured={month === latest && index < 2}
                                    eager={month === latest && index === 0}
                                    fullWidth={
                                        index % 2 === 0 &&
                                        index === month.weeks.length - 1
                                    }
                                />
                            ))}
                        </div>
                    )}
                </section>
            ))}
        </>
    );
}
