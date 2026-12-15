import 'server-only';
import {
    type CmsNewsContentKind,
    type CmsPageContentDocument,
    cmsPagePublicPath,
    type getPublishedCmsNewsPageBySlug,
    type getPublishedCmsNewsSourcePages,
    parseCmsPageContent,
} from '@gredice/storage';

type NewsCard = Awaited<
    ReturnType<typeof getPublishedCmsNewsSourcePages>
>[number];
type NewsArticle = NonNullable<
    Awaited<ReturnType<typeof getPublishedCmsNewsPageBySlug>>
>;
type Published<T> = T & {
    contentKind: CmsNewsContentKind;
    publishedAt: Date;
};

const blogSlugPrefix = 'novosti/';
const changelogSlugPrefix = 'novosti/sto-je-novo/';

function newsEntrySlug(page: NewsCard) {
    if (page.contentKind === 'changelog') {
        return page.slug.startsWith(changelogSlugPrefix)
            ? page.slug.slice(changelogSlugPrefix.length)
            : page.slug;
    }

    return page.slug.startsWith(blogSlugPrefix)
        ? page.slug.slice(blogSlugPrefix.length)
        : page.slug;
}

function textExcerpt(value: string | undefined) {
    const normalized = value?.replace(/\s+/g, ' ').trim();
    if (!normalized) {
        return null;
    }

    return normalized.length > 180
        ? `${normalized.slice(0, 177).trimEnd()}...`
        : normalized;
}

function sectionExcerpt(section: Record<string, unknown>) {
    const description =
        typeof section.description === 'string' ? section.description : null;
    if (description) {
        return description;
    }

    const markdown =
        typeof section.markdown === 'string' ? section.markdown : null;
    if (markdown) {
        return markdown
            .replace(/^#{1,6}\s+/gm, '')
            .replace(/!\[[^\]]*]\([^)]+\)/g, '')
            .replace(/\[[^\]]+]\([^)]+\)/g, (match) =>
                match.replace(/^\[|\]\([^)]+\)$/g, ''),
            );
    }

    return null;
}

function pageExcerpt(page: NewsCard) {
    if (page.metaDescription) {
        return textExcerpt(page.metaDescription);
    }

    try {
        const content = parseCmsPageContent(page.content);
        for (const section of content.sections) {
            const excerpt = textExcerpt(sectionExcerpt(section) ?? undefined);
            if (excerpt) {
                return excerpt;
            }
        }
    } catch {
        return null;
    }

    return null;
}

function pageContent(page: NewsArticle): CmsPageContentDocument {
    try {
        return parseCmsPageContent(page.content);
    } catch {
        return {
            renderMode: 'container',
            renderMaxWidth: 'lg',
            sections: [],
        };
    }
}

function newsCard(page: Published<NewsCard>) {
    return {
        id: page.id,
        contentKind: page.contentKind,
        slug: newsEntrySlug(page),
        title: page.title,
        excerpt: pageExcerpt(page),
        category: page.category,
        tags: page.tags,
        publishedAt: page.publishedAt.toISOString(),
        metaImageUrl: page.metaImageUrl,
        metaImagePoiX: page.metaImagePoiX,
        metaImagePoiY: page.metaImagePoiY,
    };
}

function newsPageSummary(page: Published<NewsArticle>) {
    return {
        ...newsCard(page),
        cmsSlug: page.slug,
        path: cmsPagePublicPath(page),
        updatedAt: page.updatedAt.toISOString(),
        metaTitle: page.metaTitle,
        metaDescription: page.metaDescription,
        seoImageUrl: page.seoImageUrl,
        canonicalPath: page.canonicalPath,
        noIndex: page.noIndex,
    };
}

export function newsPageSourceEntry(page: Published<NewsArticle>) {
    const content = pageContent(page);
    return {
        summary: newsPageSummary(page),
        content: content.sections,
        renderMode: content.renderMode,
        renderMaxWidth: content.renderMaxWidth,
    };
}

export type NewsPageSourceEntry = ReturnType<typeof newsPageSourceEntry>;

export function newsPageDetail(entry: NewsPageSourceEntry) {
    return {
        ...entry.summary,
        content: entry.content,
        renderMode: entry.renderMode,
        renderMaxWidth: entry.renderMaxWidth,
    };
}

export function isPublishedNewsPage<T extends NewsCard>(
    page: T,
    contentKind: CmsNewsContentKind,
): page is Published<T> {
    return (
        page.contentKind === contentKind &&
        // Audit callers can also pass complete CMS rows.
        (!('state' in page) || page.state === 'published') &&
        (!('isDeleted' in page) || page.isDeleted === false) &&
        page.publishedAt !== null &&
        page.publishedAt.getTime() <= Date.now()
    );
}

function publishedNewsPages<T extends NewsCard>(pages: T[]) {
    return pages.filter(
        (page) =>
            isPublishedNewsPage(page, 'blog') ||
            isPublishedNewsPage(page, 'changelog'),
    );
}

export function buildPublishedNewsSourceEntries(pages: NewsArticle[]) {
    return publishedNewsPages(pages).map(newsPageSourceEntry);
}

/** Card and taxonomy data only; article metadata/content is read per slug. */
export function buildPublishedNewsSummaries(pages: NewsCard[]) {
    return publishedNewsPages(pages).map(newsCard);
}
