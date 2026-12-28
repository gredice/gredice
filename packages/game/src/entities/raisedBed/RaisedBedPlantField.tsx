import { calculatePlantsPerField } from '@gredice/js/plants';
import { useMemo, useRef } from 'react';
import type { Group } from 'three';
import { usePlantLodState } from '../../generators/plant/hooks/usePlantLod';
import { usePlantStyle } from '../../generators/plant/hooks/usePlantStyle';
import {
    calculateInGamePlantGeneration,
    getInGamePlantDefinition,
    getInGamePlantInstanceScale,
    getPlantMaturityWindowDays,
    resolveInGamePlantPreset,
} from '../../generators/plant/lib/inGamePlantPresets';
import { getApproximatePlantHeight } from '../../generators/plant/lib/plantRenderData';
import { useIsSandboxGarden } from '../../hooks/useCurrentGarden';
import { usePlantSortVisuals } from '../../hooks/usePlantSortVisuals';
import { useSnapshotTime } from '../../hooks/useSnapshotTime';
import { animated, useSpring } from '../../scene/sceneSpring';
import { useGameState } from '../../useGameState';
import {
    getGridPositionFromIndex,
    type RaisedBedOrientation,
} from '../../utils/raisedBedOrientation';
import { useGameGLTF } from '../../utils/useGameGLTF';
import { RaisedBedGeneratedPlantBatch } from './RaisedBedGeneratedPlantBatch';
import {
    type RaisedBedPlantLifeField,
    resolveRaisedBedPlantLife,
    resolveRaisedBedPlantVisualStage,
    shouldRenderRaisedBedPlant,
} from './raisedBedPlantVisualStatus';

export const mockPlantPresetLabelsBySortId: Record<number, string> = {
    219: 'pepper',
    226: 'cucumber',
    230: 'carrot',
    284: 'spinach',
    337: 'tomato',
    353: 'broccoli',
    357: 'lettuce',
    373: 'onion',
};

