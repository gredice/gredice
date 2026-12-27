import { Container } from '@gredice/ui/Container';
import { Typography } from '@gredice/ui/Typography';
import { permanentRedirect } from 'next/navigation';
import { Suspense } from 'react';
import {
    getBlogPosts,
    getChangelogEntries,
    type NewsListItem,
    uniqueNewsValues,
} from '../lib/news';
import {
    isKnownNewsFilter,
    normalizeNewsFilterValue,
} from '../lib/newsFilters';
import { buildNewsTimeline, splitNewsHighlights } from '../lib/newsTimeline';
import {
    buildChangelogWeeks,
    type ChangelogWeek,
} from '../lib/weeklyChangelog';
import { EmptyNewsState } from './EmptyNewsState';
import { NewsArchiveHero } from './NewsArchiveHero';
import { NewsArchiveContent, NewsArchiveView } from './NewsArchiveView';
import { NewsCard } from './NewsCard';

export async function NewsArchive({
    activeCategory,
}: {
    activeCategory?: string;
}) {
    const [allPosts, changelogEntries] = await Promise.all([
        getBlogPosts(),
        activeCategory ? [] : getChangelogEntries(),
    ]);
    const categories = uniqueNewsValues(allPosts, (item) => item.category);
    if (!isKnownNewsFilter(categories, activeCategory)) {
        permanentRedirect('/');
    }
    const postsByCategory = Map.groupBy(allPosts, (post) =>
        normalizeNewsFilterValue(post.category ?? undefined),
    );
    const categoryViews = categories.map((name) => {
        const posts = postsByCategory.get(normalizeNewsFilterValue(name)) ?? [];
        return {
            name,
            count: posts.length,
            content: (
                <NewsArchiveItems
                    visiblePosts={posts}
                    changelogWeeks={[]}
                    activeCategory={name}
                />
            ),
        };
    });
    // Direct category visits can load the cached overview on demand.
    const changelogWeeks = activeCategory
        ? []
        : buildChangelogWeeks(changelogEntries, { includeCurrentWeek: false });
    const overview = activeCategory ? null : (
        <NewsArchiveItems
            visiblePosts={allPosts}
            changelogWeeks={changelogWeeks}
        />
    );

    return (
        <Container className="grid grid-cols-1 gap-5 pb-12 sm:gap-9">
            <NewsArchiveHero />
            <Suspense
                fallback={
                    <NewsArchiveContent
                        categories={categoryViews}
                        activeCategory={activeCategory}
                    >
                        {overview}
                    </NewsArchiveContent>
                }
            >
                <NewsArchiveView categories={categoryViews}>
                    {overview}
                </NewsArchiveView>
            </Suspense>
        </Container>
    );
}

function NewsArchiveItems({
    visiblePosts,
    changelogWeeks,
    activeCategory,
}: {
    visiblePosts: NewsListItem[];
    changelogWeeks: ChangelogWeek[];
    activeCategory?: string;
}) {
    const eagerChangelogWeekKey = changelogWeeks[0]?.weekKey;
    const timelineGroups = buildNewsTimeline(visiblePosts, changelogWeeks);
    const { highlights, remaining } = splitNewsHighlights(timelineGroups);

    return (
        <>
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
        </>
    );
}
