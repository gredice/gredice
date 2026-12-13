import type { ThreeEvent } from '@react-three/fiber';
import type { PropsWithChildren } from 'react';
import type { Block } from '../types/Block';
import { useGameState } from '../useGameState';
import { useDeferredSingleClick } from './useDeferredSingleClick';
import { useHoveredBlockStore } from './useHoveredBlockStore';

export function BlockSelectionGroup({
    block,
    children,
    onSelect,
    prepare,
}: PropsWithChildren<{
    block: Block;
    onSelect: () => void;
    prepare?: () => void;
}>) {
    const closeup = useGameState((state) => state.view === 'closeup');
    const dragging = useGameState((state) => Boolean(state.activeDragPreview));
    const select = useDeferredSingleClick(
        closeup
            ? null
            : () => {
                  if (!dragging) onSelect();
              },
    );

    function enter(event: ThreeEvent<PointerEvent>) {
        if (dragging) return;
        event.stopPropagation();
        useHoveredBlockStore.getState().setHoveredBlock(block);
    }
    function leave(event: ThreeEvent<PointerEvent>) {
        const hovered = useHoveredBlockStore.getState();
        if (hovered.hoveredBlock === block) {
            event.stopPropagation();
            hovered.setHoveredBlock(null);
        }
    }
    return (
        // biome-ignore lint/a11y/noStaticElementInteractions: R3F group receives scene raycasts, not DOM events
        <group
            onPointerEnter={closeup ? undefined : enter}
            onPointerLeave={closeup ? undefined : leave}
            onClick={
                closeup
                    ? undefined
                    : (event) => select(event, dragging ? undefined : prepare)
            }
        >
            {children}
        </group>
    );
}
