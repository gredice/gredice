import { useGameSceneDetails } from '../../GameSceneDetailContext';
import type { CurrentGarden } from '../../hooks/useCurrentGarden';
import type { useRaisedBedOperationVisualRewards } from '../../hooks/useRaisedBedOperationVisualRewards';
import { useShoppingCart } from '../../hooks/useShoppingCart';
import { useGameState } from '../../useGameState';
import { getRaisedBedBlockIds } from '../../utils/raisedBedBlocks';
import { isRaisedBedFieldOccupied } from '../../utils/raisedBedFields';
import type { RaisedBedOrientation } from '../../utils/raisedBedOrientation';
import { resolveEntityNeighbors } from '../helpers/useEntityNeighbors';
import { RaisedBedPlantField } from './RaisedBedPlantField';
import { RaisedBedSegmentHighlight } from './RaisedBedSegmentHighlight';
import { raisedBedAccessoryPalette } from './raisedBedAccessoryPalette';
import {
    hasActiveRaisedBedProtectiveCover,
    resolveRaisedBedProtectiveCoverPositions,
} from './raisedBedAgrotextileRewards';
import { resolveRaisedBedHarvestPositions } from './raisedBedHarvestRewards';
import { getRaisedBedFieldSurfacePosition } from './raisedBedSoilWetPatches';
import { resolveRaisedBedSupportPositions } from './raisedBedSupportRewards';
import {
    resolveRaisedBedFieldWeedLevel,
    type VisibleRaisedBedWeedLevel,
} from './raisedBedWeedState';

const raisedBedHalfOverlap = 0.05;
const fieldAgrotextileCoverSize = 0.25;
const wholeBedAgrotextileCoverPadding = 0.02;
const wholeBedAgrotextileHemThickness = 0.018;
// Keep weed bases inside the visible dirt inset, not out on the raised-bed rim.
const weedFieldScatterRadius = 0.082;
const weedBladeIds = [
    'sprout-a',
    'sprout-b',
    'sprout-c',
    'sprout-d',
    'sprout-e',
    'sprout-f',
    'sprout-g',
    'sprout-h',
    'sprout-i',
    'sprout-j',
] as const;

type RaisedBedBlockSurfaceOrigin = {
    x: number;
    z: number;
};

type RaisedBedWholeAgrotextileCoverLayout = {
    depth: number;
    position: [number, number, number];
    width: number;
};

