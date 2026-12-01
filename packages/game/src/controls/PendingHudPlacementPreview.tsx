'use client';

import { getGardenBlockFootprintOffsets } from '@gredice/js/gardenBlocks';
import { cx } from '@gredice/ui/utils';
import { Html } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import {
    type KeyboardEvent as ReactKeyboardEvent,
    type PointerEvent as ReactPointerEvent,
    type WheelEvent as ReactWheelEvent,
    type SyntheticEvent,
    useCallback,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
} from 'react';
import {
    getExpandArrowCellDelta,
    getExpandPointerCell,
    hasExpandPointerTravelled,
    isExpandTap,
} from '../blockOptions/expand/expandPointer';
import { useBlockData } from '../hooks/useBlockData';
import {
    type PendingHudPlacementCell,
    usePendingHudPlacementStore,
} from '../hud/pendingHudPlacement';
import { pendingHudPlacementCopy } from '../hud/pendingHudPlacementCopy';
import { useSceneRenderRequest } from '../scene/SceneTime';
import { useGameState } from '../useGameState';
import {
    type BlockInteractionLayerTarget,
    resolveBlockInteractionLayerTarget,
} from './BlockInteractionResolver';
import { holdBlockInteractions } from './blockInteractionSuppression';
import { HudPlacementPreviewModel } from './HudPlacementDragPreview';
import { usePendingHudPlacementPreview } from './usePendingHudPlacementPreview';

const renderReason = 'pending-hud-placement';
/** Empty-space taps and relative handle drags use the ground plane. */
const groundHeight = 0;
/** The handle sits about half a block above the item's base. */
const handleLift = 0.5;

type HandleDrag = {
    pointerId: number;
    pointerType: string;
    startX: number;
    startY: number;
    /** The cell under the pointer when it went down. */
    startPointerCell: PendingHudPlacementCell | null;
    /** The item's cell when the pointer went down. */
    startCell: PendingHudPlacementCell;
    dragging: boolean;
};

type CanvasPress = {
    pointerId: number;
    pointerType: string;
    startX: number;
    startY: number;
    startTime: number;
    travelPx: number;
    cancelled: boolean;
};

function stopEvent(event: SyntheticEvent) {
    event.stopPropagation();
}

function getFootprintCentre(
    blockData: Parameters<typeof getGardenBlockFootprintOffsets>[0],
    rotation: number,
) {
    const offsets = getGardenBlockFootprintOffsets(blockData, rotation);
    if (offsets.length === 0) {
        return { x: 0, z: 0 };
    }

    let x = 0;
    let z = 0;
    for (const offset of offsets) {
        x += offset.x;
        z += offset.y;
    }
    return { x: x / offsets.length, z: z / offsets.length };
}

/**
 * The item waiting for "Postavi" in the garden (tap-then-confirm placement
 * on phones). It stands on its cell, turned the chosen way, with a footprint
 * ring that turns red where it cannot go.
 *
 * - Dragging the item moves it. The drag starts on a handle over the item
 *   in its own layer, so the canvas, and with it the camera, never sees
 *   the drag: the view stays put while the item moves.
 * - A tap anywhere on the canvas moves the item to the tapped cell. Those
 *   listeners never stop the event, so pans, pinches and wheel zoom work as
 *   usual and only a short, still press counts.
 * - While an item waits, taps on blocks do not open or move them.
 */
