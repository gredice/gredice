'use client';

import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { type Group, type Material, Mesh } from 'three';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';
import { useSpring } from '../../scene/sceneSpring';
import { gameMotionExitMs } from '../../shared-ui/game-motion';
import { ExpandCellPlates } from './ExpandCellPlates';
import {
    ExpandGhostInstances,
    type ExpandGhostStatus,
    isSameExpandGhostStatus,
} from './ExpandGhostInstances';
import { ExpandHandle, isBlockExpandStartedFromKeyboard } from './ExpandHandle';
import type { ExpandCell } from './expandPointer';
import { useBlockExpansionPlan } from './useBlockExpansionPlan';

const loadingGhostStatus: ExpandGhostStatus = { kind: 'loading' };
/**
 * A knob on a block lower than this would sit on the surface; it is raised
 * to stay clear of it.
 */
const minHandleLift = 0.2;

/**
 * The in-scene part of Expand (spec §7.4, §7.5), mounted by
 * `BlockOptionsScene` while editing is in `expand` mode: see-through copies
 * of the block on every cell that gets one, green plates under them, an
 * outline around the rectangle and the corner handle. It reads the shared
 * plan (`useBlockExpansionPlan`), so it shows exactly what the Expand bar
 * counts. While the batch is pending the handle is gone and the corner is
 * locked.
 */
export function BlockExpandPreviewLayer({
    exiting,
    onExited,
}: {
    exiting: boolean;
    onExited: () => void;
}) {
    const live = useBlockExpansionPlan();
    const [last, setLast] = useState(live);
    if (live && live !== last) setLast(live);
    const reduced = usePrefersReducedMotion();
    // A confirmed batch is replaced by the placed blocks. Only an
    // unconfirmed plan needs to linger after the store has released it.
    const expansion =
        exiting && !reduced && !last?.editing.pending ? last : live;
    useLayoutEffect(() => {
        if (exiting && !expansion) onExited();
    }, [exiting, expansion, onExited]);
    return expansion ? (
        <ExpandPreview
            key={expansion.editing.sequence}
            expansion={expansion}
            exiting={exiting}
            onExited={onExited}
        />
    ) : null;
}

function ExpandPreview({
    expansion,
    exiting,
    onExited,
}: {
    expansion: NonNullable<ReturnType<typeof useBlockExpansionPlan>>;
    exiting: boolean;
    onExited: () => void;
}) {
    const group = useRef<Group>(null);
    const [, api] = useSpring(() => ({ from: { opacity: 1 } }));
    useLayoutEffect(() => {
        if (!exiting || !group.current) return;
        // The outline and plates own their materials. The instanced copies
        // share clones with one another; never fade the hidden templates or
        // their original (garden) materials.
        const materials = new Map<Material, number>();
        group.current.traverseVisible((object) => {
            if (!(object instanceof Mesh)) return;
            const list = Array.isArray(object.material)
                ? object.material
                : [object.material];
            for (const material of list) {
                if (
                    object.name === 'BlockExpand:Outline' ||
                    object.name === 'BlockExpand:Plates' ||
                    material.name.startsWith('BlockExpand:Ghost')
                ) {
                    materials.set(material, material.opacity);
                }
            }
        });
        api.start({
            opacity: 0,
            config: { duration: gameMotionExitMs },
            onRest: ({ finished }) => {
                if (finished) onExited();
            },
            onChange: ({ value }) => {
                for (const [material, opacity] of materials) {
                    material.opacity = opacity * value.opacity;
                }
            },
        });
        return () => {
            api.stop();
            for (const [material, opacity] of materials)
                material.opacity = opacity;
        };
    }, [api, exiting, onExited]);
    // Read in the first render, while the pop-up that started Expand is
    // still in the document (see `isBlockExpandStartedFromKeyboard`).
    const [focusHandle] = useState(isBlockExpandStartedFromKeyboard);
    const [ghostStatus, setGhostStatus] =
        useState<ExpandGhostStatus>(loadingGhostStatus);
    const handleGhostStatus = useCallback((status: ExpandGhostStatus) => {
        setGhostStatus((current) =>
            isSameExpandGhostStatus(current, status) ? current : status,
        );
    }, []);

    const { editing, plan } = expansion;
    const placements = plan.placements;
    const cells = useMemo<ExpandCell[]>(
        () =>
            placements.map((placement) => ({
                x: placement.position.x,
                z: placement.position.y,
            })),
        [placements],
    );
    const bounds = plan.bounds;
    const cellBounds = useMemo(
        () => ({
            minX: bounds.minX,
            maxX: bounds.maxX,
            minZ: bounds.minY,
            maxZ: bounds.maxY,
        }),
        [bounds],
    );

    const baseHeight = editing.sourceBaseHeight;
    const handleHeight = Math.max(
        plan.source?.topHeight ?? baseHeight,
        baseHeight + minHandleLift,
    );
    const capacity = editing.maxSide * editing.maxSide;

    return (
        <group ref={group} name="BlockExpand:Preview">
            <ExpandGhostInstances
                // A template is collected and frozen once per block and turn.
                key={`${editing.blockName}:${editing.rotation}`}
                baseHeight={baseHeight}
                blockName={editing.blockName}
                capacity={capacity}
                cells={cells}
                corner={editing.corner}
                onStatusChange={handleGhostStatus}
                rotation={editing.rotation}
            />
            <ExpandCellPlates
                baseHeight={baseHeight}
                bounds={cellBounds}
                capacity={capacity}
                cells={cells}
            />
            {editing.pending ? null : (
                <ExpandHandle
                    autoFocus={focusHandle}
                    corner={editing.corner}
                    depth={plan.bounds.depth}
                    exiting={exiting}
                    ghostStatus={ghostStatus}
                    handleHeight={handleHeight}
                    placeCount={plan.placements.length}
                    skippedCount={plan.skippedCount}
                    surfaceHeight={baseHeight}
                    width={plan.bounds.width}
                />
            )}
        </group>
    );
}
