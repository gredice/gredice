'use client';

import type { SeedData } from '@gredice/client';
import { orderBy } from '@gredice/js/arrays';
import { Gallery } from '@gredice/ui/Gallery';
import { GameSeedPacketIcon } from '@gredice/ui/GameIcons';
import { Typography } from '@gredice/ui/Typography';
import { PublicEmptyState } from '../../components/shared/placeholders/PublicEmptyState';
import { useClientSearchParam } from '../../hooks/useClientSearchParam';
import { SeedCard } from './SeedCard';
import { seedCountLabel, seedMatchesSearch } from './seedPresentation';

function SeedGalleryItem({ seed }: { id: string; seed: SeedData }) {
    return <SeedCard seed={seed} />;
}

export function SeedsGallery({
    seeds,
    initialSearch = '',
}: {
    seeds: SeedData[];
    initialSearch?: string;
}) {
    const [search] = useClientSearchParam('pretraga', initialSearch);
    const filteredSeeds = orderBy(seeds, (left, right) =>
        left.information.name.localeCompare(right.information.name, 'hr-HR'),
    ).filter((seed) => seedMatchesSearch(seed, search));
    const items = filteredSeeds.map((seed) => ({
        id: seed.id.toString(),
        seed,
    }));

    return (
        <div className="space-y-4">
            <Typography
                level="body2"
                secondary
                aria-live="polite"
                className="flex items-center gap-4 font-medium tabular-nums after:h-px after:grow after:bg-border"
            >
                {seedCountLabel(filteredSeeds.length)}
            </Typography>
            {filteredSeeds.length === 0 ? (
                <PublicEmptyState icon={GameSeedPacketIcon}>
                    Nema rezultata pretrage.
                </PublicEmptyState>
            ) : (
                <Gallery
                    gridHeader=""
                    items={items}
                    itemComponent={SeedGalleryItem}
                />
            )}
        </div>
    );
}