export function PendingHudPlacementPreview({
    targets,
}: {
    targets: BlockInteractionLayerTarget[];
}) {
    const pendingStore = usePendingHudPlacementStore();
    const { isBlocked, placement, placementPreview } =
        usePendingHudPlacementPreview();
    const active = placement !== null && !placement.confirming;

    // The tray offers tap placement only while a garden preview is mounted.
    useEffect(
        () => pendingStore.getState().registerPreviewSurface(),
        [pendingStore],
    );
    useEffect(() => (active ? holdBlockInteractions() : undefined), [active]);

    if (!placement || placement.confirming || !placementPreview) {
        return null;
    }

    return (
        <group name="Interaction:PendingHudPlacementPreview">
            <HudPlacementPreviewModel
                blockName={placement.blockName}
                isBlocked={isBlocked}
                placementPreview={placementPreview}
                rotation={placement.rotation}
                showPlaceableFootprint
                variant={placement.variant}
            />
            <PendingHudPlacementCanvasTaps targets={targets} />
            <PendingHudPlacementHandle
                blockName={placement.blockName}
                cell={placement.cell}
                hoverHeight={placementPreview.hoverHeight}
                isBlocked={isBlocked}
                rotation={placement.rotation}
            />
        </group>
    );
}

/** Moves the waiting item to a tapped cell; see `PendingHudPlacementPreview`. */
function PendingHudPlacementCanvasTaps({
    targets,
}: {
    targets: BlockInteractionLayerTarget[];
}) {
    const pendingStore = usePendingHudPlacementStore();
    const camera = useThree((state) => state.camera);
    const canvas = useThree((state) => state.gl.domElement);

    useEffect(() => {
        let press: CanvasPress | null = null;

        const handleCanvasPointerDown = (event: PointerEvent) => {
            if (press) {
                // A second finger: a pinch, not a tap.
                press.cancelled = true;
                return;
            }
            if (
                !event.isPrimary ||
                (event.pointerType === 'mouse' && event.button !== 0)
            ) {
                return;
            }

            press = {
                pointerId: event.pointerId,
                pointerType: event.pointerType,
                startX: event.clientX,
                startY: event.clientY,
                startTime: event.timeStamp,
                travelPx: 0,
                cancelled: false,
            };
        };
        const handlePointerMove = (event: PointerEvent) => {
            if (press?.pointerId !== event.pointerId) {
                return;
            }
            press.travelPx = Math.max(
                press.travelPx,
                Math.hypot(
                    event.clientX - press.startX,
                    event.clientY - press.startY,
                ),
            );
        };
        const handlePointerUp = (event: PointerEvent) => {
            if (!press || press.pointerId !== event.pointerId) {
                return;
            }

            const ended = press;
            press = null;
            const travelPx = Math.max(
                ended.travelPx,
                Math.hypot(
                    event.clientX - ended.startX,
                    event.clientY - ended.startY,
                ),
            );
            if (
                ended.cancelled ||
                !isExpandTap({
                    durationMs: event.timeStamp - ended.startTime,
                    pointerType: ended.pointerType,
                    travelPx,
                })
            ) {
                return;
            }

            const cell = getExpandPointerCell({
                camera,
                clientX: event.clientX,
                clientY: event.clientY,
                planeHeight: groundHeight,
                rect: canvas.getBoundingClientRect(),
                pickSurfaceCell: (ray) => {
                    const hit = resolveBlockInteractionLayerTarget(
                        targets,
                        ray,
                    );
                    if (!hit) {
                        return null;
                    }

                    const anchor = hit.target.stack.position;
                    // A side hit lies on the boundary. Nudge it into the
                    // visible block before rounding it to a garden cell.
                    const point = hit.hitPoint.lerp(anchor, 0.000001);
                    return {
                        x: Math.round(point.x) + 0,
                        z: Math.round(point.z) + 0,
                    };
                },
            });
            if (cell) {
                pendingStore.getState().moveTo(cell);
            }
        };
        const handlePointerCancel = (event: PointerEvent) => {
            if (press?.pointerId === event.pointerId) {
                press = null;
            }
        };

        canvas.addEventListener('pointerdown', handleCanvasPointerDown, {
            passive: true,
        });
        window.addEventListener('pointermove', handlePointerMove, {
            passive: true,
        });
        window.addEventListener('pointerup', handlePointerUp, {
            passive: true,
        });
        window.addEventListener('pointercancel', handlePointerCancel, {
            passive: true,
        });
        return () => {
            canvas.removeEventListener('pointerdown', handleCanvasPointerDown);
            window.removeEventListener('pointermove', handlePointerMove);
            window.removeEventListener('pointerup', handlePointerUp);
            window.removeEventListener('pointercancel', handlePointerCancel);
        };
    }, [camera, canvas, pendingStore, targets]);

    return null;
}

