import { orderBy } from '@gredice/js/arrays';
import { Button } from '@gredice/ui/Button';
import {
    GameBlocksIcon,
    GamePawIcon,
    GameSeedlingIcon,
} from '@gredice/ui/GameIcons';
import { Stack } from '@gredice/ui/Stack';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DirectoryHeader } from '../../components/shared/DirectoryHeader';
import { PageFilterInputNoSSR } from '../../components/shared/PageFilterInputNoSSR';
import { PublicBreadcrumbs } from '../../components/shared/seo/PublicBreadcrumbs';
import { getBlocksData } from '../../lib/blocks/getBlocksData';
import { compareCatalogueLabels } from '../../lib/catalogueOrder';
import { getPlantsData } from '../../lib/plants/getPlantsData';
import { createPublicMetadata } from '../../lib/seo/publicMetadata';
import { KnownPages } from '../../src/KnownPages';
import { compareCataloguePlantNames } from '../biljke/plantCatalogue';
import { BlockPlantGalleries } from './BlockPlantGalleries';

const pageCategory = '3D vrt';

export const revalidate = 86400;
export const metadata: Metadata = createPublicMetadata({
    title: 'Blokovi',
    description: 'Pregledaj sve blokove koje možeš koristiti u svom vrtu.',
    path: KnownPages.Blocks,
    category: pageCategory,
});

export default async function BlocksPage() {
    const [blocks, plants] = await Promise.all([
        getBlocksData(),
        getPlantsData(),
    ]);
    return (
        <Stack spacing={6} className="pb-12">
            <PublicBreadcrumbs
                items={[
                    { label: 'Naslovnica', href: KnownPages.Landing },
                    { label: 'Blokovi' },
                ]}
            />
            <DirectoryHeader
                visual={<GameBlocksIcon aria-hidden className="size-full" />}
                tagline={pageCategory}
                header="Blokovi"
                subHeader="Odaberi ukrase za svoj vrt, upoznaj ljubimce i pogledaj kako rastu biljke u 3D prikazu."
            >
                <div className="grid gap-3">
                    <div className="flex flex-wrap gap-2">
                        <Button
                            size="sm"
                            variant="outlined"
                            href={KnownPages.BlockPlants}
                            startDecorator={
                                <GameSeedlingIcon
                                    aria-hidden
                                    className="size-5"
                                />
                            }
                        >
                            Biljke u 3D
                        </Button>
                        <Button
                            size="sm"
                            variant="outlined"
                            href={KnownPages.BlockPets}
                            startDecorator={
                                <GamePawIcon aria-hidden className="size-5" />
                            }
                        >
                            Ljubimci
                        </Button>
                    </div>
                    <Suspense>
                        <PageFilterInputNoSSR
                            searchParamName="pretraga"
                            placeholder="Pretraži vrt..."
                            fieldName="block-search"
                            className="w-full [&>div]:bg-card"
                        />
                    </Suspense>
                </div>
            </DirectoryHeader>
            <Suspense>
                <BlockPlantGalleries
                    blocks={orderBy(blocks, compareCatalogueLabels)}
                    plants={orderBy(plants, compareCataloguePlantNames)}
                />
            </Suspense>
        </Stack>
    );
}
