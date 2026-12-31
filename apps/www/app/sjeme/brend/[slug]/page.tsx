import { decodeRouteParam } from '@gredice/js/uri';
import { GameGlobeIcon, GameLocationIcon } from '@gredice/ui/GameIcons';
import { ExternalLink } from '@gredice/ui/icons';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { DirectoryHeader } from '../../../../components/shared/DirectoryHeader';
import { PageFilterInput } from '../../../../components/shared/PageFilterInput';
import { PublicBreadcrumbs } from '../../../../components/shared/seo/PublicBreadcrumbs';
import { StructuredDataScript } from '../../../../components/shared/seo/StructuredDataScript';
import { getSeedBrandsData } from '../../../../lib/seeds/getSeedBrandsData';
import { getSeedsData } from '../../../../lib/seeds/getSeedsData';
import { KnownPages } from '../../../../src/KnownPages';
import { matchesPageAlias, toPageAlias } from '../../../../src/pageAliases';
import { BrandLogo } from '../../BrandLogo';
import { getSeedBrandLogoViewTransitionName } from '../../catalogueViewTransition';
import { SeedsGallery } from '../../SeedsGallery';
import {
    brandPageDescription,
    safeWebsiteUrl,
    seedPrimaryImageUrl,
} from '../../seedPresentation';

export const revalidate = 86400;

