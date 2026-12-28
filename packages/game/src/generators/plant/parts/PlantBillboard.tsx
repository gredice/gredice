'use client';

import { useThree } from '@react-three/fiber';
import {
    type PropsWithChildren,
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
} from 'react';
import * as THREE from 'three';
import { isWebGpuRenderer } from '../../../scene/sceneRenderer';
import { useSceneFrameJob } from '../../../scene/useSceneFrameJob';
import { nativeGarden } from '../../../scene/webgpu/nativeGarden';
import { useGameState } from '../../../useGameState';
import { usePlantInstanceBufferMetrics } from '../hooks/usePlantInstanceBufferMetrics';
import { usePlantSway } from '../hooks/usePlantSway';
import type { PlantCardUniforms } from '../lib/nativePlantBillboardMaterial';
import type { PlantCondition } from '../lib/plant-definition-types';
import {
    type BillboardInstanceItem,
    createPlantBillboardInstances,
    updatePlantBillboardInstances,
} from '../lib/plantBillboardInstances';
import type { PlantLodLevel } from '../lib/plantLod';
import {
    createPlantBillboardShapeUniforms,
    createWebGlPlantCardMaterials,
    getMidBillboardAccentCards,
    getMidBillboardSwayPhase,
    getPlantBillboardAccentSeed,
    getPlantBillboardClump,
    getPlantBillboardClumpAccent,
    midBillboardCardGeometry,
    PLANT_BILLBOARD_SHAPE,
    type PlantBillboardCard,
    type PlantBillboardShape,
} from '../lib/plantMidBillboardMaterial';

export interface PlantBillboardSummary {
    accentCenterY: number;
    accentColor?: string;
    accentRadius?: number;
    canopyCenterY: number;
    canopyWidth: number;
    condition?: PlantCondition;
    dominantColor: string;
    foliageColor: string;
    hasFoliage: boolean;
    height: number;
    stemColor: string;
    stemWidth: number;
}

interface PlantBillboardProps {
    animate?: boolean;
    level: Exclude<PlantLodLevel, 'near'>;
    seed: string;
    summary: PlantBillboardSummary;
}

export interface PlantBillboardBatchItem {
    position: readonly [number, number, number];
    scale: number;
    summary: PlantBillboardSummary;
}

interface PlantBillboardBatchProps {
    debugName?: string;
    level: Exclude<PlantLodLevel, 'near'>;
    billboards: PlantBillboardBatchItem[];
}

interface PlantBillboardAccent {
    color: string;
    /** Dot layout seed; batched cards take it from the sway phase instead. */
    seed: number;
    value: number;
}

interface BillboardInstanceMeshProps {
    animate?: boolean;
    condition: PlantCondition;
    debugName: string;
    items: BillboardInstanceItem[];
    shape: PlantBillboardShape;
    swaySeed: string;
}

function PlantCardMaterials({
    instanced = false,
    uniforms,
}: {
    instanced?: boolean;
    uniforms: PlantCardUniforms;
}) {
    const native = useThree((state) => isWebGpuRenderer(state.renderer));
    const materials = useMemo(
        () =>
            native
                ? [
                      nativeGarden().createNativePlantCard(
                          uniforms,
                          instanced,
                          false,
                      ),
                      nativeGarden().createNativePlantCard(
                          uniforms,
                          instanced,
                          true,
                      ),
                  ]
                : createWebGlPlantCardMaterials(uniforms),
        [instanced, native, uniforms],
    );
    useEffect(
        () => () => {
            for (const material of materials) material.dispose();
        },
        [materials],
    );
    return (
        <>
            {materials.map((material, pass) => (
                <primitive
                    key={material.uuid}
                    attach={`material-${pass}`}
                    object={material}
                />
            ))}
        </>
    );
}

function CameraFacingBillboard({ children }: PropsWithChildren) {
    const groupRef = useRef<THREE.Group>(null);
    const camera = useThree((state) => state.camera);
    const gameCamera = useGameState((state) => state.gameCamera);
    const gardenAvatarView = useGameState((state) => state.gardenAvatarView);

    const updateCameraFacing = useCallback(() => {
        groupRef.current?.quaternion.copy(camera.quaternion);
    }, [camera]);

    useLayoutEffect(() => {
        updateCameraFacing();

        if (!gameCamera) {
            return;
        }

        return gameCamera.subscribe(() => updateCameraFacing());
    }, [gameCamera, updateCameraFacing]);

    useSceneFrameJob(
        () => {
            if (gardenAvatarView !== 'overview') {
                updateCameraFacing();
            }
        },
        { priority: 90 },
    );

    return <group ref={groupRef}>{children}</group>;
}

function getStemCard(summary: PlantBillboardSummary): PlantBillboardCard {
    return {
        centerX: 0,
        centerY: summary.height * 0.42,
        halfHeight: Math.max(summary.height * 0.9, 0.2) / 2,
        halfWidth: Math.max(summary.stemWidth, 0.06) / 2,
    };
}