export function RaisedBedPlantField({
    field,
    orientation,
    blockIndex,
}: {
    field: RaisedBedPlantLifeField & {
        harvestedVisual?: boolean | null;
        positionIndex: number;
        plantSortId: number | null | undefined;
        plantSowDate?: string | null;
        supportedVisual?: boolean;
    };
    orientation: RaisedBedOrientation;
    blockIndex: number;
}) {
    const {
        harvestedVisual,
        positionIndex,
        plantSortId,
        plantSowDate,
        supportedVisual,
    } = field;
    const fieldGroupRef = useRef<Group | null>(null);
    const { data: visuals } = usePlantSortVisuals(
        plantSortId ? [plantSortId] : [],
    );
    const sortData = visuals?.[0];
    const isMock = useGameState((state) => state.isMock);
    const plantStyle = usePlantStyle();
    const isSandbox = useIsSandboxGarden();
    const currentTime = useSnapshotTime();
    const offsetX =
        orientation === 'vertical' ? 0.31 - blockIndex * 0.05 : 0.27;
    const offsetY =
        orientation === 'vertical' ? 0.27 : 0.27 + blockIndex * 0.05; // 0.285 is the distance between rows of blocks
    const multiplierX = orientation === 'vertical' ? 0.285 : 0.27;
    const multiplierY = orientation === 'vertical' ? 0.27 : 0.285;

    const { plantsPerRow, totalPlants } = calculatePlantsPerField(
        sortData?.seedingDistance ?? undefined,
        sortData?.name ??
            mockPlantPresetLabelsBySortId[plantSortId ?? 0] ??
            `Plant sort #${plantSortId?.toString() ?? 'unknown'}`,
    );
    const safePlantsPerRow = Math.max(plantsPerRow, 1);
    const seedsCount = totalPlants;
    const seedMap = [
        { multiplier: 0, offset: 0, scale: 2 },
        { multiplier: 0, offset: 0, scale: 2 },
        { multiplier: 0.13, offset: 0.03, scale: 1.8 },
        { multiplier: 0.09, offset: 0.025, scale: 1.6 },
        { multiplier: 0.07, offset: 0.0225, scale: 1.4 },
    ];
    const seedLayout = seedMap[safePlantsPerRow] ?? seedMap[seedMap.length - 1];
    const fieldSlots = useMemo(() => {
        return Array.from({ length: seedsCount }, (_, index) => {
            return [
                Math.floor(index / safePlantsPerRow) * seedLayout.multiplier -
                    safePlantsPerRow * seedLayout.offset,
                0,
                (index % safePlantsPerRow) * seedLayout.multiplier -
                    safePlantsPerRow * seedLayout.offset,
            ] as const;
        });
    }, [
        safePlantsPerRow,
        seedLayout.multiplier,
        seedLayout.offset,
        seedsCount,
    ]);
    const resolvedPlantPreset = useMemo(() => {
        return resolveInGamePlantPreset([
            sortData?.name,
            sortData?.plantName,
            sortData?.latinName,
            isMock || isSandbox
                ? mockPlantPresetLabelsBySortId[plantSortId ?? 0]
                : undefined,
        ]);
    }, [
        isMock,
        isSandbox,
        plantSortId,
        sortData?.name,
        sortData?.latinName,
        sortData?.plantName,
    ]);
    const maturityWindowDays = getPlantMaturityWindowDays({
        germinationWindowMax: sortData?.germinationWindowMax ?? undefined,
        growthWindowMax: sortData?.growthWindowMax ?? undefined,
    });
    const plantLife = resolveRaisedBedPlantLife(field, currentTime);
    const plantGeneration =
        plantSowDate && resolvedPlantPreset
            ? calculateInGamePlantGeneration({
                  currentTime: plantLife.grownUntil,
                  sowDate: plantSowDate,
                  lifecycleWindowDays: maturityWindowDays,
                  growthMultiplier: resolvedPlantPreset.growthMultiplier,
                  plantStatus: plantLife.status,
              })
            : 0;
    const shouldRenderGeneratedPlants =
        Boolean(resolvedPlantPreset) &&
        shouldRenderRaisedBedPlant({
            plantSowDate,
            plantStatus: field.plantStatus,
        });
    const plantInstanceScale = resolvedPlantPreset
        ? getInGamePlantInstanceScale(resolvedPlantPreset, safePlantsPerRow)
        : 0;
    const plantDefinition = resolvedPlantPreset
        ? getInGamePlantDefinition(
              resolvedPlantPreset,
              supportedVisual === true,
              plantStyle,
              plantLife.condition,
          )
        : null;
    const plantVisualStage = plantDefinition
        ? resolveRaisedBedPlantVisualStage({
              generation: plantGeneration,
              harvestedVisual,
              plantDefinition,
              plantStatus: plantLife.status,
          })
        : null;
    const approximateFieldPlantHeight = plantDefinition
        ? getApproximatePlantHeight(plantDefinition) * plantInstanceScale
        : 0.25;
    const fieldLod = usePlantLodState(
        fieldGroupRef,
        approximateFieldPlantHeight,
        {
            cullOffscreen: true,
            visibilityMargin: 0.24,
        },
    );
    const generatedPlantInstances = useMemo(() => {
        if (!resolvedPlantPreset) {
            return [];
        }

        return fieldSlots.map((position, index) => ({
            generation: plantVisualStage?.generation ?? plantGeneration,
            position: [position[0], 0.02, position[2]] as const,
            scale: plantInstanceScale,
            seed: `${plantSortId ?? 'sort'}:${positionIndex}:${blockIndex}:${index}`,
        }));
    }, [
        blockIndex,
        fieldSlots,
        plantInstanceScale,
        plantSortId,
        positionIndex,
        plantGeneration,
        plantVisualStage?.generation,
        resolvedPlantPreset,
    ]);

    const seedColor = plantSowDate ? '#4b3223' : '#6495ED';
    const seedOpacityToMax = useSpring({
        from: { opacity: 1 },
        to: [{ opacity: 0.5 }, { opacity: 1 }],
        duration: 1000,
        loop: true,
        cancel: Boolean(plantSowDate),
    });
    const seedOpacity = plantSowDate ? 0.72 : seedOpacityToMax.opacity;

    // TODO: Move to seed block/part
    const { nodes } = useGameGLTF('Seed');
    const { row, col } = getGridPositionFromIndex(positionIndex, orientation);
    const fieldPosition = [
        col * multiplierX - offsetX,
        -0.75,
        (2 - row) * multiplierY - offsetY,
    ] as const;

    // If no plant sort is defined, don't render
    if (!plantSortId) {
        return null;
    }

    return (
        <group ref={fieldGroupRef} position={fieldPosition}>
            {fieldLod.visible ? (
                shouldRenderGeneratedPlants && resolvedPlantPreset ? (
                    <RaisedBedGeneratedPlantBatch
                        definition={
                            plantDefinition ?? resolvedPlantPreset.definition
                        }
                        flowerGrowth={plantVisualStage?.flowerGrowth}
                        fruitGrowth={plantVisualStage?.fruitGrowth}
                        instances={generatedPlantInstances}
                        lodLevel={fieldLod.level}
                        showFlowers={plantVisualStage?.showFlowers}
                        showProduce={plantVisualStage?.showProduce}
                    />
                ) : (
                    fieldSlots.map((position) => {
                        const slotKey = `${plantSortId ?? 'sort'}:${positionIndex}:${position[0].toFixed(3)}:${position[2].toFixed(3)}`;

                        return (
                            <mesh
                                key={slotKey}
                                castShadow
                                receiveShadow
                                position={position}
                                scale={seedLayout.scale}
                                geometry={nodes.Seed.geometry}
                            >
                                <animated.meshStandardMaterial
                                    color={seedColor}
                                    opacity={seedOpacity}
                                    roughness={0.95}
                                    transparent
                                />
                            </mesh>
                        );
                    })
                )
            ) : null}
        </group>
    );
}
