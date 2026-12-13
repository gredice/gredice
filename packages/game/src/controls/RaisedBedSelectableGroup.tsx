import { useThree } from '@react-three/fiber';
import { type PropsWithChildren, useRef } from 'react';
import { useGameAnalytics } from '../analytics/GameAnalyticsContext';
import { preparePlantShadersForTap } from '../generators/plant/lib/plantShaderIntent';
import type { Block } from '../types/Block';
import { useGameState } from '../useGameState';
import {
    useRemoveRaisedBedCloseupParam,
    useSetRaisedBedCloseupParam,
} from '../useRaisedBedCloseup';
import { useDeferredSingleClick } from './useDeferredSingleClick';
import { useHoveredBlockStore } from './useHoveredBlockStore';

export function RaisedBedSelectableGroup({
    children,
    block,
    raisedBedName,
}: PropsWithChildren<{ block: Block; raisedBedName: string }>) {
    const gl = useThree((state) => state.gl);
    const groupRef = useRef(null);
    const { track } = useGameAnalytics();
    const hovered = useHoveredBlockStore();
    const hasActiveDragPreview = useGameState((state) =>
        Boolean(state.activeDragPreview),
    );
    const { mutate: setRaisedBedCloseupParam } = useSetRaisedBedCloseupParam();
    const { mutate: removeRaisedBedCloseupParam } =
        useRemoveRaisedBedCloseupParam();
    const handleClick = useDeferredSingleClick(handleSelected);

    function handleSelected() {
        handleOpenChange(true);
    }

    function handleOpenChange(open: boolean) {
        if (open && hasActiveDragPreview) {
            return;
        }

        if (open) {
            track('game_raised_bed_opened', {
                block_id: block.id,
                raised_bed_name: raisedBedName,
            });
            setRaisedBedCloseupParam(raisedBedName);
            hovered.setHoveredBlock(null);
        } else {
            removeRaisedBedCloseupParam();
        }
    }

    return (
        // biome-ignore lint/a11y/noStaticElementInteractions: Three.js element is interactive
        <group
            ref={groupRef}
            onPointerEnter={(event) => {
                if (hasActiveDragPreview) {
                    return;
                }

                event.stopPropagation();
                hovered.setHoveredBlock(block);
            }}
            onPointerLeave={(event) => {
                if (hovered.hoveredBlock === block) {
                    event.stopPropagation();
                    hovered.setHoveredBlock(null);
                }
            }}
            onClick={(event) =>
                handleClick(
                    event,
                    hasActiveDragPreview
                        ? undefined
                        : () => preparePlantShadersForTap(gl),
                )
            }
        >
            {children}
        </group>
    );
}
