import { CalendarDays, Down } from '@gredice/ui/icons';
import { Typography } from '@gredice/ui/Typography';
import Image from 'next/image';
import journal from '../assets/WeeklyJournal.webp';
import { type ChangelogWeek, changeCountLabel } from '../lib/weeklyChangelog';
import { NewsLink } from './NewsLink';

export function WeeklyReviewHeader({ week }: { week: ChangelogWeek }) {
    const topics = week.tags.map((tag) => (
        <NewsLink
            key={tag}
            href={`/sto-je-novo?tag=${encodeURIComponent(tag)}`}
            className="inline-flex min-h-11 max-w-full items-center rounded-full border border-tertiary bg-card px-4 py-2 text-sm font-medium [overflow-wrap:anywhere] transition-colors hover:border-brand/40 hover:bg-brand/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
            {tag}
        </NewsLink>
    ));
    const visibleCount = topics.length > 5 ? 4 : topics.length;
    return (
        <header className="grid grid-cols-[minmax(0,1fr)_6rem] items-center gap-3 min-[375px]:grid-cols-[minmax(0,1fr)_7rem] sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] sm:gap-6">
            <div className="contents sm:flex sm:flex-col sm:items-start sm:gap-4">
                <span className="col-span-full inline-flex w-fit items-center gap-2 rounded-full border border-amber-300/70 bg-amber-100 px-3 py-1.5 text-sm font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
                    <CalendarDays aria-hidden className="size-4 shrink-0" />
                    {week.isCurrentWeek ? 'Tjedan u tijeku' : 'Tjedni pregled'}
                    {week.entries.length > 0 && (
                        <> · {changeCountLabel(week.entries.length)}</>
                    )}
                </span>
                <Typography
                    level="h1"
                    className="text-2xl leading-tight text-balance min-[375px]:text-3xl sm:text-4xl xl:text-5xl"
                >
                    <span className="sr-only">Tjedni pregled za </span>
                    {week.rangeLabel}
                </Typography>
                {week.isCurrentWeek && (
                    <Typography
                        level="body1"
                        secondary
                        className="col-span-full max-w-xl text-pretty leading-relaxed sm:text-lg"
                    >
                        {week.entries.length
                            ? 'Pregled ćemo dopunjavati kako budemo objavljivali nove promjene.'
                            : 'Ovaj tjedan još nema novih objava. Ovdje ćeš ih pronaći čim ih objavimo.'}
                    </Typography>
                )}
                {topics.length > 0 && (
                    <nav
                        aria-label="Teme ovog tjedna"
                        className="col-span-full flex min-w-0 flex-wrap items-center gap-2"
                    >
                        {topics.slice(0, visibleCount)}
                        {topics.length > visibleCount && (
                            <details className="group min-w-0 open:w-full">
                                <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-full px-3 py-2 text-sm font-medium text-brand hover:bg-brand/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                                    <span className="group-open:hidden">
                                        Još {topics.length - visibleCount}
                                    </span>
                                    <span className="hidden group-open:inline">
                                        Manje tema
                                    </span>
                                    <Down
                                        aria-hidden
                                        className="size-4 group-open:rotate-180"
                                    />
                                </summary>
                                <div className="mt-2 hidden flex-wrap gap-2 group-open:flex">
                                    {topics.slice(visibleCount)}
                                </div>
                            </details>
                        )}
                    </nav>
                )}
            </div>
            <Image
                src={journal}
                alt=""
                preload
                unoptimized
                className="col-start-2 row-start-2 h-auto w-full justify-self-center sm:row-start-1 sm:max-w-64 lg:max-w-96"
            />
        </header>
    );
}
