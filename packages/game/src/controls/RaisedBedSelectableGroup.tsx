import { useThree } from '@react-three/fiber';
import type { PropsWithChildren } from 'react';
import { useGameAnalytics } from '../analytics/GameAnalyticsContext';
import { preparePlantShadersForTap } from '../generators/plant/lib/plantShaderIntent';
import type { Block } from '../types/Block';
import { useSetRaisedBedCloseupParam } from '../useRaisedBedCloseup';
import { BlockSelectionGroup } from './BlockSelectionGroup';
import { useHoveredBlockStore } from './useHoveredBlockStore';

export function RaisedBedSelectableGroup({
    children,
    block,
    raisedBedName,
}: PropsWithChildren<{ block: Block; raisedBedName: string }>) {
    const gl = useThree((state) => state.gl);
    const { track } = useGameAnalytics();
    const { mutate: setRaisedBedCloseupParam } = useSetRaisedBedCloseupParam();

    function handleSelected() {
        track('game_raised_bed_opened', {
            block_id: block.id,
            raised_bed_name: raisedBedName,
        });
        setRaisedBedCloseupParam(raisedBedName);
        useHoveredBlockStore.getState().setHoveredBlock(null);
    }

    return (
        <BlockSelectionGroup
            block={block}
            onSelect={handleSelected}
            prepare={() => preparePlantShadersForTap(gl)}
        >
            {children}
        </BlockSelectionGroup>
    );
}
