'use client';

import type { BlockData } from '@gredice/client';
import { orderBy } from '@gredice/js/arrays';
import { Gallery } from '@gredice/ui/Gallery';
import { GameBlocksIcon, GameSunflowerIcon } from '@gredice/ui/GameIcons';
import { Row } from '@gredice/ui/Row';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import { ItemCard } from '../../components/shared/ItemCard';
import { PublicBlockImage as BlockImage } from '../../components/shared/PublicBlockImage';
import { PublicEmptyState } from '../../components/shared/placeholders/PublicEmptyState';
import { getBlockRouteAlias } from '../../lib/blocks/blockRoute';
import { normalizeSearchText } from '../../lib/search/normalizeSearchText';
import { KnownPages } from '../../src/KnownPages';

function BlockGalleryItem(
    props: Omit<BlockData, 'id'> & { id: string; showPrices?: boolean },
) {
    const { showPrices = true, ...entity } = props;
    return (
        <ItemCard
            mediaClassName="bg-brand/5"
            label={
                <Row
                    className="flex-wrap gap-x-2 gap-y-1"
                    justifyContent={cx(showPrices ? 'space-between' : 'center')}
                >
                    <Typography className="min-w-0 wrap-anywhere" semiBold>
                        {entity.information.label}
                    </Typography>
                    {showPrices &&
                        entity.prices &&
                        entity.prices.sunflowers > 0 && (
                            <Typography
                                level="body2"
                                className="flex items-center gap-1 tabular-nums"
                            >
                                <GameSunflowerIcon className="size-5 shrink-0" />
                                <span>{entity.prices.sunflowers}</span>
                            </Typography>
                        )}
                </Row>
            }
            href={KnownPages.Block(getBlockRouteAlias(entity))}
        >
            <BlockImage
                blockName={entity.information.name}
                fill
                alt={entity.information.label}
                aria-hidden
                className="object-contain motion-safe:transition-transform motion-safe:group-hover:scale-105"
                sizes="(min-width: 1280px) 16vw, (min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
            />
        </ItemCard>
    );
}

export function BlockGallery({
    blocks,
    hasOtherResults,
    normalizedSearch,
}: {
    blocks: BlockData[] | undefined;
    hasOtherResults: boolean;
    normalizedSearch: string;
}) {
    const filteredBlocks = orderBy(blocks ?? [], (a, b) =>
        a.information.name.localeCompare(b.information.label),
    )
        .filter(
            (blocks) =>
                !normalizedSearch ||
                normalizeSearchText(blocks.information.label).includes(
                    normalizedSearch,
                ),
        )
        .map((blocks) => ({ ...blocks, id: blocks.id.toString() }));

    return (
        <>
            {filteredBlocks.length === 0 && !hasOtherResults ? (
                <PublicEmptyState icon={GameBlocksIcon}>
                    Nema rezultata pretrage.
                </PublicEmptyState>
            ) : null}
            <Gallery
                gridHeader={''}
                items={filteredBlocks}
                itemComponent={BlockGalleryItem}
            />
        </>
    );
}