function findRaisedBedBlockPlacement(garden: CurrentGarden, blockId: string) {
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

function getRaisedBedBlockSurfaceOrigin(
    garden: CurrentGarden,
    blockId: string,
): RaisedBedBlockSurfaceOrigin | null {
    const placement = findRaisedBedBlockPlacement(garden, blockId);
    if (!placement) {
        return null;
    }

    const neighbors = resolveEntityNeighbors(
        garden.stacks,
        placement.stack,
        placement.block,
    );
    let x = placement.stack.position.x;
    let z = placement.stack.position.z;

    if (neighbors.total === 1) {
        if (neighbors.n) {
            x += raisedBedHalfOverlap;
        } else if (neighbors.e) {
            z -= raisedBedHalfOverlap;
        } else if (neighbors.s) {
            x -= raisedBedHalfOverlap;
        } else if (neighbors.w) {
            z += raisedBedHalfOverlap;
        }
    }

    return { x, z };
}

function getRaisedBedWholeAgrotextileCoverLayout({
    blockId,
    blockIds,
    garden,
    orientation,
}: {
    blockId: string;
    blockIds: string[];
    garden: CurrentGarden;
    orientation: RaisedBedOrientation;
}): RaisedBedWholeAgrotextileCoverLayout | null {
    const ownerOrigin = getRaisedBedBlockSurfaceOrigin(garden, blockId);
    if (!ownerOrigin) {
        return null;
    }

    let minX = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let minZ = Number.POSITIVE_INFINITY;
    let maxZ = Number.NEGATIVE_INFINITY;
    const fieldHalfSize = fieldAgrotextileCoverSize / 2;

    for (const [blockIndex, raisedBedBlockId] of blockIds.entries()) {
        const origin = getRaisedBedBlockSurfaceOrigin(garden, raisedBedBlockId);
        if (!origin) {
            continue;
        }

        for (let positionIndex = 0; positionIndex < 9; positionIndex += 1) {
            const [fieldX, , fieldZ] = getRaisedBedFieldSurfacePosition({
                blockIndex,
                orientation,
                positionIndex,
                y: 0,
            });
            const centerX = origin.x - ownerOrigin.x + fieldX;
            const centerZ = origin.z - ownerOrigin.z + fieldZ;

            minX = Math.min(minX, centerX - fieldHalfSize);
            maxX = Math.max(maxX, centerX + fieldHalfSize);
            minZ = Math.min(minZ, centerZ - fieldHalfSize);
            maxZ = Math.max(maxZ, centerZ + fieldHalfSize);
        }
    }

    if (
        !Number.isFinite(minX) ||
        !Number.isFinite(maxX) ||
        !Number.isFinite(minZ) ||
        !Number.isFinite(maxZ)
    ) {
        return null;
    }

    minX -= wholeBedAgrotextileCoverPadding;
    maxX += wholeBedAgrotextileCoverPadding;
    minZ -= wholeBedAgrotextileCoverPadding;
    maxZ += wholeBedAgrotextileCoverPadding;

    return {
        depth: maxZ - minZ,
        position: [(minX + maxX) / 2, -0.704, (minZ + maxZ) / 2],
        width: maxX - minX,
    };
}

function seededWeedRandom(
    positionIndex: number,
    bladeIndex: number,
    channel: number,
) {
    const value = Math.sin(
        (positionIndex + 1) * 12.9898 +
            (bladeIndex + 1) * 78.233 +
            channel * 37.719,
    );

    return value * 43758.5453 - Math.floor(value * 43758.5453);
}

function weedRange(
    positionIndex: number,
    bladeIndex: number,
    channel: number,
    min: number,
    max: number,
) {
    return (
        min + seededWeedRandom(positionIndex, bladeIndex, channel) * (max - min)
    );
}

function RaisedBedFieldWeeds({
    blockIndex,
    level,
    orientation,
    positionIndex,
}: {
    blockIndex: number;
    level: VisibleRaisedBedWeedLevel;
    orientation: RaisedBedOrientation;
    positionIndex: number;
}) {
    const position = getRaisedBedFieldSurfacePosition({
        blockIndex,
        orientation,
        positionIndex,
        y: -0.72,
    });
    const bladeCount = level === 'heavy' ? 10 : 5;
    const seedPositionIndex = blockIndex * 9 + positionIndex;

    return (
        <group position={position}>
            {weedBladeIds.slice(0, bladeCount).map((bladeId, index) => {
                const height =
                    level === 'heavy'
                        ? weedRange(seedPositionIndex, index, 0, 0.052, 0.085)
                        : weedRange(seedPositionIndex, index, 0, 0.038, 0.062);
                const radius =
                    level === 'heavy'
                        ? weedRange(seedPositionIndex, index, 1, 0.005, 0.008)
                        : weedRange(seedPositionIndex, index, 1, 0.004, 0.006);
                const x = weedRange(
                    seedPositionIndex,
                    index,
                    2,
                    -weedFieldScatterRadius,
                    weedFieldScatterRadius,
                );
                const z = weedRange(
                    seedPositionIndex,
                    index,
                    3,
                    -weedFieldScatterRadius,
                    weedFieldScatterRadius,
                );
                const leanX = weedRange(
                    seedPositionIndex,
                    index,
                    4,
                    -0.18,
                    0.18,
                );
                const leanZ = weedRange(
                    seedPositionIndex,
                    index,
                    5,
                    -0.18,
                    0.18,
                );

                return (
                    <mesh
                        key={`weed-blade-${seedPositionIndex}-${bladeId}`}
                        position={[x, height / 2, z]}
                        rotation={[
                            leanX,
                            weedRange(
                                seedPositionIndex,
                                index,
                                6,
                                0,
                                Math.PI * 2,
                            ),
                            leanZ,
                        ]}
                    >
                        <coneGeometry args={[radius, height, 4]} />
                        <meshStandardMaterial
                            {...raisedBedAccessoryPalette.weed}
                        />
                    </mesh>
                );
            })}
        </group>
    );
}

function RaisedBedFieldAgrotextileCover({
    blockIndex,
    orientation,
    positionIndex,
}: {
    blockIndex: number;
    orientation: RaisedBedOrientation;
    positionIndex: number;
}) {
    const position = getRaisedBedFieldSurfacePosition({
        blockIndex,
        orientation,
        positionIndex,
        y: -0.704,
    });

    return (
        <group position={position}>
            <mesh
                position={[0, 0.004, 0]}
                rotation={[-Math.PI / 2, 0, 0]}
                renderOrder={4}
            >
                <planeGeometry args={[0.25, 0.25]} />
                <meshStandardMaterial
                    color={raisedBedAccessoryPalette.fabric.color}
                    depthWrite={false}
                    opacity={0.76}
                    polygonOffset
                    polygonOffsetFactor={-4}
                    roughness={raisedBedAccessoryPalette.fabric.roughness}
                    transparent
                />
            </mesh>
            <mesh position={[0, 0.012, -0.118]} renderOrder={5}>
                <boxGeometry args={[0.255, 0.008, 0.012]} />
                <meshStandardMaterial {...raisedBedAccessoryPalette.fabric} />
            </mesh>
            <mesh position={[0, 0.012, 0.118]} renderOrder={5}>
                <boxGeometry args={[0.255, 0.008, 0.012]} />
                <meshStandardMaterial {...raisedBedAccessoryPalette.fabric} />
            </mesh>
            <mesh position={[-0.118, 0.012, 0]} renderOrder={5}>
                <boxGeometry args={[0.012, 0.008, 0.255]} />
                <meshStandardMaterial {...raisedBedAccessoryPalette.fabric} />
            </mesh>
            <mesh position={[0.118, 0.012, 0]} renderOrder={5}>
                <boxGeometry args={[0.012, 0.008, 0.255]} />
                <meshStandardMaterial {...raisedBedAccessoryPalette.fabric} />
            </mesh>
            <mesh position={[0, 0.014, 0]} renderOrder={6}>
                <boxGeometry args={[0.22, 0.006, 0.008]} />
                <meshStandardMaterial {...raisedBedAccessoryPalette.fabric} />
            </mesh>
            <mesh position={[0, 0.015, 0]} renderOrder={6}>
                <boxGeometry args={[0.008, 0.006, 0.22]} />
                <meshStandardMaterial {...raisedBedAccessoryPalette.fabric} />
            </mesh>
        </group>
    );
}

function RaisedBedWholeAgrotextileCover({
    layout,
}: {
    layout: RaisedBedWholeAgrotextileCoverLayout;
}) {
    const halfWidth = layout.width / 2;
    const halfDepth = layout.depth / 2;

    return (
        <group position={layout.position}>
            <mesh
                position={[0, 0.004, 0]}
                rotation={[-Math.PI / 2, 0, 0]}
                renderOrder={4}
            >
                <planeGeometry args={[layout.width, layout.depth]} />
                <meshStandardMaterial
                    color={raisedBedAccessoryPalette.fabric.color}
                    depthWrite={false}
                    opacity={0.76}
                    polygonOffset
                    polygonOffsetFactor={-4}
                    roughness={raisedBedAccessoryPalette.fabric.roughness}
                    transparent
                />
            </mesh>
            <mesh position={[0, 0.012, -halfDepth]} renderOrder={5}>
                <boxGeometry
                    args={[
                        layout.width + wholeBedAgrotextileHemThickness,
                        0.008,
                        wholeBedAgrotextileHemThickness,
                    ]}
                />
                <meshStandardMaterial {...raisedBedAccessoryPalette.fabric} />
            </mesh>
            <mesh position={[0, 0.012, halfDepth]} renderOrder={5}>
                <boxGeometry
                    args={[
                        layout.width + wholeBedAgrotextileHemThickness,
                        0.008,
                        wholeBedAgrotextileHemThickness,
                    ]}
                />
                <meshStandardMaterial {...raisedBedAccessoryPalette.fabric} />
            </mesh>
            <mesh position={[-halfWidth, 0.012, 0]} renderOrder={5}>
                <boxGeometry
                    args={[
                        wholeBedAgrotextileHemThickness,
                        0.008,
                        layout.depth + wholeBedAgrotextileHemThickness,
                    ]}
                />
                <meshStandardMaterial {...raisedBedAccessoryPalette.fabric} />
            </mesh>
            <mesh position={[halfWidth, 0.012, 0]} renderOrder={5}>
                <boxGeometry
                    args={[
                        wholeBedAgrotextileHemThickness,
                        0.008,
                        layout.depth + wholeBedAgrotextileHemThickness,
                    ]}
                />
                <meshStandardMaterial {...raisedBedAccessoryPalette.fabric} />
            </mesh>
        </group>
    );
}

function RaisedBedFieldSupportVisual({
    blockIndex,
    orientation,
    positionIndex,
}: {
    blockIndex: number;
    orientation: RaisedBedOrientation;
    positionIndex: number;
}) {
    const position = getRaisedBedFieldSurfacePosition({
        blockIndex,
        orientation,
        positionIndex,
        y: -0.724,
    });

    return (
        <group position={position}>
            <mesh castShadow position={[0, 0.39, 0]} renderOrder={8}>
                <cylinderGeometry args={[0.018, 0.022, 0.78, 6]} />
                <meshStandardMaterial {...raisedBedAccessoryPalette.wood} />
            </mesh>
        </group>
    );
}

export function RaisedBedFields({
    blockId,
    blockIndex: requestedBlockIndex,
    blockOffset: requestedBlockOffset,
    currentGarden,
    raisedBed,
    visualRewards,
}: {
    blockId: string;
    blockIndex?: number;
    blockOffset?: number;
    currentGarden: CurrentGarden | null | undefined;
    raisedBed: CurrentGarden['raisedBeds'][number] | null;
    visualRewards: ReturnType<typeof useRaisedBedOperationVisualRewards>;
}) {
    const { renderDetails } = useGameSceneDetails();
    const isLocalSandbox = useGameState(
        (state) => state.localSandboxStorageKey !== null,
    );
    const { data: cart } = useShoppingCart(renderDetails && !isLocalSandbox);
    const orientation = raisedBed?.orientation ?? 'vertical';
    const blockIds =
        raisedBed && currentGarden
            ? getRaisedBedBlockIds(currentGarden, raisedBed.id)
            : [];

    // Bottom-right most block (last in position-sorted list) is offset 0;
    // other blocks get increasing offsets based on distance from bottom-right
    const blockIndex = requestedBlockIndex ?? blockIds.indexOf(blockId);
    const blockOffset =
        requestedBlockOffset ??
        Math.max(blockIds.length - 1 - blockIndex, 0) * 9;

    const cartItems = cart?.items.filter(
        (item) =>
            item.gardenId === currentGarden?.id &&
            item.raisedBedId === raisedBed?.id &&
            item.entityTypeName === 'plantSort' &&
            typeof item.positionIndex === 'number' &&
            item.positionIndex >= blockOffset &&
            item.positionIndex < blockOffset + 9,
    );

    const displayedFields = [
        ...(raisedBed?.fields?.filter(
            (field) =>
                isRaisedBedFieldOccupied(field) &&
                field.positionIndex >= blockOffset &&
                field.positionIndex < blockOffset + 9,
        ) || []),
        ...(cartItems?.map((item) => {
            if (item.positionIndex === null) return null;
            const field = {
                id: `cart-item-${item.id}`,
                positionIndex: item.positionIndex,
                plantSortId: Number(item.entityId),
            };
            return field;
        }) || []),
    ];

    if (!renderDetails) {
        return null;
    }

    const weedFieldVisuals = raisedBed
        ? Array.from({ length: 9 }, (_, localPositionIndex) => {
              const positionIndex = blockOffset + localPositionIndex;
              const field = raisedBed.fields.find(
                  (candidate) =>
                      candidate.active &&
                      candidate.positionIndex === positionIndex,
              );
              const weedLevel = resolveRaisedBedFieldWeedLevel({
                  fieldWeedState: field?.weedState,
                  raisedBedFieldId:
                      typeof field?.id === 'number' ? field.id : null,
                  raisedBedId: raisedBed.id,
                  raisedBedWeedState: raisedBed.weedState,
                  visualRewards,
              });

              return weedLevel
                  ? {
                        level: weedLevel,
                        positionIndex: localPositionIndex,
                    }
                  : null;
          }).filter(
              (
                  visual,
              ): visual is {
                  level: VisibleRaisedBedWeedLevel;
                  positionIndex: number;
              } => Boolean(visual),
          )
        : [];
    const protectiveCoverPositions = raisedBed
        ? resolveRaisedBedProtectiveCoverPositions({
              blockOffset,
              fields: raisedBed.fields,
              raisedBedId: raisedBed.id,
              visualRewards,
          })
        : [];
    const protectiveCoverPositionSet = new Set(protectiveCoverPositions);
    const hasRaisedBedProtectiveCover = raisedBed
        ? hasActiveRaisedBedProtectiveCover({
              raisedBedId: raisedBed.id,
              visualRewards,
          })
        : false;
    const wholeBedProtectiveCoverLayout =
        hasRaisedBedProtectiveCover &&
        currentGarden &&
        blockIds.length > 0 &&
        blockIndex === 0
            ? getRaisedBedWholeAgrotextileCoverLayout({
                  blockId,
                  blockIds,
                  garden: currentGarden,
                  orientation,
              })
            : null;
    const fieldProtectiveCoverPositions = hasRaisedBedProtectiveCover
        ? []
        : protectiveCoverPositions;
    const supportPositions = raisedBed
        ? resolveRaisedBedSupportPositions({
              blockOffset,
              fields: raisedBed.fields,
              raisedBedId: raisedBed.id,
              visualRewards,
          })
        : [];
    const visibleSupportPositions = supportPositions.filter(
        (positionIndex) => !protectiveCoverPositionSet.has(positionIndex),
    );
    const harvestPositions = raisedBed
        ? resolveRaisedBedHarvestPositions({
              blockOffset,
              fields: raisedBed.fields,
              raisedBedId: raisedBed.id,
              visualRewards,
          })
        : [];
    const visibleHarvestPositions = harvestPositions.filter(
        (positionIndex) => !protectiveCoverPositionSet.has(positionIndex),
    );
    const harvestPositionSet = new Set(visibleHarvestPositions);
    return (
        <>
            <RaisedBedSegmentHighlight
                blockIndex={blockIndex}
                blockOffset={blockOffset}
                raisedBed={raisedBed}
            />
            {weedFieldVisuals.map((visual) =>
                protectiveCoverPositionSet.has(visual.positionIndex) ? null : (
                    <RaisedBedFieldWeeds
                        key={`raised-bed-field-weed-${blockId}-${visual.positionIndex}`}
                        blockIndex={blockIndex}
                        level={visual.level}
                        orientation={orientation}
                        positionIndex={visual.positionIndex}
                    />
                ),
            )}
            {displayedFields.map((field) => {
                if (!field) return null;
                const localPositionIndex = field.positionIndex - blockOffset;

                if (protectiveCoverPositionSet.has(localPositionIndex)) {
                    return null;
                }

                return (
                    <RaisedBedPlantField
                        key={field.id}
                        field={{
                            ...field,
                            harvestedVisual:
                                harvestPositionSet.has(localPositionIndex),
                            positionIndex: localPositionIndex,
                            supportedVisual:
                                visibleSupportPositions.includes(
                                    localPositionIndex,
                                ),
                        }}
                        blockIndex={blockIndex}
                        orientation={orientation}
                    />
                );
            })}
            {visibleSupportPositions.map((positionIndex) => (
                <RaisedBedFieldSupportVisual
                    key={`raised-bed-field-support-${blockId}-${positionIndex}`}
                    blockIndex={blockIndex}
                    orientation={orientation}
                    positionIndex={positionIndex}
                />
            ))}
            {wholeBedProtectiveCoverLayout && (
                <RaisedBedWholeAgrotextileCover
                    layout={wholeBedProtectiveCoverLayout}
                />
            )}
            {fieldProtectiveCoverPositions.map((positionIndex) => (
                <RaisedBedFieldAgrotextileCover
                    key={`raised-bed-field-protective-cover-${blockId}-${positionIndex}`}
                    blockIndex={blockIndex}
                    orientation={orientation}
                    positionIndex={positionIndex}
                />
            ))}
        </>
    );
}
