import type { PropsWithChildren } from 'react';
import { useGameAnalytics } from '../analytics/GameAnalyticsContext';
import type { Block } from '../types/Block';
import {
    gardenBoxesInventoryTab,
    useBackpackInventoryParams,
} from '../useUrlState';
import { BlockSelectionGroup } from './BlockSelectionGroup';
import { useHoveredBlockStore } from './useHoveredBlockStore';

export function GardenBoxSelectableGroup({
    children,
    block,
}: PropsWithChildren<{ block: Block }>) {
    const { track } = useGameAnalytics();
    const [, setBackpackInventoryParams] = useBackpackInventoryParams();

    function handleSelected() {
        track('game_garden_box_inventory_opened', {
            block_id: block.id,
        });
        setBackpackInventoryParams({
            ruksak: true,
            'ruksak-kartica': gardenBoxesInventoryTab,
        });
        useHoveredBlockStore.getState().setHoveredBlock(null);
    }

    return (
        <BlockSelectionGroup block={block} onSelect={handleSelected}>
            {children}
        </BlockSelectionGroup>
    );
}
