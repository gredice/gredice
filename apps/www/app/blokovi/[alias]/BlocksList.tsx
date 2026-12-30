'use client';

import type { BlockData } from '@gredice/client';
import { ListCollapsable } from '../../../components/shared/ListCollapsable';
import { PublicBlockImage as BlockImage } from '../../../components/shared/PublicBlockImage';
import { getBlockRouteAlias } from '../../../lib/blocks/blockRoute';
import { KnownPages } from '../../../src/KnownPages';

export function BlocksList({
    blockData,
    selectedLabel,
}: {
    blockData: BlockData[] | undefined;
    selectedLabel: string;
}) {
    const items = (blockData ?? []).map((entity) => ({
        value: entity.information.label,
        label: entity.information.label,
        href: KnownPages.Block(getBlockRouteAlias(entity)),
        icon: (
            <BlockImage
                blockName={entity.information.name}
                className="size-6 md:size-8"
                width={32}
                height={32}
            />
        ),
    }));

    return <ListCollapsable value={selectedLabel} items={items} />;
}