function getClumpColor(summary: PlantBillboardSummary) {
    return summary.hasFoliage ? summary.foliageColor : summary.dominantColor;
}

/** Produce or flower dots for a far clump, which has no accent cards. */
function getFarClumpAccent(
    summary: PlantBillboardSummary,
    seed = 0,
): PlantBillboardAccent | undefined {
    if (!summary.accentColor) {
        return undefined;
    }
    return {
        color: summary.accentColor,
        seed,
        value: getPlantBillboardClumpAccent(summary),
    };
}

function BillboardInstanceMesh({
    animate = true,
    condition,
    debugName,
    items,
    shape,
    swaySeed,
}: BillboardInstanceMeshProps) {
    const meshRef = useRef<THREE.InstancedMesh | null>(null);
    const instanceCapacity = items.length;
    const instances = useMemo(
        () => createPlantBillboardInstances(instanceCapacity, 'shared'),
        [instanceCapacity],
    );
    const swayUniforms = usePlantSway(swaySeed, {
        amplitude: 0.055,
        enabled: animate,
        speed: 1.1,
    });
    const uniforms = useMemo(
        () => ({
            ...swayUniforms,
            ...createPlantBillboardShapeUniforms(
                shape,
                undefined,
                undefined,
                condition,
            ),
            uTint: { value: new THREE.Color('#ffffff') },
        }),
        [condition, shape, swayUniforms],
    );
    usePlantInstanceBufferMetrics({
        extraAllocatedBytes: instances.data.array.byteLength,
        kind: 'billboard',
        liveCount: items.length,
        meshRef,
    });

    useLayoutEffect(() => {
        const mesh = meshRef.current;
        if (!mesh) {
            return;
        }

        updatePlantBillboardInstances(mesh, instances, items);
    }, [instances, items]);

    useLayoutEffect(() => instances.dispose, [instances]);

    return (
        <instancedMesh
            ref={meshRef}
            name={debugName}
            args={[instances.geometry, undefined, instanceCapacity]}
            frustumCulled={false}
        >
            <PlantCardMaterials instanced uniforms={uniforms} />
        </instancedMesh>
    );
}

function PlantBillboardLayer({
    billboards,
    condition,
    debugName,
    level,
}: Required<PlantBillboardBatchProps> & { condition: PlantCondition }) {
    // Living plants breathe and sway; dead ones lie still.
    const moving = condition !== 'dead';
    const clumpItems = useMemo(
        () =>
            billboards
                .filter(({ summary }) => level === 'far' || summary.hasFoliage)
                .map(({ position, scale, summary }) => ({
                    accent:
                        level === 'far'
                            ? getFarClumpAccent(summary)
                            : undefined,
                    card: getPlantBillboardClump(summary),
                    color: getClumpColor(summary),
                    position,
                    scale,
                    swayPhase: getMidBillboardSwayPhase(position),
                })),
        [billboards, level],
    );
    const stemItems = useMemo(
        () =>
            level === 'mid'
                ? billboards
                      .filter(({ summary }) => !summary.hasFoliage)
                      .map(({ position, scale, summary }) => ({
                          card: getStemCard(summary),
                          color: summary.stemColor,
                          swayPhase: 0,
                          position,
                          scale,
                      }))
                : [],
        [billboards, level],
    );
    const accentItems = useMemo(
        () =>
            level === 'mid'
                ? billboards.flatMap(({ position, scale, summary }) => {
                      const color = summary.accentColor;
                      if (!color) return [];
                      // The far clump lays its dots out with this same phase.
                      const swayPhase = getMidBillboardSwayPhase(position);
                      return getMidBillboardAccentCards(summary, swayPhase).map(
                          (card) => ({
                              card,
                              color,
                              position,
                              scale,
                              swayPhase,
                          }),
                      );
                  })
                : [],
        [billboards, level],
    );

    if (level === 'far') {
        return (
            <BillboardInstanceMesh
                animate={false}
                condition={condition}
                debugName={`${debugName}:far:count:${clumpItems.length}`}
                items={clumpItems}
                shape={PLANT_BILLBOARD_SHAPE.clump}
                swaySeed={`${debugName}:far`}
            />
        );
    }

    return (
        <group name={`${debugName}:mid:count:${billboards.length}`}>
            {stemItems.length > 0 && (
                <BillboardInstanceMesh
                    animate={false}
                    condition={condition}
                    debugName={`${debugName}:mid:stems:${stemItems.length}`}
                    items={stemItems}
                    shape={PLANT_BILLBOARD_SHAPE.stem}
                    swaySeed={`${debugName}:mid:stems`}
                />
            )}
            {clumpItems.length > 0 && (
                <BillboardInstanceMesh
                    animate={moving}
                    condition={condition}
                    debugName={`${debugName}:mid:foliage:${clumpItems.length}`}
                    items={clumpItems}
                    shape={PLANT_BILLBOARD_SHAPE.clump}
                    swaySeed={`${debugName}:mid`}
                />
            )}
            {accentItems.length > 0 && (
                <BillboardInstanceMesh
                    animate={moving}
                    condition={condition}
                    debugName={`${debugName}:mid:accents:${accentItems.length}`}
                    items={accentItems}
                    shape={PLANT_BILLBOARD_SHAPE.dot}
                    swaySeed={`${debugName}:mid`}
                />
            )}
        </group>
    );
}

