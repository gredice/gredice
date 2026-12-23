import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
    Color,
    Frustum,
    Matrix4,
    OrthographicCamera,
    Sphere,
    Vector3,
} from 'three';
import { useEntityBlockInstances } from '../entities/EntityInstancesBlock';
import { getAutumnGroundBlocks } from '../entities/groundDecorations/autumnGroundPlacements';
import { useAutumnState } from '../hooks/useAutumnState';
import { useLiveTime } from '../hooks/useLiveTime';
import type { Stack } from '../types/Stack';
import { useGameState } from '../useGameState';
import { useAutumnSources } from './AutumnSources';
import { getAutumnAccumulationYear } from './autumnAccumulation';
import {
    autumnGustCaps,
    createAutumnGustAnchors,
    createAutumnGustLeafDescriptor,
    resolveAutumnGustCount,
    sampleAutumnGustWindow,
    secondsUntilNextAutumnGust,
} from './autumnLeafGusts';
import {
    autumnLeafCaps,
    canShedAutumnLeaves,
    createAutumnLeafDescriptor,
    resolveAutumnLeafCount,
    writeAutumnLeafSourceCounts,
} from './autumnLeafMotion';
import { createAutumnLeafMesh } from './autumnLeafMotionShader';
import { autumnLeafSummerColor, getAutumnLeafColor } from './autumnPalette';
import { updateGameProfileMetadata } from './gameProfileMetadata';
import type { GameQualityProfileTier } from './gameQuality';
import { useSceneFrame } from './SceneFrameProvider';
import {
    useSceneDeadline,
    useSceneFixedTimeSeconds,
    useSceneRenderRequest,
    useSceneRuntimeVisible,
    useSceneTimeInvalidation,
    useSceneTimeUniform,
} from './SceneTime';
import { isWebGpuRenderer } from './sceneRenderer';
import { useWeatherReducedMotion } from './weather/useWeatherReducedMotion';
import { resolveWindClass, resolveWindVector } from './weather/windClass';

