'use client';

import type { PlantData } from '@gredice/client';
import { orderBy } from '@gredice/js/arrays';
import { Gallery } from '@gredice/ui/Gallery';
import { GameSeedlingIcon } from '@gredice/ui/GameIcons';
import { Row } from '@gredice/ui/Row';
import { Typography } from '@gredice/ui/Typography';
import { ItemCard } from '../../components/shared/ItemCard';
import { PublicEmptyState } from '../../components/shared/placeholders/PublicEmptyState';
import { useClientSearchParam } from '../../hooks/useClientSearchParam';
import { normalizeSearchText } from '../../lib/search/normalizeSearchText';
import { KnownPages } from '../../src/KnownPages';
import { PlantBlockImage } from './PlantBlockImage';
import { plantMatchesBlockSearch } from './plantBlockSearch';

function PlantBlockGalleryItem(props: Omit<PlantData, 'id'> & { id: string }) {
    return (
        <ItemCard
            mediaClassName="bg-brand/5"
            label={
                <Row spacing={2} justifyContent="center">
                    <Typography className="min-w-0 wrap-anywhere" semiBold>
                        {props.information.name}
                    </Typography>
                </Row>
            }
            href={KnownPages.BlockPlant(props.information.name)}
        >
            <PlantBlockImage
                plantName={props.information.name}
                fill
                alt=""
                className="object-contain motion-safe:transition-transform motion-safe:group-hover:scale-105"
                sizes="(min-width: 1280px) 16vw, (min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
            />
        </ItemCard>
    );
}

export function PlantBlockGallery({
    plants,
}: {
    plants: PlantData[] | undefined;
}) {
    const [search] = useClientSearchParam('pretraga');
    const normalizedSearch = normalizeSearchText(search);

    return (
        <PlantBlockGalleryResults
            plants={plants}
            normalizedSearch={normalizedSearch}
        />
    );
}

export function PlantBlockGalleryResults({
    plants,
    normalizedSearch,
}: {
    plants: PlantData[] | undefined;
    normalizedSearch: string;
}) {
    const filteredPlants = orderBy(plants ?? [], (a, b) =>
        a.information.name.localeCompare(b.information.name),
    )
        .filter((plant) => plantMatchesBlockSearch(plant, normalizedSearch))
        .map((plant) => ({ ...plant, id: plant.id.toString() }));

    if (filteredPlants.length === 0) {
        return (
            <PublicEmptyState icon={GameSeedlingIcon}>
                Nema rezultata pretrage.
            </PublicEmptyState>
        );
    }

    return (
        <Gallery
            gridHeader=""
            items={filteredPlants}
            itemComponent={PlantBlockGalleryItem}
        />
    );
}
