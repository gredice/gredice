import { CmsOgImage, cmsOgImageSize } from '@gredice/ui/cms';
import { unstable_cache } from 'next/cache';
import { ImageResponse } from 'next/og';
import {
    type CmsRoutePage,
    fetchCmsDirectoryPage,
} from '../../../../[...slug]/cmsPageData';
import {
    hasReservedFirstSegment,
    normalizeCmsRouteSlug,
} from '../../../../[...slug]/cmsPageRouteUtils';
import { getSourceCmsPageBySlug } from '../../../../[...slug]/sourceCmsPages';

export const dynamic = 'force-dynamic';

function pageOgKind(contentKind: string | null | undefined) {
    if (contentKind === 'blog' || contentKind === 'changelog') {
        return contentKind;
    }

    return 'page';
}

async function resolveCmsOgPage(normalizedSlug: string) {
    const sourcePage = getSourceCmsPageBySlug(normalizedSlug);
    const response = await fetchCmsDirectoryPage({
        normalizedSlug,
        suppressFetchError: Boolean(sourcePage),
    });

    if (response?.status === 200) {
        const page: CmsRoutePage = await response.json();
        return page;
    }

    return sourcePage;
}

// Key derived pixels by the published card contents. A changed or removed page
// selects a new card immediately while repeated social previews reuse rendering.
const renderCard = unstable_cache(
    async (
        props: Parameters<typeof CmsOgImage>[0],
        _pageUpdatedAt?: string | null,
    ) => {
        const image = new ImageResponse(
            <CmsOgImage {...props} />,
            cmsOgImageSize,
        );
        return Buffer.from(await image.arrayBuffer()).toString('base64');
    },
    // Bump when CmsOgImage, its dimensions or bundled assets change.
    ['cms-og-card-v2'],
    { revalidate: 86400 },
);

export async function GET(
    _request: Request,
    {
        params,
    }: {
        params: Promise<{ slug: string[] }>;
    },
) {
    const { slug } = await params;
    const normalizedSlug = normalizeCmsRouteSlug(slug);
    const page =
        normalizedSlug && !hasReservedFirstSegment(normalizedSlug)
            ? await resolveCmsOgPage(normalizedSlug)
            : null;

    const rendered = await renderCard(
        {
            imageUrl: page?.metaImageUrl,
            kind: pageOgKind(page?.contentKind),
            pointOfInterestX: page?.metaImagePoiX,
            pointOfInterestY: page?.metaImagePoiY,
            tags: page?.tags ?? [],
            title: page?.title ?? 'Gredice',
        },
        page?.updatedAt,
    );
    return new Response(Buffer.from(rendered, 'base64'), {
        headers: {
            'Content-Type': 'image/png',
            'Cache-Control': 'public, max-age=0, must-revalidate',
        },
    });
}