export function AutumnLeaves({
    tier,
    stacks,
    gardenId,
    windSpeed = 0,
    windDirection = 0,
    rain = 0,
    snow = 0,
    enabled = true,
}: {
    tier: GameQualityProfileTier;
    stacks?: Stack[];
    gardenId?: number;
    windSpeed?: number;
    windDirection?: number;
    rain?: number;
    snow?: number;
    enabled?: boolean;
}) {
    const sources = useAutumnSources();
    const autumn = useAutumnState();
    // The one reduced-motion switch every weather layer shares.
    const reducedMotion = useWeatherReducedMotion();
    const snowCoverage = useGameState((state) => state.snowCoverage);
    const year = getAutumnAccumulationYear(useLiveTime());
    const exposedBlocks = useMemo(
        () => getAutumnGroundBlocks(stacks),
        [stacks],
    );
    const exposedNames = useMemo(
        () => [...new Set(exposedBlocks.map(({ block }) => block.name))],
        [exposedBlocks],
    );
    const groundInstances = useEntityBlockInstances({
        stacks,
        names: exposedNames,
        yOffset: 0.2,
    });
    const gustAnchors = useMemo(() => {
        const treePosition = new Vector3();
        const trees = sources.map(({ id, object }) => {
            object.getWorldPosition(treePosition);
            return { id, x: treePosition.x, z: treePosition.z };
        });
        return createAutumnGustAnchors({
            instances: groundInstances ?? [],
            exposedBlockIds: new Set(
                exposedBlocks.map(({ block }) => block.id),
            ),
            trees,
            gardenId,
            year,
        });
    }, [exposedBlocks, gardenId, groundInstances, sources, year]);
    const visible = useSceneRuntimeVisible();
    const fixedTime = useSceneFixedTimeSeconds();
    const time = useSceneTimeUniform();
    const [gustClockOriginMs] = useState(() => performance.now());
    const requestRender = useSceneRenderRequest();
    const capacity = autumnLeafCaps[tier];
    const gustCount = resolveAutumnGustCount({
        tier,
        windSpeed,
        rain,
        snow: Math.max(snow, snowCoverage),
        settledLeafAmount: autumn.settledLeafAmount,
        anchorCount: gustAnchors.length,
        enabled: enabled && !reducedMotion,
    });
    // Bare trees still anchor settled leaves and gusts on the ground.
    const fallingSources = useMemo(
        () =>
            sources.filter((source) =>
                canShedAutumnLeaves(source, autumn.leafRetention),
            ),
        [sources, autumn.leafRetention],
    );
    const count = resolveAutumnLeafCount(
        tier,
        fallingSources.length,
        autumn.fallingLeafIntensity,
        windSpeed,
        enabled,
    );
    const perTree = resolveAutumnLeafCount(
        tier,
        1,
        autumn.fallingLeafIntensity,
        windSpeed,
        enabled,
    );
    const webgpu = useThree((state) => isWebGpuRenderer(state.renderer));
    const leafMesh = useMemo(
        () => createAutumnLeafMesh(capacity, webgpu),
        [capacity, webgpu],
    );
    const { mesh } = leafMesh;
    useLayoutEffect(() => {
        const wind = resolveWindVector(
            Number.isFinite(windDirection) ? windDirection : 0,
        );
        leafMesh.wind.value.set(wind.x, wind.z);
        leafMesh.windClass.value = resolveWindClass({ windSpeed });
    }, [leafMesh, windDirection, windSpeed]);
    const descriptors = useMemo(
        () =>
            fallingSources.map((source) => ({
                source,
                origin: new Vector3(),
                leaves: Array.from({ length: 8 }, (_, index) => ({
                    motion: createAutumnLeafDescriptor(source.id, index),
                    color: getAutumnLeafColor(
                        new Color(autumnLeafSummerColor),
                        autumn.foliageColorProgress,
                        `${source.id}:${index}`,
                    ),
                })),
            })),
        [fallingSources, autumn.foliageColorProgress],
    );
    const gustColors = useMemo(
        () =>
            gustAnchors.map((anchor) =>
                Array.from({ length: autumnGustCaps[tier] }, (_, index) =>
                    getAutumnLeafColor(
                        new Color(autumnLeafSummerColor),
                        autumn.foliageColorProgress,
                        `${anchor.id}:${index}`,
                    ),
                ),
            ),
        [gustAnchors, autumn.foliageColorProgress, tier],
    );
    const scratch = useMemo(() => {
        const visibleIndices: number[] = [];
        const visibleGustIndices: number[] = [];
        const allocations: number[] = [];
        return {
            visibleIndices,
            visibleGustIndices,
            allocations,
            lastGustCount: 0,
            peakGustCount: 0,
            frustum: new Frustum(),
            matrix: new Matrix4(),
            sphere: new Sphere(new Vector3(), 2.5),
        };
    }, []);
    const packedLayout = useRef<{
        mesh: typeof mesh;
        descriptors: typeof descriptors;
        gustAnchor: (typeof gustAnchors)[number] | undefined;
        gustColors: typeof gustColors;
        gustEvent: number | undefined;
        gustCount: number;
        perTree: number;
    }>(null);
    const [gustWindowActive, setGustWindowActive] = useState(false);
    const [nextGustAtMs, setNextGustAtMs] = useState<number | null>(null);
    const gustOnly =
        visible && fixedTime === undefined && count === 0 && gustCount > 0;
    useSceneTimeInvalidation(
        'autumn-leaves',
        visible &&
            fixedTime === undefined &&
            (count > 0 || (gustOnly && gustWindowActive)),
    );
    useSceneDeadline({
        callback: () => {
            setNextGustAtMs(null);
            setGustWindowActive(true);
            requestRender('autumn-gust-start');
        },
        deadlineMs: nextGustAtMs,
        enabled: gustOnly && !gustWindowActive,
        owner: 'autumn-gust-next-window',
    });
    useEffect(() => {
        if (!gustOnly) {
            setGustWindowActive(false);
            setNextGustAtMs(null);
        }
    }, [gustOnly]);
    // A changed input needs one frame to update the mesh and its next deadline.
    // A hidden scene has no use for it, and asks again once it is visible.
    // biome-ignore lint/correctness/useExhaustiveDependencies: Each value deliberately invalidates the scene frame.
    useEffect(() => {
        if (visible) requestRender('autumn-leaves-change');
    }, [
        count,
        fixedTime,
        gustCount,
        descriptors,
        gustAnchors,
        gustColors,
        requestRender,
        visible,
        windDirection,
        windSpeed,
    ]);
    useEffect(
        () => () => {
            mesh.geometry.dispose();
            mesh.material.dispose();
        },
        [mesh],
    );
    // Reset telemetry when the scene switches garden or autumn year.
    // biome-ignore lint/correctness/useExhaustiveDependencies: Garden and year identity deliberately reset the recorded peak.
    useEffect(() => {
        scratch.peakGustCount = 0;
        updateGameProfileMetadata({ autumnGustPeakCount: 0 });
    }, [gardenId, scratch, year]);
    useEffect(() => {
        updateGameProfileMetadata({
            autumnLeafCapacity: capacity,
            autumnGustCapacity: autumnGustCaps[tier],
        });
        return () =>
            updateGameProfileMetadata({
                autumnLeafCapacity: 0,
                autumnLeafCount: 0,
                autumnGustCapacity: 0,
                autumnGustCount: 0,
                autumnGustPeakCount: 0,
            });
    }, [capacity, tier]);
    useSceneFrame(({ camera }) => {
        // The R3F clock pauses between demand-driven frames. Live gusts need
        // elapsed wall time so a deadline can wake the next window precisely.
        const gustTime =
            fixedTime ?? (performance.now() - gustClockOriginMs) / 1000;
        const gustWindow =
            visible && gustCount > 0
                ? sampleAutumnGustWindow(
                      gustTime,
                      gardenId,
                      year,
                      gustAnchors.length,
                  )
                : null;
        if (gustOnly) {
            const activeWindow = gustWindow !== null;
            if (gustWindowActive !== activeWindow)
                setGustWindowActive(activeWindow);
            if (activeWindow && nextGustAtMs !== null) setNextGustAtMs(null);
            if (!activeWindow && nextGustAtMs === null) {
                const waitSeconds = secondsUntilNextAutumnGust(gustTime);
                if (waitSeconds !== null)
                    setNextGustAtMs(
                        performance.now() + waitSeconds * 1000 + 20,
                    );
            }
        }
        if (gustWindow || (visible && count > 0)) {
            scratch.frustum.setFromProjectionMatrix(
                scratch.matrix.multiplyMatrices(
                    camera.projectionMatrix,
                    camera.matrixWorldInverse,
                ),
            );
        }
        const checkDistance = !(camera instanceof OrthographicCamera);
        let gustAnchorIndex = -1;
        if (gustWindow) {
            scratch.sphere.radius = 0.9;
            scratch.visibleGustIndices.length = 0;
            for (const [index, anchor] of gustAnchors.entries()) {
                scratch.sphere.center.set(anchor.x, anchor.y, anchor.z);
                if (
                    scratch.frustum.intersectsSphere(scratch.sphere) &&
                    (!checkDistance ||
                        camera.position.distanceToSquared(
                            scratch.sphere.center,
                        ) <= 900)
                )
                    scratch.visibleGustIndices.push(index);
            }
            if (scratch.visibleGustIndices.length > 0)
                gustAnchorIndex =
                    scratch.visibleGustIndices[
                        gustWindow.anchorIndex %
                            scratch.visibleGustIndices.length
                    ];
        }
        const gustAnchor = gustAnchors[gustAnchorIndex];
        const visibleGust = gustAnchor ? gustCount : 0;
        const gustEvent = gustAnchor ? gustWindow?.eventIndex : undefined;
        const previous = packedLayout.current;
        let layoutChanged =
            previous === null ||
            previous.mesh !== mesh ||
            previous.descriptors !== descriptors ||
            previous.perTree !== perTree ||
            previous.gustAnchor !== gustAnchor ||
            previous.gustEvent !== gustEvent ||
            previous.gustCount !== visibleGust ||
            previous.gustColors !== gustColors;

        const { visibleIndices } = scratch;
        let visibleSources = 0;
        if (visible && count > 0) {
            scratch.sphere.radius = 2.5;
            for (let index = 0; index < descriptors.length; index++) {
                const { source, origin } = descriptors[index];
                if (!source.object.visible) continue;
                const { x, y, z } = origin;
                source.object.getWorldPosition(origin);
                scratch.sphere.center.copy(origin);
                if (
                    (checkDistance &&
                        camera.position.distanceToSquared(origin) > 900) ||
                    !scratch.frustum.intersectsSphere(scratch.sphere)
                )
                    continue;

                // Placement springs can move a source without changing
                // which emitters are in view.
                layoutChanged ||=
                    visibleIndices[visibleSources] !== index ||
                    origin.x !== x ||
                    origin.y !== y ||
                    origin.z !== z;
                visibleIndices[visibleSources++] = index;
            }
        }
        layoutChanged ||= visibleIndices.length !== visibleSources;
        visibleIndices.length = visibleSources;

        let active = mesh.geometry.instanceCount;
        if (layoutChanged) {
            active = 0;
            packedLayout.current = {
                mesh,
                descriptors,
                perTree,
                gustAnchor,
                gustColors,
                gustEvent,
                gustCount: visibleGust,
            };
            writeAutumnLeafSourceCounts(
                scratch.allocations,
                visibleSources,
                perTree,
                capacity - visibleGust,
            );
            const { spawn, motion, phase, color } = leafMesh;
            for (const [
                visibleIndex,
                descriptorIndex,
            ] of visibleIndices.entries()) {
                const { source, origin, leaves } = descriptors[descriptorIndex];
                const bush = source.kind === 'bush';
                for (
                    let index = 0;
                    index < scratch.allocations[visibleIndex];
                    index++
                ) {
                    const leaf = leaves[index];
                    const { x, z, rotation, duration } = leaf.motion;
                    spawn.setXYZW(
                        active,
                        origin.x,
                        origin.y + (bush ? 0 : -0.5),
                        origin.z,
                        bush ? 0.5 : 1.75,
                    );
                    motion.setXYZW(active, x, z, rotation, duration);
                    phase.setX(active, leaf.motion.phase);
                    color.setXYZ(
                        active++,
                        leaf.color.r,
                        leaf.color.g,
                        leaf.color.b,
                    );
                }
            }
            if (gustAnchor && gustEvent !== undefined) {
                const id = `${gustAnchor.id}:${gustEvent}`;
                for (let index = 0; index < visibleGust; index++) {
                    const seed = createAutumnGustLeafDescriptor(id, index);
                    const tint = gustColors[gustAnchorIndex][index];
                    spawn.setXYZW(
                        active,
                        gustAnchor.x,
                        gustAnchor.y,
                        gustAnchor.z,
                        0,
                    );
                    motion.setXYZW(active, seed.x, seed.z, seed.rotation, 0);
                    phase.setX(active, seed.phase);
                    color.setXYZ(active++, tint.r, tint.g, tint.b);
                }
            }
            leafMesh.upload(active);
        }
        leafMesh.time.value = time.value;
        leafMesh.gustProgress.value = gustWindow?.progress ?? 0;
        scratch.peakGustCount = Math.max(scratch.peakGustCount, visibleGust);
        if (
            mesh.geometry.instanceCount !== active ||
            scratch.lastGustCount !== visibleGust
        )
            updateGameProfileMetadata({
                autumnLeafCount: active,
                autumnGustCount: visibleGust,
                autumnGustPeakCount: scratch.peakGustCount,
            });
        scratch.lastGustCount = visibleGust;
        mesh.geometry.instanceCount = active;
        mesh.visible = active > 0;
    });
    return <primitive object={mesh} dispose={null} />;
}
