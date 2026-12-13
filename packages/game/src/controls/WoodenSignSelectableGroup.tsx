import type { PropsWithChildren } from 'react';
import { useGameAnalytics } from '../analytics/GameAnalyticsContext';
import type { Block } from '../types/Block';
import { useWoodenSignParam } from '../useUrlState';
import { BlockSelectionGroup } from './BlockSelectionGroup';
import { useHoveredBlockStore } from './useHoveredBlockStore';

export function WoodenSignSelectableGroup({
    children,
    block,
}: PropsWithChildren<{ block: Block }>) {
    const { track } = useGameAnalytics();
    const [, setWoodenSignParam] = useWoodenSignParam();

    function handleSelected() {
        track('game_wooden_sign_editor_opened', {
            block_id: block.id,
        });
        setWoodenSignParam(block.id);
        useHoveredBlockStore.getState().setHoveredBlock(null);
    }

    return (
        <BlockSelectionGroup block={block} onSelect={handleSelected}>
            {children}
        </BlockSelectionGroup>
    );
}
