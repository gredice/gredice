'use client';

import type { BlockData } from '@gredice/client';
import { cx } from '@gredice/ui/utils';
import { Html } from '@react-three/drei';
import { useEffect, useState } from 'react';
import { useHoveredBlockStore } from '../controls/useHoveredBlockStore';
import type { CurrentGarden } from '../hooks/useCurrentGarden';
import {
    gameMotionIndex,
    gamePopCardClassName,
} from '../shared-ui/game-motion';
import type { Block } from '../types/Block';
import type { GardenStack } from '../types/Stack';
import { useGameState } from '../useGameState';
import { getRaisedBedFootprintSegments } from '../utils/raisedBedBlocks';
import { getStackHeight } from '../utils/stackHeightCore';
import {
    RaisedBedNotificationBubbleContent,
    type RaisedBedNotificationBubbleProps,
    RaisedBedNotificationImageViewer,
    useRaisedBedNotificationSurface,
} from './RaisedBedNotificationSurface';

export {
    RaisedBedNotificationBubbleContent,
    RaisedBedNotificationImageViewer,
    useRaisedBedNotificationSurface,
} from './RaisedBedNotificationSurface';

type RaisedBedNotificationGarden = Pick<CurrentGarden, 'id' | 'raisedBeds'> & {
    stacks: GardenStack[];
};

type RaisedBedNotificationAnchorGarden = {
    raisedBeds: {
        blockId: string | null;
        id: number;
        orientation?: 'horizontal' | 'vertical';
    }[];
    stacks: GardenStack[];
};

// Just above the far rim in the isometric view, measured from the bed floor.
const raisedBedNotificationAnchorOffsetY = 1.1;

type RaisedBedNotificationAnchor = {
    block: Block;
    position: [x: number, y: number, z: number];
};

function findBlockPlacement(
    garden: RaisedBedNotificationAnchorGarden,
    blockId: string,
) {
    for (const stack of garden.stacks) {
        const block = stack.blocks.find(
            (candidate) => candidate.id === blockId,
        );
        if (block) {
            return { block, stack };
        }
    }
    return null;
}

export function getRaisedBedNotificationAnchor(
    blockData: BlockData[] | null | undefined,
    garden: RaisedBedNotificationAnchorGarden,
    raisedBedId: number,
): RaisedBedNotificationAnchor | null {
    const blockId = garden.raisedBeds.find(
        (raisedBed) => raisedBed.id === raisedBedId,
    )?.blockId;
    const placement = blockId ? findBlockPlacement(garden, blockId) : null;
    if (!placement) {
        return null;
    }

    const segments = getRaisedBedFootprintSegments(placement.block.rotation);
    const centerOffset = segments.reduce(
        (sum, segment) => ({
            x: sum.x + segment.offset.x / segments.length,
            z: sum.z + segment.offset.z / segments.length,
        }),
        { x: 0, z: 0 },
    );
    const x = placement.stack.position.x + centerOffset.x;
    const z = placement.stack.position.z + centerOffset.z;
    const y =
        getStackHeight(blockData, placement.stack, placement.block) +
        raisedBedNotificationAnchorOffsetY;

    return { block: placement.block, position: [x, y, z] };
}

export function RaisedBedNotificationBubble({
    block,
    entranceIndex = 0,
    position,
    ...props
}: RaisedBedNotificationBubbleProps &
    RaisedBedNotificationAnchor & {
        /** Its place among the beds' cards, which pop in one after another. */
        entranceIndex?: number;
    }) {
    const [hovered, setHovered] = useState(false);
    useEffect(() => {
        if (!hovered) return;
        useHoveredBlockStore.getState().setHoveredBlock(block);
        return () => {
            const state = useHoveredBlockStore.getState();
            if (state.hoveredBlock === block) state.setHoveredBlock(null);
        };
    }, [block, hovered]);

    // Drei writes depth to the outer element's inline z-index every time
    // the camera moves. Lift that stacking context, including its tail.
    return (
        <Html
            position={position}
            zIndexRange={[45, 31]}
            wrapperClass="hover:z-[48]! has-[:focus-visible]:z-[47]!"
        >
            {/* On short screens let the tail overlap the far rim a little
                so the top controls leave the close button reachable. */}
            <div
                className="-translate-x-1/2 -translate-y-[calc(100%+0.5rem)] [@media(max-height:740px)]:-translate-y-[calc(100%-0.75rem)]"
                onPointerEnter={(event) =>
                    setHovered(event.pointerType !== 'touch')
                }
                onPointerLeave={() => setHovered(false)}
            >
                {/*
                 * Drei moves the outer element every frame and this one is
                 * placed with translate, so the card grows out of its tail
                 * on a wrapper of its own and lifts when hovered.
                 */}
                <div
                    className={cx(
                        gamePopCardClassName,
                        'transition-[translate] duration-160 ease-out motion-safe:hover:-translate-y-0.5 motion-reduce:transition-none',
                    )}
                    style={gameMotionIndex(entranceIndex)}
                >
                    <RaisedBedNotificationBubbleContent {...props} />
                </div>
            </div>
        </Html>
    );
}

export function RaisedBedNotificationBubbles({
    blockData,
    garden,
}: {
    blockData: BlockData[] | null | undefined;
    garden: RaisedBedNotificationGarden | null | undefined;
}) {
    const view = useGameState((state) => state.view);
    // Block editing (the options pop-up, Expand, a move or the remove
    // dialog) hides the bubbles too, so they never cover its controls.
    const hasActivePlacement = useGameState(
        (state) =>
            state.isDragging ||
            state.pickupBlock !== null ||
            state.activeDragPreview !== null ||
            state.hudPlacementDrag !== null ||
            state.blockEditing !== null,
    );
    const {
        closeImageViewer,
        dismissNotification,
        groups,
        operations,
        openImageNotification,
        openNotification,
        viewerImage,
    } = useRaisedBedNotificationSurface(garden);

    if (!garden || view === 'closeup' || hasActivePlacement) {
        return null;
    }

    return (
        <>
            {groups.map(({ raisedBedId, notifications }, index) => {
                const anchor = getRaisedBedNotificationAnchor(
                    blockData,
                    garden,
                    raisedBedId,
                );
                return anchor ? (
                    <RaisedBedNotificationBubble
                        key={raisedBedId}
                        {...anchor}
                        entranceIndex={index}
                        notifications={notifications}
                        operations={operations}
                        onDismiss={dismissNotification}
                        onOpen={openNotification}
                        onOpenImage={openImageNotification}
                    />
                ) : null;
            })}
            {viewerImage ? (
                <Html position={[0, 0, 0]} zIndexRange={[100, 100]}>
                    <RaisedBedNotificationImageViewer
                        image={viewerImage}
                        onClose={closeImageViewer}
                    />
                </Html>
            ) : null}
        </>
    );
}
