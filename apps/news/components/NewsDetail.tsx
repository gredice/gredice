import { adviceTopic } from '@gredice/js/advice';
import {
    createPublicBreadcrumbStructuredData,
    type PublicBreadcrumbItems,
} from '@gredice/js/breadcrumbs';
import { getEntitiesFormatted } from '@gredice/storage';
import { Breadcrumbs } from '@gredice/ui/Breadcrumbs';
import {
    cmsImageObjectPosition,
    parseSectionData,
    resolveFaqSections,
    SectionsView,
    type SharedFaqEntry,
} from '@gredice/ui/cms';
import { PublicPagePaths } from '@gredice/ui/PublicChrome';
import { connection } from 'next/server';
import { deliveryGuideSections } from '../lib/deliveryGuide';
import type { NewsDetail as NewsDetailEntry } from '../lib/news';
import { formatNewsDate } from '../lib/news';
import { AdviceReading } from './AdviceReading';
import { DeliveryGuide } from './deliveryGuide/DeliveryGuide';
import { sectionsComponentRegistry } from './shared/sectionsComponentRegistry';

export async function NewsDetail({
    entry,
    viewTransitionName,
}: {
    entry: NewsDetailEntry;
    viewTransitionName?: string;
}) {
    const topic = adviceTopic({ ...entry, slug: entry.cmsSlug });
    const trail: PublicBreadcrumbItems = [
        { label: 'Naslovnica', href: PublicPagePaths.Landing },
        { label: 'Savjeti', href: PublicPagePaths.Advice },
        { label: entry.title },
    ];
    let sections = parseSectionData(entry.content);
    if (topic) {
        // Root-relative editorial links leave the News basePath. Next Link would prepend /novosti.
        sections = sections.map((section) => ({
            ...section,
            ctas: section.ctas?.map((cta) =>
                cta.href?.startsWith('/')
                    ? { ...cta, navigation: 'document' }
                    : cta,
            ),
        }));
    }
    if (
        sections.some(
            (section) =>
                typeof section.faqSlugs === 'string' && section.faqSlugs.trim(),
        )
    ) {
        // News is a separate deployment: articles with shared answers need
        // request-time rendering so FAQ edits do not wait for article ISR.
        await connection();
        sections = resolveFaqSections(
            sections,
            await getEntitiesFormatted<SharedFaqEntry>('faq'),
        );
    }
    const breadcrumbs = topic && (
        <>
            <script type="application/ld+json">
                {JSON.stringify(
                    createPublicBreadcrumbStructuredData(trail),
                ).replace(/</g, '\\u003c')}
            </script>
            <Breadcrumbs
                className="[&_li:has(a)]:shrink-0"
                items={trail.map(({ label, href }) =>
                    href
                        ? {
                              label: (
                                  <a
                                      className="truncate text-sm underline-offset-4 hover:underline"
                                      href={href}
                                  >
                                      {label}
                                  </a>
                              ),
                          }
                        : { label },
                )}
            />
        </>
    );
    const guide =
        entry.renderMode === 'container' &&
        entry.renderMaxWidth === 'lg' &&
        deliveryGuideSections(entry.cmsSlug, sections);
    if (guide && topic) {
        return (
            <article>
                <DeliveryGuide
                    entry={entry}
                    sections={guide}
                    viewTransitionName={viewTransitionName}
                >
                    {breadcrumbs}
                </DeliveryGuide>
                <AdviceReading
                    topic={topic}
                    tags={entry.tags}
                    className="max-w-[1280px] sm:px-4 lg:px-4"
                />
            </article>
        );
    }

    return (
        <article className="grid grid-cols-1 gap-8">
            <header
                className="news-card-view-transition mx-auto grid w-full min-w-0 max-w-4xl grid-cols-1 gap-4 px-4 pt-10 sm:px-6 lg:px-8"
                style={viewTransitionName ? { viewTransitionName } : undefined}
            >
                {breadcrumbs}
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase text-muted-foreground">
                    {entry.category ? <span>{entry.category}</span> : null}
                    {entry.publishedAt ? (
                        <span>{formatNewsDate(entry.publishedAt)}</span>
                    ) : null}
                </div>
                <h1 className="text-3xl font-bold leading-tight md:text-5xl">
                    {entry.title}
                </h1>
                {entry.excerpt ? (
                    <p className="max-w-3xl text-lg leading-8 text-muted-foreground">
                        {entry.excerpt}
                    </p>
                ) : null}
                {entry.tags.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                        {entry.tags.map((tag) => (
                            <span
                                key={tag}
                                className="rounded-sm bg-secondary px-2 py-1 text-xs font-medium text-secondary-foreground"
                            >
                                {tag}
                            </span>
                        ))}
                    </div>
                ) : null}
            </header>
            {entry.metaImageUrl ? (
                <div className="mx-auto flex w-full max-w-5xl justify-center px-4 sm:px-6 lg:px-8">
                    <div className="inline-flex max-w-full overflow-hidden rounded-md border bg-muted/20">
                        {/* biome-ignore lint/performance/noImgElement: CMS images are remote author content. */}
                        <img
                            alt={entry.title}
                            className="h-auto max-h-[520px] max-w-full object-contain"
                            src={entry.metaImageUrl}
                            style={{
                                objectPosition: cmsImageObjectPosition(
                                    entry.metaImagePoiX,
                                    entry.metaImagePoiY,
                                ),
                            }}
                        />
                    </div>
                </div>
            ) : null}
            <SectionsView
                componentsRegistry={sectionsComponentRegistry}
                renderMaxWidth={entry.renderMaxWidth}
                renderMode={entry.renderMode}
                sectionsData={sections}
            />
            {topic && <AdviceReading topic={topic} tags={entry.tags} />}
        </article>
    );
}
