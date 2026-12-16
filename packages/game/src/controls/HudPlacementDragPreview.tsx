'use client';

import { useThree } from '@react-three/fiber';
import { Suspense, useMemo, useRef } from 'react';
import { Plane, Raycaster, Vector2, Vector3 } from 'three';
import { EntityFactory } from '../entities/EntityFactory';
import { blockPickupOutlineStyle } from '../entities/helpers/blockPickupOutlineStyle';
import { HoverOutline } from '../entities/helpers/HoverOutline';
import { TerrainRimPreview } from '../entities/terrainRim/TerrainRimInstances';
import type { Block } from '../types/Block';
import type { Stack } from '../types/Stack';
import { useGameState } from '../useGameState';
import type {
    HudPlacementGridPosition,
    HudPlacementPreview,
} from './hudPlacement';
import { PlacementFootprintIndicator } from './PlacementFootprintIndicator';
import { useHudPlacementPreview } from './useHudPlacementPreview';

const groundPlane = new Plane(new Vector3(0, 1, 0), 0);
const previewLift = 0.1;
const hudSurfaceSelector = '[data-items-hud-surface="true"]';

function isPointInsideElement(
    clientX: number,
    clientY: number,
    element: HTMLElement,
) {
    const rect = element.getBoundingClientRect();
    return (
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom
    );
}

function isPointOverHudSurface(clientX: number, clientY: number) {
    return Boolean(
        document
            .elementFromPoint(clientX, clientY)
            ?.closest(hudSurfaceSelector),
    );
}

export function HudPlacementDragPreview() {
    const camera = useThree((state) => state.camera);
    const gl = useThree((state) => state.gl);
    const { domElement } = gl;
    const raycaster = useRef(new Raycaster());
    const pointerVector = useRef(new Vector2());
    const intersectionPoint = useRef(new Vector3());
    const hudPlacementDrag = useGameState((state) => state.hudPlacementDrag);

    const pointerPosition = useMemo<HudPlacementGridPosition | null>(() => {
        if (!hudPlacementDrag) {
            return null;
        }

        if (
            !isPointInsideElement(
                hudPlacementDrag.clientX,
                hudPlacementDrag.clientY,
                domElement,
            ) ||
            isPointOverHudSurface(
                hudPlacementDrag.clientX,
                hudPlacementDrag.clientY,
            )
        ) {
            return null;
        }

        const rect = domElement.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) {
            return null;
        }

        pointerVector.current.set(
            ((hudPlacementDrag.clientX - rect.left) / rect.width) * 2 - 1,
            ((rect.top - hudPlacementDrag.clientY) / rect.height) * 2 + 1,
        );
        raycaster.current.setFromCamera(pointerVector.current, camera);
        const intersects = raycaster.current.ray.intersectPlane(
            groundPlane,
            intersectionPoint.current,
        );
        if (!intersects) {
            return null;
        }

        return {
            x: Math.round(intersectionPoint.current.x),
            z: Math.round(intersectionPoint.current.z),
        };
    }, [camera, domElement, hudPlacementDrag]);
    const {
        hudPlacementDrag: activeHudPlacementDrag,
        isBlocked,
        placementPreview,
    } = useHudPlacementPreview(pointerPosition);

    if (!activeHudPlacementDrag || !placementPreview) {
        return null;
    }

    return (
        <group name="Interaction:HudPlacementDragPreview">
            <HudPlacementPreviewModel
                blockName={activeHudPlacementDrag.blockName}
                isBlocked={isBlocked}
                placementPreview={placementPreview}
                variant={activeHudPlacementDrag.variant}
            />
        </group>
    );
}

/** Ground ring under a placeable preview that marks its footprint. */
const placeableFootprintColor = 0x7bd03a;
const blockedFootprintColor = 0xff0000;

/**
 * A new item standing over its cell before it is bought: outlined, with a
 * red footprint and slightly shrunk where it cannot go. With
 * `showPlaceableFootprint` a placeable spot gets a green footprint ring too.
 */
export function HudPlacementPreviewModel({
    blockName,
    isBlocked,
    placementPreview,
    showPlaceableFootprint = false,
    variant,
}: {
    blockName: string;
    isBlocked: boolean;
    placementPreview: HudPlacementPreview;
    showPlaceableFootprint?: boolean;
    variant?: number;
}) {
    const { rotation } = placementPreview;
    const block = useMemo<Block>(
        () => ({
            id: `hud-placement-preview:${blockName}`,
            name: blockName,
            rotation,
            variant,
        }),
        [blockName, rotation, variant],
    );

    const stack = useMemo<Stack>(
        () => ({
            blocks: [...placementPreview.baseBlocks, block],
            position: new Vector3(
                placementPreview.position.x,
                0,
                placementPreview.position.z,
            ),
        }),
        [block, placementPreview],
    );

    const previewY = placementPreview.hoverHeight + previewLift;
    const blockData = placementPreview.blockData;

    return (
        <>
            {isBlocked || showPlaceableFootprint ? (
                <group
                    position={[
                        placementPreview.position.x,
                        placementPreview.hoverHeight,
                        placementPreview.position.z,
                    ]}
                >
                    <PlacementFootprintIndicator
                        blockData={blockData}
                        color={
                            isBlocked
                                ? blockedFootprintColor
                                : placeableFootprintColor
                        }
                        opacity={isBlocked ? 0.9 : 0.75}
                        rotation={rotation}
                    />
                </group>
            ) : null}
            <group
                position={[
                    placementPreview.position.x,
                    previewY,
                    placementPreview.position.z,
                ]}
                scale={isBlocked ? 0.96 : 1.02}
            >
                <Suspense fallback={null}>
                    <HoverOutline
                        {...blockPickupOutlineStyle}
                        color={
                            isBlocked
                                ? '#ef4444'
                                : blockPickupOutlineStyle.color
                        }
                        hovered
                    >
                        <group
                            position={[
                                -placementPreview.position.x,
                                -previewY,
                                -placementPreview.position.z,
                            ]}
                        >
                            <EntityFactory
                                name={block.name}
                                stack={stack}
                                block={block}
                                rotation={block.rotation}
                                noControl
                            />
                            {/* Placed terrain wears its rounded rim; so does the preview. */}
                            <TerrainRimPreview
                                baseBlocks={placementPreview.baseBlocks}
                                blockId={block.id}
                                blockName={block.name}
                                blockRotation={block.rotation}
                                position={placementPreview.position}
                            />
                        </group>
                    </HoverOutline>
                </Suspense>
            </group>
        </>
    );
}
