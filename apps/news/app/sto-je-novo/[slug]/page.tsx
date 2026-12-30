import { parseSectionData } from '@gredice/ui/cms';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ChangelogDetail } from '../../../components/ChangelogDetail';
import { NewsDetail } from '../../../components/NewsDetail';
import { changelogArticle } from '../../../lib/changelogArticle';
import { getChangelogEntries, getChangelogEntry } from '../../../lib/news';
import { createNewsArticleMetadata } from '../../../lib/newsArticleMetadata';
import { getNewsArticleViewTransitionName } from '../../../lib/viewTransitions';

export const revalidate = 86_400;

export async function generateStaticParams() {
    const entries = await getChangelogEntries();
    return entries.map((entry) => ({ slug: entry.slug }));
}

export default async function ChangelogEntryPage({
    params,
}: {
    params: Promise<{ slug: string }>;
}) {
    const { slug } = await params;
    const entry = await getChangelogEntry(slug);
    if (!entry) {
        notFound();
    }

    const viewTransitionName = getNewsArticleViewTransitionName(
        'changelog',
        slug,
    );
    const article =
        entry.renderMode === 'container' &&
        changelogArticle(entry, parseSectionData(entry.content));
    if (article) {
        return (
            <ChangelogDetail
                entry={entry}
                article={article}
                viewTransitionName={viewTransitionName}
            />
        );
    }
    return <NewsDetail entry={entry} viewTransitionName={viewTransitionName} />;
}

export async function generateMetadata({
    params,
}: {
    params: Promise<{ slug: string }>;
}): Promise<Metadata> {
    const { slug } = await params;
    const entry = await getChangelogEntry(slug);
    if (!entry) {
        notFound();
    }
    return createNewsArticleMetadata(entry);
}