function stringParam(value: string | string[] | undefined) {
    return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

async function getBrand(slug: string) {
    const brands = await getSeedBrandsData();
    return brands.find(
        (brand) =>
            brand.slug === slug ||
            matchesPageAlias(brand.information.name, slug),
    );
}

async function getBrandPageData(slug: string) {
    const [brand, seeds] = await Promise.all([getBrand(slug), getSeedsData()]);
    if (!brand) {
        return null;
    }
    return {
        brand,
        seeds: seeds.filter((seed) => seed.information.brand.id === brand.id),
    };
}

export async function generateMetadata(
    props: PageProps<'/sjeme/brend/[slug]'>,
): Promise<Metadata> {
    const { slug: encodedSlug } = await props.params;
    const slug = decodeRouteParam(encodedSlug);
    const data = await getBrandPageData(slug);
    if (!data) {
        notFound();
    }

    const { brand, seeds } = data;
    const title = brand.information.name;
    const description = brandPageDescription(brand, seeds.length);
    const path = KnownPages.SeedBrand(brand.slug || brand.information.name);
    const image =
        brand.information.logo?.url ??
        (seeds[0] ? seedPrimaryImageUrl(seeds[0]) : undefined);

    return {
        title: `${title} sjeme`,
        description,
        alternates: {
            canonical: path,
        },
        openGraph: {
            type: 'website',
            locale: 'hr_HR',
            title: `${title} sjeme`,
            description,
            url: path,
            ...(image
                ? { images: [{ url: image, alt: `Brend ${title}` }] }
                : {}),
        },
        twitter: {
            card: image ? 'summary_large_image' : 'summary',
            title: `${title} sjeme`,
            description,
            ...(image ? { images: [image] } : {}),
        },
        robots: {
            index: true,
            follow: true,
        },
    };
}

export async function generateStaticParams() {
    const brands = await getSeedBrandsData();
    return brands.map((brand) => ({
        slug: brand.slug || toPageAlias(brand.information.name),
    }));
}

export default async function SeedBrandPage(
    props: PageProps<'/sjeme/brend/[slug]'>,
) {
    const [{ slug: encodedSlug }, searchParams] = await Promise.all([
        props.params,
        props.searchParams,
    ]);
    const slug = decodeRouteParam(encodedSlug);
    const search = stringParam(searchParams.pretraga);
    const data = await getBrandPageData(slug);
    if (!data) {
        notFound();
    }

    const { brand, seeds } = data;
    const website = safeWebsiteUrl(brand.information.website);
    const path = KnownPages.SeedBrand(brand.slug || brand.information.name);
    const canonicalUrl = `https://www.gredice.com${path}`;
    const description = brandPageDescription(brand, seeds.length);

    return (
        <div className="pb-12">
            <StructuredDataScript
                data={{
                    '@context': 'https://schema.org',
                    '@graph': [
                        {
                            '@type': 'WebPage',
                            '@id': `${canonicalUrl}#webpage`,
                            url: canonicalUrl,
                            name: `${brand.information.name} sjeme`,
                            description,
                            inLanguage: 'hr-HR',
                            mainEntity: { '@id': `${canonicalUrl}#brand` },
                        },
                        {
                            '@type': 'Brand',
                            '@id': `${canonicalUrl}#brand`,
                            name: brand.information.name,
                            url: canonicalUrl,
                            logo: brand.information.logo?.url,
                            ...(website ? { sameAs: [website] } : {}),
                        },
                        {
                            '@type': 'ItemList',
                            name: `Sjeme brenda ${brand.information.name}`,
                            numberOfItems: seeds.length,
                            itemListElement: seeds.map((seed, index) => ({
                                '@type': 'ListItem',
                                position: index + 1,
                                item: {
                                    '@type': 'Thing',
                                    '@id': `https://www.gredice.com${KnownPages.Seed(seed.slug || seed.information.name)}`,
                                    name: seed.information.name,
                                    url: `https://www.gredice.com${KnownPages.Seed(seed.slug || seed.information.name)}`,
                                    image: seedPrimaryImageUrl(seed),
                                },
                            })),
                        },
                    ],
                }}
            />
            <Stack spacing={6}>
                <PublicBreadcrumbs
                    items={[
                        { label: 'Sjeme', href: KnownPages.Seeds },
                        {
                            label: 'Brendovi sjemena',
                            href: KnownPages.SeedBrands,
                        },
                        { label: brand.information.name },
                    ]}
                />
                <DirectoryHeader
                    tagline="Brend sjemena"
                    visual={
                        <span
                            className="public-content-card-view-transition inline-flex size-full overflow-hidden rounded-2xl border border-tertiary bg-white"
                            style={{
                                viewTransitionName:
                                    getSeedBrandLogoViewTransitionName(
                                        brand.id,
                                    ),
                            }}
                        >
                            <BrandLogo
                                brand={brand}
                                width={192}
                                height={192}
                                className="p-1.5 sm:p-3"
                                preload
                            />
                        </span>
                    }
                    header={brand.information.name}
                    subHeader={
                        (brand.information.country || website) && (
                            <dl
                                aria-label="Osnovne informacije"
                                className="flex flex-wrap gap-x-6 gap-y-2 text-base"
                            >
                                {brand.information.country && (
                                    <div className="flex min-w-0 items-center gap-2">
                                        <dt>
                                            <GameLocationIcon aria-hidden />
                                            <span className="sr-only">
                                                Zemlja
                                            </span>
                                        </dt>
                                        <dd>{brand.information.country}</dd>
                                    </div>
                                )}
                                {website && (
                                    <div className="flex min-w-0 items-center gap-2">
                                        <dt>
                                            <GameGlobeIcon aria-hidden />
                                            <span className="sr-only">
                                                Web stranica
                                            </span>
                                        </dt>
                                        <dd className="min-w-0">
                                            <a
                                                href={website}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="flex items-center gap-1 underline underline-offset-4"
                                            >
                                                {new URL(website).hostname}
                                                <ExternalLink
                                                    aria-hidden
                                                    className="size-4 shrink-0"
                                                />
                                            </a>
                                        </dd>
                                    </div>
                                )}
                            </dl>
                        )
                    }
                >
                    <Suspense>
                        <PageFilterInput
                            searchParamName="pretraga"
                            fieldName="brand-seed-search"
                            initialValue={search}
                            placeholder="Pretraži sjeme brenda..."
                            className="[&>div]:bg-card"
                        />
                    </Suspense>
                </DirectoryHeader>
                <section aria-labelledby="sjeme-brenda">
                    <Typography
                        level="h2"
                        id="sjeme-brenda"
                        className="sr-only"
                    >
                        Sjeme brenda {brand.information.name}
                    </Typography>
                    <Suspense>
                        <SeedsGallery seeds={seeds} initialSearch={search} />
                    </Suspense>
                </section>
            </Stack>
        </div>
    );
}
