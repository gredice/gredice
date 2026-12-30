import { slugify } from '@gredice/js/slug';
import { Container } from '@gredice/ui/Container';
import { CmsMediaImage } from '@gredice/ui/cms';
import { ArrowLeft, ArrowRight, CalendarDays } from '@gredice/ui/icons';
import { Markdown } from '@gredice/ui/Markdown';
import { Typography } from '@gredice/ui/Typography';
import Image from 'next/image';
import journal from '../assets/WeeklyJournal.webp';
import type { changelogArticle } from '../lib/changelogArticle';
import type { NewsDetail } from '../lib/news';
import { newsIllustration } from '../lib/newsArtwork';
import { changelogPublication } from '../lib/weeklyChangelog';
import { ChangelogArtwork } from './ChangelogArtwork';
import { ChangelogImage } from './ChangelogImage';
import { ChangelogTopicLink } from './ChangelogTopicLink';
import { NewsLink } from './NewsLink';

export function ChangelogDetail({
    entry,
    article,
    viewTransitionName,
}: {
    entry: NewsDetail;
    article: NonNullable<ReturnType<typeof changelogArticle>>;
    viewTransitionName: string;
}) {
    const { intro, lead, markdown } = article;
    const date = changelogPublication(entry.publishedAt);
    const topic = intro?.tagline || entry.category;
    const cover = entry.metaImageUrl;
    const filename = cover?.split(/[?#]/u)[0].split('/').at(-1) ?? '';
    const illustration = newsIllustration(entry.slug, filename);
    // Editorial posters repeat the headline and summary in the image.
    const useArtwork =
        !illustration && /-editorial(?:-v\d+)?\.png$/u.test(filename);
    const alt = intro?.assetAlt || entry.title;

    return (
        <Container className="grid grid-cols-1 gap-3 pt-3 pb-12 sm:gap-5 sm:pt-5">
            <NewsLink
                className="inline-flex min-h-11 w-fit items-center gap-2 rounded-md text-sm font-medium hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                href="/sto-je-novo"
            >
                <ArrowLeft aria-hidden className="size-4" />
                Što je novo?
            </NewsLink>
            <article className="mx-auto grid w-full min-w-0 grid-cols-1 items-start gap-6 sm:max-w-2xl sm:gap-8 lg:max-w-none lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-x-12 xl:gap-x-16">
                <header
                    className="news-card-view-transition grid min-w-0 grid-cols-1 gap-4 self-center"
                    style={{ viewTransitionName }}
                >
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm font-medium">
                        {date && (
                            <time
                                dateTime={entry.publishedAt}
                                className="inline-flex items-center gap-2 rounded-full border border-amber-300/70 bg-amber-100 px-3 py-1.5 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200"
                            >
                                <CalendarDays aria-hidden className="size-4" />
                                {date.label}
                            </time>
                        )}
                        {topic}
                    </div>
                    <Typography
                        level="h1"
                        id={slugify(entry.title)}
                        className="scroll-mt-24 text-3xl leading-tight text-balance [overflow-wrap:anywhere] sm:text-4xl xl:text-5xl"
                    >
                        {entry.title}
                    </Typography>
                    {lead && (
                        <Typography
                            level="body1"
                            secondary
                            className="max-w-prose text-lg text-pretty leading-relaxed"
                        >
                            {lead}
                        </Typography>
                    )}
                    {entry.tags.length > 0 && (
                        <nav
                            aria-label="Teme objave"
                            className="flex flex-wrap gap-2"
                        >
                            {entry.tags.map((tag) => (
                                <ChangelogTopicLink key={tag} tag={tag} />
                            ))}
                        </nav>
                    )}
                </header>
                {cover ? (
                    <div className="min-w-0 self-center">
                        <ChangelogImage
                            src={cover}
                            alt={alt}
                            preview={
                                illustration
                                    ? 'seasonal'
                                    : useArtwork
                                      ? 'topics'
                                      : 'original'
                            }
                        >
                            {illustration ? (
                                <Image
                                    src={illustration}
                                    alt=""
                                    preload
                                    unoptimized
                                    className="h-auto w-full"
                                />
                            ) : useArtwork ? (
                                <ChangelogArtwork entry={entry} />
                            ) : (
                                <CmsMediaImage
                                    src={cover}
                                    alt={alt}
                                    className="aspect-[auto_16/9] max-h-[28rem] w-full object-contain"
                                />
                            )}
                        </ChangelogImage>
                    </div>
                ) : (
                    <ChangelogArtwork entry={entry} />
                )}
                {markdown && (
                    <Markdown
                        size="md"
                        className="min-w-0 text-pretty leading-relaxed [overflow-wrap:anywhere] prose-p:my-4 prose-a:text-brand prose-a:underline-offset-4 prose-img:rounded-xl sm:text-lg [&>:first-child]:mt-0 [&>:last-child]:mb-0"
                    >
                        {markdown}
                    </Markdown>
                )}
                {date && (
                    <NewsLink
                        href={date.href}
                        className="group flex min-h-11 items-center gap-3 rounded-2xl border border-tertiary border-b-4 bg-card p-4 lg:col-start-2 transition-colors hover:border-brand/60 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring sm:gap-5 sm:p-5"
                    >
                        <Image
                            src={journal}
                            alt=""
                            unoptimized
                            className="h-auto w-16 shrink-0 sm:w-24"
                        />
                        <span className="grid min-w-0 gap-1">
                            <span className="font-medium text-brand">
                                Tjedni pregled
                            </span>
                            <span className="text-sm text-pretty sm:text-base">
                                {date.rangeLabel}
                            </span>
                        </span>
                        <ArrowRight
                            aria-hidden
                            className="ml-auto size-5 shrink-0 text-brand"
                        />
                    </NewsLink>
                )}
            </article>
        </Container>
    );
}