/**
 * A round, see-through handle over the waiting item. Dragging it moves the
 * item by the cells the pointer crosses, so the item does not jump when the
 * drag starts; the arrow keys move it one cell, Escape cancels.
 */
function PendingHudPlacementHandle({
    blockName,
    cell,
    hoverHeight,
    isBlocked,
    rotation,
}: {
    blockName: string;
    cell: PendingHudPlacementCell;
    hoverHeight: number;
    isBlocked: boolean;
    rotation: number;
}) {
    const pendingStore = usePendingHudPlacementStore();
    const camera = useThree((state) => state.camera);
    const canvas = useThree((state) => state.gl.domElement);
    const worldRotation = useGameState((state) => state.worldRotation);
    const { data: blockData } = useBlockData();
    const requestRender = useSceneRenderRequest();
    const [dragging, setDragging] = useState(false);
    const dragRef = useRef<HandleDrag | null>(null);
    const latestRef = useRef({ camera, canvas, worldRotation });
    const block = blockData?.find(
        (candidate) => candidate.information.name === blockName,
    );
    const label = block?.information.label ?? blockName;
    const centre = getFootprintCentre(block, rotation);

    useLayoutEffect(() => {
        latestRef.current = { camera, canvas, worldRotation };
    }, [camera, canvas, worldRotation]);

    // The handle follows the item; drei repositions it on the next frame.
    // biome-ignore lint/correctness/useExhaustiveDependencies: the cell, the height and the rotation are the redraw keys.
    useLayoutEffect(() => {
        requestRender(renderReason);
    }, [cell.x, cell.z, hoverHeight, isBlocked, requestRender, rotation]);

    const cellAt = useCallback((clientX: number, clientY: number) => {
        const latest = latestRef.current;
        return getExpandPointerCell({
            camera: latest.camera,
            clientX,
            clientY,
            planeHeight: groundHeight,
            rect: latest.canvas.getBoundingClientRect(),
        });
    }, []);

    const endDrag = useCallback(
        (pointerId: number) => {
            const drag = dragRef.current;
            if (!drag || drag.pointerId !== pointerId) {
                return;
            }

            dragRef.current = null;
            setDragging(false);
            pendingStore.getState().setDragging(false);
        },
        [pendingStore],
    );

    // A handle that unmounts mid-drag (the item was placed or cancelled)
    // must not leave the camera locked.
    useEffect(
        () => () => {
            if (dragRef.current) {
                dragRef.current = null;
                pendingStore.getState().setDragging(false);
            }
        },
        [pendingStore],
    );

    const handlePointerDown = useCallback(
        (event: ReactPointerEvent<HTMLButtonElement>) => {
            event.stopPropagation();
            if (
                !event.isPrimary ||
                (event.pointerType === 'mouse' && event.button !== 0)
            ) {
                return;
            }

            const placement = pendingStore.getState().placement;
            if (!placement) {
                return;
            }

            try {
                event.currentTarget.setPointerCapture(event.pointerId);
            } catch {
                // Without capture, a release outside the handle cannot end
                // this gesture. Leave it unstarted so the camera stays free.
                return;
            }
            dragRef.current = {
                pointerId: event.pointerId,
                pointerType: event.pointerType,
                startX: event.clientX,
                startY: event.clientY,
                startPointerCell: cellAt(event.clientX, event.clientY),
                startCell: placement.cell,
                dragging: false,
            };
        },
        [cellAt, pendingStore],
    );

    const handlePointerMove = useCallback(
        (event: ReactPointerEvent<HTMLButtonElement>) => {
            event.stopPropagation();
            const drag = dragRef.current;
            if (!drag || drag.pointerId !== event.pointerId) {
                return;
            }

            if (!drag.dragging) {
                if (
                    !hasExpandPointerTravelled({
                        pointerType: drag.pointerType,
                        travelPx: Math.hypot(
                            event.clientX - drag.startX,
                            event.clientY - drag.startY,
                        ),
                    })
                ) {
                    return;
                }
                drag.dragging = true;
                setDragging(true);
                pendingStore.getState().setDragging(true);
            }

            const pointerCell = cellAt(event.clientX, event.clientY);
            if (!pointerCell || !drag.startPointerCell) {
                return;
            }

            pendingStore.getState().moveTo({
                x: drag.startCell.x + pointerCell.x - drag.startPointerCell.x,
                z: drag.startCell.z + pointerCell.z - drag.startPointerCell.z,
            });
        },
        [cellAt, pendingStore],
    );

    const handlePointerEnd = useCallback(
        (event: ReactPointerEvent<HTMLButtonElement>) => {
            event.stopPropagation();
            endDrag(event.pointerId);
        },
        [endDrag],
    );

    const handleKeyDown = useCallback(
        (event: ReactKeyboardEvent<HTMLButtonElement>) => {
            if (event.altKey || event.ctrlKey || event.metaKey) {
                return;
            }

            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                pendingStore.getState().cancel();
                return;
            }

            const delta = getExpandArrowCellDelta(
                event.key,
                latestRef.current.worldRotation,
            );
            const placement = pendingStore.getState().placement;
            if (!delta || !placement) {
                return;
            }

            event.preventDefault();
            event.stopPropagation();
            pendingStore.getState().moveTo({
                x: placement.cell.x + delta.x,
                z: placement.cell.z + delta.z,
            });
        },
        [pendingStore],
    );

    // The handle floats over the canvas in its own layer, so a wheel over it
    // would never reach the camera's zoom. It is passed on to the canvas.
    const handleWheel = useCallback(
        (event: ReactWheelEvent<HTMLButtonElement>) => {
            event.stopPropagation();
            const { nativeEvent } = event;
            canvas.dispatchEvent(
                new WheelEvent('wheel', {
                    altKey: nativeEvent.altKey,
                    bubbles: true,
                    cancelable: true,
                    clientX: nativeEvent.clientX,
                    clientY: nativeEvent.clientY,
                    ctrlKey: nativeEvent.ctrlKey,
                    deltaMode: nativeEvent.deltaMode,
                    deltaX: nativeEvent.deltaX,
                    deltaY: nativeEvent.deltaY,
                    deltaZ: nativeEvent.deltaZ,
                    metaKey: nativeEvent.metaKey,
                    screenX: nativeEvent.screenX,
                    screenY: nativeEvent.screenY,
                    shiftKey: nativeEvent.shiftKey,
                }),
            );
        },
        [canvas],
    );

    return (
        <Html
            center
            name="PendingHudPlacement:Handle"
            position={[
                cell.x + centre.x,
                hoverHeight + handleLift,
                cell.z + centre.z,
            ]}
            style={{ pointerEvents: 'none' }}
            zIndexRange={[60, 51]}
        >
            <button
                type="button"
                aria-label={pendingHudPlacementCopy.handle(label)}
                className={cx(
                    'pointer-events-auto block size-20 touch-none select-none rounded-full outline-hidden focus-visible:outline-[3px] focus-visible:outline-primary focus-visible:outline-offset-2',
                    dragging ? 'cursor-grabbing' : 'cursor-grab',
                )}
                data-pending-placement-handle
                data-pending-placement-cell={`${cell.x.toString()},${cell.z.toString()}`}
                data-pending-placement-blocked={isBlocked ? 'true' : 'false'}
                data-dragging={dragging ? 'true' : 'false'}
                onClick={stopEvent}
                onContextMenu={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                }}
                onDoubleClick={stopEvent}
                onKeyDown={handleKeyDown}
                onLostPointerCapture={handlePointerEnd}
                onPointerCancel={handlePointerEnd}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerEnd}
                onWheel={handleWheel}
            />
        </Html>
    );
}
