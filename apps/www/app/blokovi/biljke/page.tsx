import { orderBy } from '@gredice/js/arrays';
import { GameSeedlingIcon } from '@gredice/ui/GameIcons';
import { Stack } from '@gredice/ui/Stack';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DirectoryHeader } from '../../../components/shared/DirectoryHeader';
import { PageFilterInputNoSSR } from '../../../components/shared/PageFilterInputNoSSR';
import { PublicBreadcrumbs } from '../../../components/shared/seo/PublicBreadcrumbs';
import { getPlantsData } from '../../../lib/plants/getPlantsData';
import { createPublicMetadata } from '../../../lib/seo/publicMetadata';
import { KnownPages } from '../../../src/KnownPages';
import { compareCataloguePlantNames } from '../../biljke/plantCatalogue';
import { PlantBlockGallery } from '../PlantBlockGallery';

const pageCategory = '3D prikaz biljaka';

export const revalidate = 86400;

export const metadata: Metadata = createPublicMetadata({
    title: 'Biljke - 3D prikaz',
    description: 'Pregledaj kako biljke rastu u 3D prikazu.',
    path: KnownPages.BlockPlants,
    category: pageCategory,
});

export default async function BlockPlantsPage() {
    const plants = await getPlantsData();
    return (
        <Stack spacing={6} className="pb-12">
            <PublicBreadcrumbs
                items={[
                    { label: 'Blokovi', href: KnownPages.Blocks },
                    { label: 'Biljke' },
                ]}
            />
            <DirectoryHeader
                visual={<GameSeedlingIcon aria-hidden className="size-full" />}
                tagline={pageCategory}
                header="Biljke"
                subHeader="Odaberi biljku i istraži njezine faze rasta u 3D prikazu."
            >
                <Suspense>
                    <PageFilterInputNoSSR
                        searchParamName="pretraga"
                        placeholder="Pretraži biljke..."
                        fieldName="plant-search"
                        className="w-full [&>div]:bg-card"
                    />
                </Suspense>
            </DirectoryHeader>
            <Suspense>
                <PlantBlockGallery
                    plants={orderBy(plants, compareCataloguePlantNames)}
                />
            </Suspense>
        </Stack>
    );
}
