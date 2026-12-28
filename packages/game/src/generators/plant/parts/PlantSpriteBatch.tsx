'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useReducer, useRef } from 'react';
import { type InstancedMesh, Vector3 } from 'three';
import { useSceneRenderRequest } from '../../../scene/SceneTime';
import { isWebGpuRenderer } from '../../../scene/sceneRenderer';
import { nativeGarden } from '../../../scene/webgpu/nativeGarden';
import { useGameState } from '../../../useGameState';
import { usePlantInstanceBufferMetrics } from '../hooks/usePlantInstanceBufferMetrics';
import { usePlantSway } from '../hooks/usePlantSway';
import type { getGeneratedPlantInstanceVariation } from '../lib/generatedPlantTemplates';
import { getPlantBillboardPrimitiveTriangleCount } from '../lib/plantMidBillboardMaterial';
import {
    getPlantSpriteView,
    type PlantSpriteAtlas,
    type PlantSpriteRequest,
} from '../lib/plantSpriteAtlas';
import {
    createPlantSpriteInstances,
    createWebGlPlantSpriteMaterial,
    type PlantSpriteItem,
    updatePlantSpriteInstances,
} from '../lib/plantSpriteInstances';
import { createPlantSpriteSelection } from '../lib/plantSpriteSelection';
import {
    PlantBillboardBatch,
    type PlantBillboardBatchItem,
} from './PlantBillboard';

type SpriteSource = PlantBillboardBatchItem & {
    request: PlantSpriteRequest;
    variation: ReturnType<typeof getGeneratedPlantInstanceVariation>;
};

/** Track the eight view sectors, never the individual frames of a rotation. */
export function usePlantCards({
    atlas,
    sources,
    level,
    debugName,
    cachedOnly = false,
}: {
    atlas?: PlantSpriteAtlas;
    sources: readonly SpriteSource[];
    level: 'far' | 'mid';
    debugName: string;
    cachedOnly?: boolean;
}) {
    const camera = useThree((state) => state.camera);
    const gameCamera = useGameState((state) => state.gameCamera);
    const avatar = useGameState((state) => state.gardenAvatarView);
    const requestRender = useSceneRenderRequest();
    const update = useRef<(() => void) | null>(null);
    const [revision, refresh] = useReducer((current: number) => current + 1, 0);
    const selection = useMemo(
        () =>
            atlas && level === 'mid'
                ? createPlantSpriteSelection(atlas, cachedOnly, refresh)
                : null,
        [atlas, cachedOnly, level],
    );
    // biome-ignore lint/correctness/useExhaustiveDependencies: worker completions and sector changes publish a new revision.
    const tiles = useMemo(
        () => selection?.preview(sources),
        [selection, sources, revision],
    );

    useLayoutEffect(() => () => selection?.dispose(), [selection]);
    useLayoutEffect(() => {
        if (!selection || !tiles) return;
        const direction = new Vector3();
        const readView = () => {
            camera.getWorldDirection(direction).negate();
            return getPlantSpriteView(
                Math.atan2(direction.x, direction.z),
                Math.asin(Math.min(1, Math.max(-1, direction.y))),
            );
        };
        selection.commit(sources, tiles, readView());
        if (!sources.length) return;
        // Same-count swaps only write instance buffers. Wake demand-driven
        // scenes even when no mesh prop changed and sway is disabled.
        if (!cachedOnly || tiles.some(Boolean)) requestRender('plant-sprites');
        const syncView = () => selection.rotate(readView());
        update.current = syncView;
        const unsubscribe = gameCamera?.subscribe(syncView);
        return () => {
            update.current = null;
            unsubscribe?.();
        };
    }, [
        selection,
        camera,
        gameCamera,
        sources,
        tiles,
        cachedOnly,
        requestRender,
    ]);
    useFrame(
        avatar !== 'overview' && atlas && level === 'mid' && sources.length
            ? () => update.current?.()
            : undefined,
        { priority: 90 },
    );
    return useMemo(() => {
        // Living plants breathe and sway; dead ones lie still on their own.
        const sprites: PlantSpriteItem[] = [];
        const deadSprites: PlantSpriteItem[] = [];
        const billboards: PlantBillboardBatchItem[] = [];
        sources.forEach((source, index) => {
            const tile = tiles?.[index];
            if (tile) {
                const dead = source.request.definition.condition === 'dead';
                (dead ? deadSprites : sprites).push({
                    tile,
                    scale: source.scale,
                    position: source.position,
                    tint: source.variation.leafColorMultiplier,
                    swayPhase: source.variation.swayPhaseRadians,
                });
            } else {
                billboards.push(source);
            }
        });
        const spriteCount = sprites.length + deadSprites.length;
        return {
            spriteCount,
            triangles:
                2 * spriteCount +
                getPlantBillboardPrimitiveTriangleCount(
                    level,
                    billboards.map((billboard) => billboard.summary),
                ),
            cards: (
                <>
                    {atlas && sprites.length > 0 && (
                        <PlantSpriteBatch items={sprites} atlas={atlas} />
                    )}
                    {atlas && deadSprites.length > 0 && (
                        <PlantSpriteBatch
                            animate={false}
                            items={deadSprites}
                            atlas={atlas}
                        />
                    )}
                    {billboards.length > 0 && (
                        <PlantBillboardBatch
                            billboards={billboards}
                            debugName={debugName}
                            level={level}
                        />
                    )}
                </>
            ),
        };
    }, [atlas, sources, tiles, debugName, level]);
}

function PlantSpriteBatch({
    animate = true,
    items,
    atlas,
}: {
    animate?: boolean;
    items: readonly PlantSpriteItem[];
    atlas: PlantSpriteAtlas;
}) {
    const ref = useRef<InstancedMesh | null>(null);
    const native = useThree((state) => isWebGpuRenderer(state.renderer));
    const sway = usePlantSway('raised-bed-sprites', {
        amplitude: 0.055,
        enabled: animate,
        speed: 1.1,
    });
    const material = useMemo(
        () =>
            native
                ? nativeGarden().createNativePlantSprite(sway, atlas.texture)
                : createWebGlPlantSpriteMaterial(sway, atlas.texture),
        [atlas, native, sway],
    );
    const instances = useMemo(
        () => createPlantSpriteInstances(items.length),
        [items.length],
    );
    usePlantInstanceBufferMetrics({
        extraAllocatedBytes: instances.data.array.byteLength,
        kind: 'billboard',
        liveCount: items.length,
        meshRef: ref,
    });
    useLayoutEffect(() => {
        if (ref.current)
            updatePlantSpriteInstances(ref.current, instances, items);
    }, [instances, items]);
    useLayoutEffect(() => () => instances.geometry.dispose(), [instances]);
    useEffect(() => () => material.dispose(), [material]);
    return (
        <instancedMesh
            ref={ref}
            name={`RaisedBedPlantSprites:mid:count:${items.length}`}
            args={[instances.geometry, undefined, items.length]}
            frustumCulled={false}
        >
            <primitive object={material} attach="material" />
        </instancedMesh>
    );
}
