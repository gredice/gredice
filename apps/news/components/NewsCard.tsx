import { ArrowRight } from '@gredice/ui/icons';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import type { Route } from 'next';
import Link from 'next/link';
import { formatNewsDate, type NewsListItem } from '../lib/news';
import type { NewsTimelineItem } from '../lib/newsTimeline';
import { getNewsArticleViewTransitionName } from '../lib/viewTransitions';
import { type ChangelogWeek, changeCountLabel } from '../lib/weeklyChangelog';
import { NewsCardCover } from './NewsCardCover';

export function NewsCard({
    item,
    compact = false,
    eager = false,
}: {
    item: NewsTimelineItem<NewsListItem, ChangelogWeek>;
    compact?: boolean;
    eager?: boolean;
}) {
    const week = item.kind === 'changelog' ? item.week : undefined;
    const entry = item.kind === 'blog' ? item.blog : item.week.entries[0];
    if (!entry) return null;
    const label =
        item.kind === 'blog'
            ? item.blog.category || 'Blog'
            : item.week.isCurrentWeek
              ? 'Ovaj tjedan'
              : 'Tjedni pregled';

    const href = week?.href ?? `/${entry.slug}`;
    return (
        <article className="min-w-0">
            <Link
                href={href as Route}
                prefetch={false}
                className={cx(
                    'news-card-view-transition group flex h-full overflow-hidden rounded-2xl border border-tertiary border-b-4 bg-card transition-colors hover:border-brand/60 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring',
                    compact ? 'items-center gap-4 p-3 sm:p-4' : 'flex-col',
                )}
                style={
                    item.kind === 'blog'
                        ? {
                              viewTransitionName:
                                  getNewsArticleViewTransitionName(
                                      'blog',
                                      entry.slug,
                                  ),
                          }
                        : undefined
                }
            >
                <div
                    className={cx(
                        'relative grid shrink-0 place-items-center overflow-hidden bg-brand/5',
                        compact
                            ? 'size-20 rounded-xl sm:h-24 sm:w-32'
                            : 'aspect-[16/9] w-full',
                    )}
                >
                    <NewsCardCover
                        entry={entry}
                        compact={compact}
                        eager={eager}
                    />
                </div>
                <div
                    className={cx(
                        'flex min-w-0 flex-1 flex-col items-start',
                        compact ? 'gap-2' : 'gap-3 p-5 md:max-lg:p-4 xl:p-6',
                    )}
                >
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-secondary-foreground">
                        <span className="font-medium text-brand">
                            {label}
                            {week &&
                                week.entries.length > 1 &&
                                ` · ${changeCountLabel(week.entries.length)}`}
                        </span>
                        <span>
                            {week?.rangeLabel ??
                                formatNewsDate(entry.publishedAt)}
                        </span>
                    </div>
                    <Typography
                        component={compact ? 'h3' : 'h2'}
                        level={compact ? 'h6' : 'h4'}
                        semiBold
                        className="text-pretty leading-snug [overflow-wrap:anywhere] md:max-lg:text-xl"
                    >
                        {entry.title}
                    </Typography>
                    {!compact && entry.excerpt && (
                        <Typography
                            level="body1"
                            secondary
                            className="line-clamp-3 leading-relaxed"
                        >
                            {entry.excerpt}
                        </Typography>
                    )}
                    {!compact && (
                        <span className="mt-auto flex items-center gap-2 pt-3 font-medium text-brand">
                            {week ? 'Pregledaj tjedan' : 'Pročitaj članak'}
                            <ArrowRight aria-hidden className="size-4" />
                        </span>
                    )}
                </div>
            </Link>
        </article>
    );
}
