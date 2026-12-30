import { adviceLabel } from '@gredice/js/advice';
import { resolveFaqSections, SectionsView } from '@gredice/ui/cms';
import type { Metadata } from 'next';
import { draftMode } from 'next/headers';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { sectionsComponentRegistry } from '../../components/shared/sectionsComponentRegistry';
import { PublicBreadcrumbs } from '../../components/shared/seo/PublicBreadcrumbs';
import { ServicePageHeader } from '../../components/shared/seo/ServicePageHeader';
import { getFaqData } from '../../lib/plants/getFaqData';
import { createCmsPageMetadata } from '../../lib/seo/cmsPageMetadata';
import { KnownPages } from '../../src/KnownPages';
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
import { companionPlantingSections } from './companionPlanting/sections';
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
    const normalizedSlug = normalizeCmsRouteSlug(slug);
    const page = await resolveCmsPage(normalizedSlug);
    if (!page) notFound();

    const isPublicCanonical =
        !page.noIndex &&
        (!page.canonicalPath || page.canonicalPath === `/${normalizedSlug}`) &&
        !(await draftMode()).isEnabled;

    const showZagrebService =
        isPublicCanonical && `/${normalizedSlug}` === KnownPages.DeliveryZagreb;
    const isCompanionPlanting =
        `/${normalizedSlug}` === KnownPages.CompanionPlanting;
    const showAdvice =
        isPublicCanonical &&
        (isCompanionPlanting || normalizedSlug === 'planovi-sadnje');

    const sections = parseCmsSectionData(page.content);
    const resolvedSections = sections.some(
        (section) =>
            typeof section.faqSlugs === 'string' && section.faqSlugs.trim(),
    )
        ? resolveFaqSections(sections, await getFaqData())
        : sections;

    return (
        <div>
            {showZagrebService && (
                <ServicePageHeader service="zagreb" label="Zagreb" />
            )}
            {showAdvice && (
                <PublicBreadcrumbs
                    items={[
                        { label: 'Naslovnica', href: KnownPages.Landing },
                        { label: adviceLabel, href: KnownPages.Advice },
                        { label: page.title },
                    ]}
                />
            )}
            <SectionsView
                sectionsData={resolvedSections}
                componentsRegistry={
                    isCompanionPlanting
                        ? companionPlantingSections
                        : sectionsComponentRegistry
                }
                renderMode={parseCmsPageRenderMode(page.renderMode)}
                renderMaxWidth={parseCmsPageRenderMaxWidth(page.renderMaxWidth)}
            />
            {showAdvice && (
                <Link
                    className="underline underline-offset-4"
                    href={KnownPages.Advice}
                >
                    {adviceLabel}
                </Link>
            )}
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
