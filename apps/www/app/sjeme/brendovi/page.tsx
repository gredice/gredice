import { GameMarketStallIcon, GameSeedPacketIcon } from '@gredice/ui/GameIcons';
import { NavigatingButton } from '@gredice/ui/NavigatingButton';
import { Stack } from '@gredice/ui/Stack';
import type { Metadata } from 'next';
import { DirectoryHeader } from '../../../components/shared/DirectoryHeader';
import { PublicBreadcrumbs } from '../../../components/shared/seo/PublicBreadcrumbs';
import { StructuredDataScript } from '../../../components/shared/seo/StructuredDataScript';
import { getSeedBrandsData } from '../../../lib/seeds/getSeedBrandsData';
import { getSeedsData } from '../../../lib/seeds/getSeedsData';
import { createPublicMetadata } from '../../../lib/seo/publicMetadata';
import { KnownPages } from '../../../src/KnownPages';
import { SeedBrandsGallery } from './SeedBrandsGallery';

const pageTitle = 'Brendovi sjemena';
const pageDescription =
    'Pregledaj brendove sjemena u Gredice katalogu i otvori njihove osnovne podatke te popis evidentiranih pakiranja sjemena.';
const pageCategory = 'Katalog sjemena';

export const revalidate = 86400;

export const metadata: Metadata = createPublicMetadata({
    title: pageTitle,
    description: pageDescription,
    path: KnownPages.SeedBrands,
    category: pageCategory,
    robots: {
        index: true,
        follow: true,
    },
});

export default async function SeedBrandsPage() {
    const [brands, seeds] = await Promise.all([
        getSeedBrandsData(),
        getSeedsData(),
    ]);
    const orderedBrands = brands.toSorted((left, right) =>
        left.information.name.localeCompare(right.information.name, 'hr-HR'),
    );
    const canonicalUrl = `https://www.gredice.com${KnownPages.SeedBrands}`;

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
                            mainEntity: { '@id': `${canonicalUrl}#brands` },
                        },
                        {
                            '@type': 'ItemList',
                            '@id': `${canonicalUrl}#brands`,
                            name: pageTitle,
                            numberOfItems: orderedBrands.length,
                            itemListElement: orderedBrands.map(
                                (brand, index) => ({
                                    '@type': 'ListItem',
                                    position: index + 1,
                                    item: {
                                        '@type': 'Brand',
                                        name: brand.information.name,
                                        url: `https://www.gredice.com${KnownPages.SeedBrand(brand.slug || brand.information.name)}`,
                                        logo: brand.information.logo?.url,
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
                    { label: 'Sjeme', href: KnownPages.Seeds },
                    { label: pageTitle },
                ]}
            />
            <DirectoryHeader
                visual={
                    <GameMarketStallIcon aria-hidden className="size-full" />
                }
                tagline={pageCategory}
                header={pageTitle}
                subHeader="Odaberi brend i pregledaj njegova pakiranja sjemena, sorte i cijene."
            >
                <NavigatingButton
                    href={KnownPages.Seeds}
                    variant="outlined"
                    className="w-full @xl/directory:w-fit @5xl/directory:ml-auto"
                    startDecorator={<GameSeedPacketIcon aria-hidden />}
                >
                    Sva sjemena
                </NavigatingButton>
            </DirectoryHeader>
            <SeedBrandsGallery brands={brands} seeds={seeds} />
        </Stack>
    );
}
