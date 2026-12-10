import { resolveFaqSections, SectionsView } from '@gredice/ui/cms';
import type { Metadata } from 'next';
import { draftMode } from 'next/headers';
import { notFound } from 'next/navigation';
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

export default async function CmsPublishedPageRoute({
    params,
}: {
    params: Promise<{ slug: string[] }>;
}) {
    const { slug } = await params;
    const normalizedSlug = normalizeCmsRouteSlug(slug);

    if (!normalizedSlug || hasReservedFirstSegment(normalizedSlug)) {
        notFound();
    }

    const { isEnabled } = await draftMode();
    const previewSecret = isEnabled ? await cmsPagePreviewSecret() : null;
    const sourcePage = getSourceCmsPageBySlug(normalizedSlug);

    const response = await fetchCmsDirectoryPage({
        normalizedSlug,
        previewSecret: isEnabled ? previewSecret : null,
        suppressFetchError: Boolean(sourcePage),
    });

    let page: CmsRoutePage;
    if (response?.status === 200) {
        page = await response.json();
    } else if (sourcePage) {
        page = sourcePage;
    } else {
        notFound();
    }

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
    const normalizedSlug = normalizeCmsRouteSlug(slug);
    if (!normalizedSlug || hasReservedFirstSegment(normalizedSlug)) {
        return {};
    }

    const sourcePage = getSourceCmsPageBySlug(normalizedSlug);
    const { isEnabled } = await draftMode();
    const previewSecret = isEnabled ? await cmsPagePreviewSecret() : null;
    const response = await fetchCmsDirectoryPage({
        normalizedSlug,
        previewSecret,
        suppressFetchError: Boolean(sourcePage),
    });

    let page: CmsRoutePage;
    if (response?.status === 200) {
        page = await response.json();
    } else if (sourcePage) {
        page = sourcePage;
    } else {
        return {};
    }
    return createCmsPageMetadata(page);
}