/**
 * Far and mid crops are the same leafy clump, so changing between the two
 * never changes the silhouette. The far clump paints its produce or flower
 * dots in; the mid view adds sway, breathing and the dots as cards; a plant
 * without leaves shows its stem there. Dead plants are drawn on their own,
 * without a fresh cap and without motion.
 */
export function PlantBillboardBatch({
    debugName = 'PlantBillboardBatch',
    level,
    billboards,
}: PlantBillboardBatchProps) {
    const { dead, healthy } = useMemo(() => {
        const isDead = ({ summary }: PlantBillboardBatchItem) =>
            summary.condition === 'dead';
        return {
            dead: billboards.filter(isDead),
            healthy: billboards.filter((billboard) => !isDead(billboard)),
        };
    }, [billboards]);

    return (
        <>
            {healthy.length > 0 && (
                <PlantBillboardLayer
                    billboards={healthy}
                    condition="healthy"
                    debugName={debugName}
                    level={level}
                />
            )}
            {dead.length > 0 && (
                <PlantBillboardLayer
                    billboards={dead}
                    condition="dead"
                    debugName={`${debugName}:dead`}
                    level={level}
                />
            )}
        </>
    );
}

function PlantCardMesh({
    accent,
    card,
    color,
    condition,
    shape,
    swayUniforms,
}: {
    accent?: PlantBillboardAccent;
    card: PlantBillboardCard;
    color: string;
    condition?: PlantCondition;
    shape: PlantBillboardShape;
    swayUniforms: ReturnType<typeof usePlantSway>;
}) {
    const accentColor = accent?.color;
    const accentSeed = accent?.seed;
    const accentValue = accent?.value;
    const uniforms = useMemo(
        () => ({
            ...swayUniforms,
            ...createPlantBillboardShapeUniforms(
                shape,
                undefined,
                accentColor === undefined ||
                    accentSeed === undefined ||
                    accentValue === undefined
                    ? undefined
                    : {
                          color: accentColor,
                          seed: accentSeed,
                          value: accentValue,
                      },
                condition,
            ),
            uTint: { value: new THREE.Color(color) },
        }),
        [
            accentColor,
            accentSeed,
            accentValue,
            color,
            condition,
            shape,
            swayUniforms,
        ],
    );

    return (
        <mesh
            geometry={midBillboardCardGeometry}
            position={[card.centerX, card.centerY, 0]}
            scale={[card.halfWidth, card.halfHeight, 1]}
        >
            <PlantCardMaterials uniforms={uniforms} />
        </mesh>
    );
}

export function PlantBillboard({
    animate = true,
    level,
    seed,
    summary,
}: PlantBillboardProps) {
    const isMid = level === 'mid';
    const swayUniforms = usePlantSway(`${seed}:mid-billboard`, {
        amplitude: 0.055,
        breathSeed: seed,
        enabled: animate && isMid,
        speed: 1.1,
    });
    const accentSeed = useMemo(() => getPlantBillboardAccentSeed(seed), [seed]);
    const accentCards = isMid
        ? getMidBillboardAccentCards(summary, accentSeed)
        : [];

    return (
        <CameraFacingBillboard>
            {isMid && !summary.hasFoliage ? (
                <PlantCardMesh
                    card={getStemCard(summary)}
                    color={summary.stemColor}
                    shape={PLANT_BILLBOARD_SHAPE.stem}
                    swayUniforms={swayUniforms}
                />
            ) : (
                <PlantCardMesh
                    accent={
                        isMid
                            ? undefined
                            : getFarClumpAccent(summary, accentSeed)
                    }
                    card={getPlantBillboardClump(summary)}
                    color={getClumpColor(summary)}
                    condition={summary.condition}
                    shape={PLANT_BILLBOARD_SHAPE.clump}
                    swayUniforms={swayUniforms}
                />
            )}
            {summary.accentColor
                ? accentCards.map((card) => (
                      <PlantCardMesh
                          key={`${card.centerX}:${card.centerY}`}
                          card={card}
                          color={summary.accentColor ?? '#ffffff'}
                          shape={PLANT_BILLBOARD_SHAPE.dot}
                          swayUniforms={swayUniforms}
                      />
                  ))
                : null}
        </CameraFacingBillboard>
    );
}
