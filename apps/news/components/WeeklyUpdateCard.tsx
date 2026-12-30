import { ArrowRight } from '@gredice/ui/icons';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import { getNewsArticleViewTransitionName } from '../lib/viewTransitions';
import type { ChangelogWeekEntry } from '../lib/weeklyChangelog';
import { NewsCardCover } from './NewsCardCover';
import { NewsLink } from './NewsLink';

export function WeeklyUpdateCard({
    entry,
    featured,
    eager,
}: {
    entry: ChangelogWeekEntry;
    featured: boolean;
    eager: boolean;
}) {
    const topics = entry.tags.slice(0, 3);

    return (
        <NewsLink
            href={`/sto-je-novo/${entry.slug}`}
            style={{
                viewTransitionName: getNewsArticleViewTransitionName(
                    'changelog',
                    entry.slug,
                ),
            }}
            className={cx(
                'news-card-view-transition group flex h-full min-w-0 overflow-hidden rounded-2xl border border-tertiary border-b-4 bg-card transition-colors hover:border-brand/60 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring',
                featured
                    ? 'flex-col md:flex-row'
                    : 'items-start gap-3 p-4 max-sm:grid max-sm:grid-cols-[4rem_minmax(0,1fr)] sm:gap-5 sm:p-5',
            )}
        >
            <div
                className={cx(
                    'relative grid shrink-0 place-items-center overflow-hidden bg-brand/5',
                    featured
                        ? 'aspect-video w-full md:w-5/12 md:self-stretch'
                        : 'size-16 rounded-xl sm:size-24 xl:h-28 xl:w-32',
                )}
            >
                <NewsCardCover
                    entry={entry}
                    compact={!featured}
                    eager={eager}
                    weekly
                />
            </div>
            <div
                className={cx(
                    'flex min-w-0 flex-1 flex-col items-start',
                    featured
                        ? 'justify-center gap-4 p-5 sm:p-7 xl:p-10'
                        : 'gap-2 max-sm:contents',
                )}
            >
                <div
                    className={cx(
                        'grid min-w-0',
                        featured ? 'gap-4' : 'gap-1 sm:gap-2',
                    )}
                >
                    {topics.length > 0 && (
                        <span className="text-sm font-medium text-brand [overflow-wrap:anywhere]">
                            {topics.join(' · ')}
                        </span>
                    )}
                    <Typography
                        component="h3"
                        level={featured ? 'h3' : 'h5'}
                        semiBold
                        className={cx(
                            'text-pretty leading-snug [overflow-wrap:anywhere]',
                            featured
                                ? 'text-2xl lg:text-3xl'
                                : 'text-lg sm:text-xl',
                        )}
                    >
                        {entry.title}
                    </Typography>
                </div>
                {entry.excerpt && (
                    <Typography
                        level="body1"
                        secondary
                        className={cx(
                            'max-w-prose text-pretty leading-relaxed [overflow-wrap:anywhere]',
                            featured
                                ? 'lg:text-lg'
                                : 'col-span-full text-sm sm:text-base',
                        )}
                    >
                        {entry.excerpt}
                    </Typography>
                )}
                <span
                    className={cx(
                        'flex items-center gap-2 pt-2 font-medium text-brand',
                        !featured &&
                            'col-span-full mt-auto text-sm max-sm:pt-0',
                    )}
                >
                    Pročitaj više
                    <ArrowRight aria-hidden className="size-4" />
                </span>
            </div>
        </NewsLink>
    );
}
