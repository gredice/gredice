import { Container } from '@gredice/ui/Container';
import { Typography } from '@gredice/ui/Typography';
import { permanentRedirect } from 'next/navigation';
import {
    getBlogPosts,
    getChangelogEntries,
    uniqueNewsValues,
} from '../lib/news';
import {
    isKnownNewsFilter,
    normalizeNewsFilterValue,
} from '../lib/newsFilters';
import { buildNewsTimeline, splitNewsHighlights } from '../lib/newsTimeline';
import { buildChangelogWeeks } from '../lib/weeklyChangelog';
import { EmptyNewsState } from './EmptyNewsState';
import { NewsArchiveHero } from './NewsArchiveHero';
import { NewsArchiveNavigation } from './NewsArchiveNavigation';
import { NewsCard } from './NewsCard';
import { NewsCategoryFilter } from './NewsCategoryFilter';

export async function NewsArchive({
    activeCategory,
}: {
    activeCategory?: string;
}) {
    const normalizedCategory = normalizeNewsFilterValue(activeCategory);
    const [allPosts, changelogEntries] = await Promise.all([
        getBlogPosts(),
        getChangelogEntries(),
    ]);
    const categories = uniqueNewsValues(allPosts, (item) => item.category);
    if (!isKnownNewsFilter(categories, activeCategory)) {
        permanentRedirect('/');
    }
    const visiblePosts = allPosts.filter(
        (post) =>
            !normalizedCategory ||
            normalizeNewsFilterValue(post.category ?? undefined) ===
                normalizedCategory,
    );
    // The full weekly archive still includes a preview of an empty current week.
    const changelogWeeks = activeCategory
        ? []
        : buildChangelogWeeks(changelogEntries, { includeCurrentWeek: false });
    const eagerChangelogWeekKey = changelogWeeks[0]?.weekKey;
    const timelineGroups = buildNewsTimeline(visiblePosts, changelogWeeks);
    const { highlights, remaining } = splitNewsHighlights(timelineGroups);

    return (
        <Container className="grid grid-cols-1 gap-5 pb-12 sm:gap-9">
            <NewsArchiveHero />
            <NewsArchiveNavigation active={activeCategory ? undefined : 'news'}>
                <NewsCategoryFilter
                    activeCategory={activeCategory}
                    categories={categories.map((name) => ({
                        name,
                        count: allPosts.filter(
                            (post) =>
                                normalizeNewsFilterValue(
                                    post.category ?? undefined,
                                ) === normalizeNewsFilterValue(name),
                        ).length,
                    }))}
                />
            </NewsArchiveNavigation>
            {highlights.length ? (
                <section
                    aria-label={activeCategory ?? 'Izdvojeno'}
                    className="grid grid-cols-1 gap-5 md:grid-cols-3 xl:gap-6"
                >
                    {highlights.map((item, index) => (
                        <NewsCard
                            key={item.key}
                            item={item}
                            eager={
                                item.kind === 'blog'
                                    ? index === 0
                                    : item.week.weekKey ===
                                      eagerChangelogWeekKey
                            }
                        />
                    ))}
                </section>
            ) : (
                <EmptyNewsState title="Još nema novosti">
                    Trenutačno nema objavljenih novosti.
                </EmptyNewsState>
            )}
            {remaining.map((group) => (
                <section
                    key={group.monthKey}
                    className="grid grid-cols-1 gap-5 pt-3"
                >
                    <Typography
                        level="h2"
                        className="text-2xl first-letter:uppercase sm:text-3xl"
                    >
                        {group.monthLabel}
                    </Typography>
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                        {group.items.map((item) => (
                            <NewsCard key={item.key} item={item} compact />
                        ))}
                    </div>
                </section>
            ))}
        </Container>
    );
}
