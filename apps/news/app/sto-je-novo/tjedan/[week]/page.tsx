import { Container } from '@gredice/ui/Container';
import { ArrowLeft, ArrowRight } from '@gredice/ui/icons';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { NewsLink } from '../../../../components/NewsLink';
import { WeeklyChangelogCard } from '../../../../components/WeeklyChangelogCard';
import { WeeklyReviewHeader } from '../../../../components/WeeklyReviewHeader';
import { WeeklyUpdateCard } from '../../../../components/WeeklyUpdateCard';
import { getDailyChangelogEntries } from '../../../../lib/news';
import {
    buildChangelogWeeks,
    changelogWeekCanonicalUrl,
    changelogWeekImageUrl,
    groupChangelogDays,
} from '../../../../lib/weeklyChangelog';

export const revalidate = 86_400;

const getWeek = cache(async (weekKey: string) => {
    const weeks = buildChangelogWeeks(await getDailyChangelogEntries());
    const index = weeks.findIndex((week) => week.weekKey === weekKey);
    if (index < 0) notFound();

    // Follow published reviews across gaps in the calendar.
    const newer = weeks[index - 1];
    return {
        week: weeks[index],
        older: weeks[index + 1],
        newer: newer?.entries.length ? newer : undefined,
    };
});

export async function generateStaticParams() {
    const entries = await getDailyChangelogEntries();
    return buildChangelogWeeks(entries).map((week) => ({
        week: week.weekKey,
    }));
}

export async function generateMetadata({
    params,
}: {
    params: Promise<{ week: string }>;
}): Promise<Metadata> {
    const { week: weekKey } = await params;
    const { week } = await getWeek(weekKey);

    const canonicalUrl = changelogWeekCanonicalUrl(week);
    const imageUrl = changelogWeekImageUrl(week);
    const title = week.isCurrentWeek
        ? 'Ovaj tjedan u Gredicama — još novosti stiže'
        : `Tjedni pregled: ${week.rangeLabel}`;

    return {
        title,
        description: week.description,
        alternates: {
            canonical: canonicalUrl,
        },
        openGraph: {
            title,
            description: week.description,
            images: [
                {
                    alt: week.imageAlt,
                    height: 630,
                    type: 'image/png',
                    url: imageUrl,
                    width: 1200,
                },
            ],
            locale: 'hr_HR',
            siteName: 'Gredice',
            type: 'website',
            url: canonicalUrl,
        },
        twitter: {
            card: 'summary_large_image',
            title,
            description: week.description,
            images: [
                {
                    alt: week.imageAlt,
                    url: imageUrl,
                },
            ],
        },
    };
}

export default async function WeeklyChangelogPage({
    params,
}: {
    params: Promise<{ week: string }>;
}) {
    const { week: weekKey } = await params;
    const { week, older, newer } = await getWeek(weekKey);
    const days = groupChangelogDays(week.entries);

    return (
        <Container className="grid grid-cols-1 gap-3 pt-3 pb-12 sm:gap-5 sm:pt-5">
            <NewsLink
                className="inline-flex min-h-11 w-fit items-center gap-2 rounded-md text-sm font-medium hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                href="/sto-je-novo"
            >
                <ArrowLeft aria-hidden className="size-4" />
                Svi tjedni pregledi
            </NewsLink>
            <article className="grid grid-cols-1 gap-6 sm:gap-9">
                <WeeklyReviewHeader week={week} />
                {days.map(({ day, label, entries }) => (
                    <section key={day} className="grid min-w-0 gap-4 sm:gap-5">
                        <Typography
                            level="h2"
                            className="text-xl first-letter:uppercase sm:text-2xl"
                        >
                            <time dateTime={day}>{label}</time>
                        </Typography>
                        <ol className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:gap-6">
                            {entries.map((entry, index) => (
                                <li
                                    key={entry.id}
                                    className={cx(
                                        'min-w-0',
                                        index % 2 === 0 &&
                                            index === entries.length - 1 &&
                                            'lg:col-span-2',
                                    )}
                                >
                                    <WeeklyUpdateCard
                                        entry={entry}
                                        featured={week.entries.length === 1}
                                        eager={entry === week.entries[0]}
                                    />
                                </li>
                            ))}
                        </ol>
                    </section>
                ))}
                {!days.length && older && (
                    <section className="grid grid-cols-1 gap-4 sm:gap-5">
                        <Typography level="h2" className="text-xl sm:text-2xl">
                            Posljednji tjedni pregled
                        </Typography>
                        <div className="grid grid-cols-1 md:grid-cols-2">
                            <WeeklyChangelogCard
                                week={older}
                                highlight={older.entries[0]}
                                featured
                                fullWidth
                                eager
                            />
                        </div>
                    </section>
                )}
            </article>
            {days.length > 0 && (older || newer) && (
                <nav
                    aria-label="Ostali tjedni pregledi"
                    className="mt-4 flex flex-wrap justify-between gap-3 border-t pt-4 sm:mt-6"
                >
                    {older && (
                        <NewsLink
                            href={older.href}
                            className="flex min-h-11 items-center gap-3 rounded-md py-2 hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        >
                            <ArrowLeft
                                aria-hidden
                                className="size-5 shrink-0"
                            />
                            <span className="grid gap-1">
                                <span className="font-medium text-brand">
                                    Stariji pregled
                                </span>
                                <span className="text-sm">
                                    {older.rangeLabel}
                                </span>
                            </span>
                        </NewsLink>
                    )}
                    {newer && (
                        <NewsLink
                            href={newer.href}
                            className="ml-auto flex min-h-11 items-center gap-3 rounded-md py-2 text-right hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        >
                            <span className="grid gap-1">
                                <span className="font-medium text-brand">
                                    Noviji pregled
                                </span>
                                <span className="text-sm">
                                    {newer.rangeLabel}
                                </span>
                            </span>
                            <ArrowRight
                                aria-hidden
                                className="size-5 shrink-0"
                            />
                        </NewsLink>
                    )}
                </nav>
            )}
        </Container>
    );
}
