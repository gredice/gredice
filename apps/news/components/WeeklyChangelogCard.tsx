import { ArrowRight } from '@gredice/ui/icons';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import {
    type ChangelogWeek,
    type ChangelogWeekEntry,
    changeCountLabel,
} from '../lib/weeklyChangelog';
import { NewsCardCover } from './NewsCardCover';
import { NewsLink } from './NewsLink';

export function WeeklyChangelogCard({
    eager,
    featured,
    fullWidth,
    highlight,
    week,
}: {
    eager: boolean;
    featured: boolean;
    fullWidth: boolean;
    highlight: ChangelogWeekEntry;
    week: ChangelogWeek;
}) {
    return (
        <article className={cx('min-w-0', fullWidth && 'md:col-span-2')}>
            <NewsLink
                className={cx(
                    'news-card-view-transition group flex h-full overflow-hidden rounded-2xl border border-tertiary border-b-4 bg-card transition-colors hover:border-brand/60 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring',
                    featured
                        ? 'flex-col'
                        : 'items-center gap-3 p-3 sm:gap-4 sm:p-4',
                    featured && fullWidth && 'md:flex-row',
                )}
                href={week.href}
            >
                <div
                    className={cx(
                        'relative grid shrink-0 place-items-center overflow-hidden bg-brand/5',
                        featured
                            ? 'aspect-[2] w-full md:aspect-[2.4]'
                            : 'size-16 rounded-xl sm:size-24 lg:h-24 lg:w-32',
                        featured && fullWidth && 'md:aspect-video md:w-5/12',
                    )}
                >
                    <NewsCardCover
                        entry={highlight}
                        compact={!featured}
                        eager={eager}
                        weekly
                    />
                </div>
                <div
                    className={cx(
                        'flex min-w-0 flex-1 flex-col items-start',
                        featured ? 'gap-3 p-5 xl:p-6' : 'gap-2',
                    )}
                >
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-secondary-foreground">
                        <span className="font-medium text-brand">
                            {week.isCurrentWeek && 'Ovaj tjedan · '}
                            {changeCountLabel(week.entries.length)}
                        </span>
                        <span>{week.rangeLabel}</span>
                    </div>
                    <Typography
                        component="h3"
                        level={featured ? 'h4' : 'h6'}
                        semiBold
                        className="text-pretty leading-snug [overflow-wrap:anywhere]"
                    >
                        {highlight.title}
                    </Typography>
                    {featured && highlight.excerpt && (
                        <Typography
                            level="body1"
                            secondary
                            className="line-clamp-3 leading-relaxed"
                        >
                            {highlight.excerpt}
                        </Typography>
                    )}
                    {featured && (
                        <span className="mt-auto flex items-center gap-2 pt-2 font-medium text-brand">
                            Pregledaj tjedan
                            <ArrowRight aria-hidden className="size-4" />
                        </span>
                    )}
                </div>
                {!featured && (
                    <ArrowRight
                        aria-hidden
                        className="hidden size-5 shrink-0 text-brand lg:block"
                    />
                )}
            </NewsLink>
        </article>
    );
}
