'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { type InstancedMesh, Vector3 } from 'three';
import { useSceneRenderRequest } from '../../../scene/SceneTime';
import { isWebGpuRenderer } from '../../../scene/sceneRenderer';
import { useGameState } from '../../../useGameState';
import { usePlantInstanceBufferMetrics } from '../hooks/usePlantInstanceBufferMetrics';
import { usePlantSway } from '../hooks/usePlantSway';
import type { getGeneratedPlantInstanceVariation } from '../lib/generatedPlantTemplates';
import { createNativePlantSprite } from '../lib/nativePlantBillboardMaterial';
import { getPlantBillboardPrimitiveTriangleCount } from '../lib/plantMidBillboardMaterial';
import {
    getPlantSpriteView,
    type PlantSpriteAtlas,
    type PlantSpriteLease,
    type PlantSpriteRequest,
    type PlantSpriteTile,
} from '../lib/plantSpriteAtlas';
import {
    createPlantSpriteInstances,
    createWebGlPlantSpriteMaterial,
    type PlantSpriteItem,
    updatePlantSpriteInstances,
} from '../lib/plantSpriteInstances';
import {
    PlantBillboardBatch,
    type PlantBillboardBatchItem,
} from './PlantBillboard';

type SpriteSource = PlantBillboardBatchItem & {
    request: PlantSpriteRequest;
    variation: ReturnType<typeof getGeneratedPlantInstanceVariation>;
};
type TileSnapshot = {
    sources: readonly SpriteSource[];
    tiles: (PlantSpriteTile | null)[];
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
    const [snapshot, setSnapshot] = useState<TileSnapshot | null>(null);
    useLayoutEffect(() => {
        if (!atlas || level === 'far' || !sources.length) {
            setSnapshot(null);
            return;
        }
        const direction = new Vector3();
        let view: ReturnType<typeof getPlantSpriteView> | undefined;
        let leases: PlantSpriteLease[] = [];
        const refresh = () => {
            const tiles = leases.map((lease) => lease.tile);
            // A promotion with no cached views already displays the right
            // fallback. Avoid another full commit just to publish nulls.
            if (cachedOnly && !tiles.some(Boolean)) {
                setSnapshot(null);
                return;
            }
            setSnapshot({ sources, tiles });
            requestRender('plant-sprites');
        };
        const syncView = () => {
            camera.getWorldDirection(direction).negate();
            const next = getPlantSpriteView(
                Math.atan2(direction.x, direction.z),
                Math.asin(Math.min(1, Math.max(-1, direction.y))),
            );
            if (
                next.azimuth === view?.azimuth &&
                next.elevation === view.elevation
            )
                return;
            view = next;
            for (const lease of leases) lease.release();
            leases = sources.map(({ request }) =>
                atlas.acquire({ ...request, ...next }, refresh, cachedOnly),
            );
            refresh();
        };
        syncView();
        update.current = syncView;
        const unsubscribe = gameCamera?.subscribe(syncView);
        return () => {
            update.current = null;
            unsubscribe?.();
            for (const lease of leases) lease.release();
        };
    }, [atlas, camera, gameCamera, sources, requestRender, level, cachedOnly]);
    useFrame(
        avatar !== 'overview' && atlas && level === 'mid' && sources.length
            ? () => update.current?.()
            : undefined,
        { priority: 90 },
    );
    // Keep the previous source/tile pairs together until the next layout
    // effect. A warm pan or promotion then updates the mounted sprite batch
    // directly, without rebuilding all fallback meshes for one commit.
    const active = atlas && level === 'mid' && sources.length ? snapshot : null;
    const displayed = active?.sources ?? sources;
    return useMemo(() => {
        const sprites: PlantSpriteItem[] = [];
        const billboards: PlantBillboardBatchItem[] = [];
        displayed.forEach((source, index) => {
            const tile = active?.tiles[index];
            if (tile) {
                sprites.push({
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
        return {
            spriteCount: sprites.length,
            triangles:
                2 * sprites.length +
                getPlantBillboardPrimitiveTriangleCount(
                    level,
                    billboards.map((billboard) => billboard.summary),
                ),
            cards: (
                <>
                    {atlas && sprites.length > 0 && (
                        <PlantSpriteBatch items={sprites} atlas={atlas} />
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
    }, [active, atlas, displayed, debugName, level]);
}

function PlantSpriteBatch({
    items,
    atlas,
}: {
    items: readonly PlantSpriteItem[];
    atlas: PlantSpriteAtlas;
}) {
    const ref = useRef<InstancedMesh | null>(null);
    const native = useThree((state) => isWebGpuRenderer(state.renderer));
    const sway = usePlantSway('raised-bed-sprites', {
        amplitude: 0.055,
        speed: 1.1,
    });
    const material = useMemo(
        () =>
            native
                ? createNativePlantSprite(sway, atlas.texture)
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
