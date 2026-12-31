import { GameGardenIcon } from '@gredice/ui/GameIcons';
import { Stack } from '@gredice/ui/Stack';
import type { Metadata } from 'next';
import { RelatedFaq } from '../../components/faq/RelatedFaq';
import { DirectoryHeader } from '../../components/shared/DirectoryHeader';
import { PublicEmptyState } from '../../components/shared/placeholders/PublicEmptyState';
import { createPublicMetadata } from '../../lib/seo/publicMetadata';
import { KnownPages } from '../../src/KnownPages';
import { PublicGardenCard } from './PublicGardenCard';
import { PublicGardenPreviewBackfill } from './PublicGardenPreviewBackfill';
import { getPublicGardensForWww } from './publicGardenData';
import { formatGardenNumber } from './publicGardenFormatting';

const pageDescription =
    'Zaviri u vrtove koje su vrtlari podijelili i pogledaj njihove biljke, gredice i planirane radnje.';
const pageCategory = 'Javni vrtovi';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = createPublicMetadata({
    title: 'Vrtovi',
    description: pageDescription,
    path: KnownPages.PublicGardens,
    category: pageCategory,
});

export default async function PublicGardensPage() {
    const gardens = await getPublicGardensForWww();
    const publicGardenIds = gardens.items.map((garden) => garden.id);
    const plantCount = gardens.items.reduce(
        (total, garden) => total + garden.activePlantCount,
        0,
    );

    return (
        <Stack spacing={6} className="pt-4 pb-12 sm:pt-8">
            {publicGardenIds.length > 0 ? (
                <PublicGardenPreviewBackfill gardenIds={publicGardenIds} />
            ) : null}
            <DirectoryHeader
                visual={<GameGardenIcon aria-hidden className="size-full" />}
                tagline="Zajednica"
                header="Vrtovi"
                subHeader={pageDescription}
            >
                {gardens.items.length > 0 && (
                    <dl className="grid grid-cols-2 divide-x divide-tertiary">
                        <div className="flex flex-col-reverse gap-1 pr-3">
                            <dt className="text-sm text-secondary-foreground">
                                Javnih vrtova
                            </dt>
                            <dd className="text-2xl font-semibold tabular-nums sm:text-3xl">
                                {formatGardenNumber(gardens.items.length)}
                            </dd>
                        </div>
                        <div className="flex flex-col-reverse gap-1 pl-5">
                            <dt className="text-sm text-secondary-foreground">
                                Aktivnih biljaka
                            </dt>
                            <dd className="text-2xl font-semibold tabular-nums sm:text-3xl">
                                {formatGardenNumber(plantCount)}
                            </dd>
                        </div>
                    </dl>
                )}
            </DirectoryHeader>
            {gardens.items.length > 0 ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {gardens.items.map((garden, gardenIndex) => (
                        <PublicGardenCard
                            key={garden.id}
                            garden={garden}
                            priority={gardenIndex === 0}
                        />
                    ))}
                </div>
            ) : (
                <PublicEmptyState icon={GameGardenIcon}>
                    Trenutno nema vidljivih vrtova.
                </PublicEmptyState>
            )}
            <RelatedFaq placement="publicGardens" layout="split" />
        </Stack>
    );
}
