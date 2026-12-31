import type { BrandData, SeedData } from '@gredice/client';
import { orderBy } from '@gredice/js/arrays';
import { Gallery } from '@gredice/ui/Gallery';
import { GameMarketStallIcon } from '@gredice/ui/GameIcons';
import { PublicEmptyState } from '../../../components/shared/placeholders/PublicEmptyState';
import { SeedBrandCard } from './SeedBrandCard';

function SeedBrandGalleryItem({
    brand,
    seedCount,
}: {
    id: string;
    brand: BrandData;
    seedCount: number;
}) {
    return <SeedBrandCard brand={brand} seedCount={seedCount} />;
}

export function SeedBrandsGallery({
    brands,
    seeds,
}: {
    brands: BrandData[];
    seeds: SeedData[];
}) {
    if (brands.length === 0) {
        return (
            <PublicEmptyState icon={GameMarketStallIcon}>
                Trenutačno nema brendova sjemena u katalogu.
            </PublicEmptyState>
        );
    }

    const items = orderBy(brands, (left, right) =>
        left.information.name.localeCompare(right.information.name, 'hr-HR'),
    ).map((brand) => ({
        id: brand.id.toString(),
        brand,
        seedCount: seeds.filter(
            (seed) => seed.information.brand.id === brand.id,
        ).length,
    }));

    return (
        <Gallery
            gridHeader=""
            items={items}
            itemComponent={SeedBrandGalleryItem}
        />
    );
}
