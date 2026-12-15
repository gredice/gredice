import { resolveFaqSections, SectionsView } from '@gredice/ui/cms';
import type { Metadata } from 'next';
import { draftMode } from 'next/headers';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { sectionsComponentRegistry } from '../../components/shared/sectionsComponentRegistry';
import { getFaqData } from '../../lib/plants/getFaqData';
import { createCmsPageMetadata } from '../../lib/seo/cmsPageMetadata';
import {
    type CmsRoutePage,
    cmsPagePreviewSecret,
    fetchCmsDirectoryPage,
} from './cmsPageData';
import {
    hasReservedFirstSegment,
    normalizeCmsRouteSlug,
    parseCmsPageRenderMaxWidth,
    parseCmsPageRenderMode,
    parseCmsSectionData,
} from './cmsPageRouteUtils';
import { getSourceCmsPageBySlug } from './sourceCmsPages';

export const dynamic = 'force-dynamic';

// Share the resolved page between metadata and rendering for this request only.
const resolveCmsPage = cache(
    async (normalizedSlug: string): Promise<CmsRoutePage | null> => {
        if (!normalizedSlug || hasReservedFirstSegment(normalizedSlug)) {
            return null;
        }

        const { isEnabled } = await draftMode();
        const sourcePage = getSourceCmsPageBySlug(normalizedSlug);
        const response = await fetchCmsDirectoryPage({
            normalizedSlug,
            previewSecret: isEnabled ? await cmsPagePreviewSecret() : null,
            suppressFetchError: Boolean(sourcePage),
        });

        if (response?.status === 200) {
            return response.json();
        }
        if (sourcePage || response?.status === 404) return sourcePage;
        throw new Error(
            `CMS page lookup failed (${response?.status ?? 'network error'}).`,
        );
    },
);

export default async function CmsPublishedPageRoute({
    params,
}: {
    params: Promise<{ slug: string[] }>;
}) {
    const { slug } = await params;
    const page = await resolveCmsPage(normalizeCmsRouteSlug(slug));
    if (!page) notFound();

    const sections = parseCmsSectionData(page.content);
    const resolvedSections = sections.some(
        (section) =>
            typeof section.faqSlugs === 'string' && section.faqSlugs.trim(),
    )
        ? resolveFaqSections(sections, await getFaqData())
        : sections;

    return (
        <div>
            <SectionsView
                sectionsData={resolvedSections}
                componentsRegistry={sectionsComponentRegistry}
                renderMode={parseCmsPageRenderMode(page.renderMode)}
                renderMaxWidth={parseCmsPageRenderMaxWidth(page.renderMaxWidth)}
            />
        </div>
    );
}

export async function generateMetadata({
    params,
}: {
    params: Promise<{ slug: string[] }>;
}): Promise<Metadata> {
    const { slug } = await params;
    const page = await resolveCmsPage(normalizeCmsRouteSlug(slug));
    return page ? createCmsPageMetadata(page) : {};
}
