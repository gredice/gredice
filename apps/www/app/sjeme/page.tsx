import { GameMarketStallIcon, GameSeedPacketIcon } from '@gredice/ui/GameIcons';
import { NavigatingButton } from '@gredice/ui/NavigatingButton';
import { Stack } from '@gredice/ui/Stack';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DirectoryHeader } from '../../components/shared/DirectoryHeader';
import { PageFilterInput } from '../../components/shared/PageFilterInput';
import { PublicBreadcrumbs } from '../../components/shared/seo/PublicBreadcrumbs';
import { StructuredDataScript } from '../../components/shared/seo/StructuredDataScript';
import { getSeedsData } from '../../lib/seeds/getSeedsData';
import { createPublicMetadata } from '../../lib/seo/publicMetadata';
import { KnownPages } from '../../src/KnownPages';
import { SeedsGallery } from './SeedsGallery';
import { seedPrimaryImageUrl } from './seedPresentation';

const pageTitle = 'Sjeme';
const pageDescription =
    'Pregledaj sva evidentirana pakiranja sjemena i pretraži ih prema nazivu, biljci, sorti, brendu, podrijetlu ili barkodu.';
const pageCategory = 'Katalog sjemena';

export const revalidate = 86400;

export const metadata: Metadata = createPublicMetadata({
    title: pageTitle,
    description: pageDescription,
    path: KnownPages.Seeds,
    category: pageCategory,
    robots: {
        index: true,
        follow: true,
    },
});

function stringParam(value: string | string[] | undefined) {
    return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

export default async function SeedsPage({ searchParams }: PageProps<'/sjeme'>) {
    const params = await searchParams;
    const search = stringParam(params.pretraga);
    const seeds = await getSeedsData();
    const orderedSeeds = seeds.toSorted((left, right) =>
        left.information.name.localeCompare(right.information.name, 'hr-HR'),
    );
    const canonicalUrl = `https://www.gredice.com${KnownPages.Seeds}`;

    return (
        <Stack spacing={6} className="pb-12">
            <StructuredDataScript
                data={{
                    '@context': 'https://schema.org',
                    '@graph': [
                        {
                            '@type': 'CollectionPage',
                            '@id': `${canonicalUrl}#webpage`,
                            url: canonicalUrl,
                            name: pageTitle,
                            description: pageDescription,
                            inLanguage: 'hr-HR',
                            mainEntity: { '@id': `${canonicalUrl}#catalogue` },
                        },
                        {
                            '@type': 'ItemList',
                            '@id': `${canonicalUrl}#catalogue`,
                            name: 'Katalog sjemena',
                            numberOfItems: orderedSeeds.length,
                            itemListElement: orderedSeeds.map(
                                (seed, index) => ({
                                    '@type': 'ListItem',
                                    position: index + 1,
                                    item: {
                                        '@type': 'Thing',
                                        '@id': `https://www.gredice.com${KnownPages.Seed(seed.slug || seed.information.name)}`,
                                        name: seed.information.name,
                                        url: `https://www.gredice.com${KnownPages.Seed(seed.slug || seed.information.name)}`,
                                        image: seedPrimaryImageUrl(seed),
                                    },
                                }),
                            ),
                        },
                    ],
                }}
            />
            <PublicBreadcrumbs
                items={[
                    { label: 'Naslovnica', href: KnownPages.Landing },
                    { label: pageTitle },
                ]}
            />
            <DirectoryHeader
                visual={
                    <GameSeedPacketIcon aria-hidden className="size-full" />
                }
                tagline={pageCategory}
                header={pageTitle}
                subHeader="Pronađi pakiranje po nazivu, biljci, sorti, brendu, podrijetlu ili barkodu."
            >
                <div className="flex w-full flex-col gap-3 @xl/directory:flex-row @5xl/directory:flex-col @5xl/directory:items-end">
                    <Suspense>
                        <PageFilterInput
                            searchParamName="pretraga"
                            fieldName="seed-search"
                            initialValue={search}
                            placeholder="Pretraži sjeme..."
                            className="w-full [&>div]:bg-card"
                        />
                    </Suspense>
                    <NavigatingButton
                        href={KnownPages.SeedBrands}
                        variant="outlined"
                        startDecorator={<GameMarketStallIcon aria-hidden />}
                    >
                        Brendovi sjemena
                    </NavigatingButton>
                </div>
            </DirectoryHeader>
            <Suspense>
                <SeedsGallery seeds={seeds} initialSearch={search} />
            </Suspense>
        </Stack>
    );
}
