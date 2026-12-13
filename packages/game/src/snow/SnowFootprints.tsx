import {
    createContext,
    type PropsWithChildren,
    useContext,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { Color, type InstancedMesh, Matrix4 } from 'three';
import {
    contactShadowMultiplyBlending,
    contactShadowTint,
    resolveContactShadowSnowCoverage,
} from '../scene/contactShadowStyle';
import type { GameQualityProfile } from '../scene/gameQuality';
import { useSceneBlockData } from '../scene/SceneBlockDataContext';
import { useSceneFrame } from '../scene/SceneFrameProvider';
import { useSceneTimeInvalidation } from '../scene/SceneTime';
import { useOptionalWeatherSurfaceUniformRegistry } from '../scene/WeatherSurfaceUniformProvider';
import type { GardenStack } from '../types/Stack';
import { useGameStateStore } from '../useGameState';
import {
    createSnowStride,
    createSnowTrackSurfaceReader,
    createSnowTracks,
    type FootKind,
    reducedSnowTrackLimit,
    type SnowContact,
    type StepSample,
    snowTrackLimit,
    snowTrackShapes,
} from './snowTrackState';

type StepChannel = { emit?: (contact: SnowContact) => void };
const SnowFootprintContext = createContext<StepChannel | null>(null);

export function SnowFootprintProvider({ children }: PropsWithChildren) {
    const channel = useMemo<StepChannel>(() => ({}), []);
    return (
        <SnowFootprintContext.Provider value={channel}>
            {children}
        </SnowFootprintContext.Provider>
    );
}

/** Each walker keeps its own cadence, and all walkers share the scene's mark budget. */
export function useSnowFootsteps(kind: FootKind) {
    const channel = useContext(SnowFootprintContext);
    return useMemo(() => {
        const step = createSnowStride(kind, (contact) =>
            channel?.emit?.(contact),
        );
        return (sample: StepSample) => {
            if (channel?.emit) step(sample);
        };
    }, [channel, kind]);
}

const tint = new Color(...contactShadowTint);
const ignoreRaycast = () => undefined;

export function SnowFootprints({
    quality,
    stacks,
    snowCoverage,
    snowfall,
}: {
    quality: GameQualityProfile;
    stacks: readonly GardenStack[];
    snowCoverage: number;
    snowfall: number;
}) {
    const data = useSceneBlockData();
    const local = useOptionalWeatherSurfaceUniformRegistry()?.localSnowCover;
    const channel = useContext(SnowFootprintContext);
    const meshRef = useRef<InstancedMesh>(null);
    const limit =
        quality.tier === 'low' || quality.tier === 'auto-constrained'
            ? reducedSnowTrackLimit
            : snowTrackLimit;
    const tracks = useMemo(() => createSnowTracks(limit), [limit]);
    const store = useGameStateStore();
    const readSurfaces = useMemo(
        () => createSnowTrackSurfaceReader(stacks, data),
        [stacks, data],
    );
    const conditions = useMemo(
        () => ({
            cover: resolveContactShadowSnowCoverage(
                snowCoverage,
                quality.snowOverlayMinCoverage,
            ),
            snowfall,
            local,
        }),
        [snowCoverage, quality.snowOverlayMinCoverage, snowfall, local],
    );
    const scratch = useMemo(
        () => ({ matrix: new Matrix4(), color: new Color() }),
        [],
    );
    const [active, setActive] = useState(false);
    useSceneTimeInvalidation('snow-footprints', active, 10);
    useLayoutEffect(() => {
        if (!channel) return;
        channel.emit = (contact) => {
            tracks.place(
                contact,
                readSurfaces(store.getState().activeDragPreview?.targets),
                conditions,
            );
            if (tracks.marks.length === 1) setActive(true);
        };
        return () => {
            channel.emit = undefined;
        };
    }, [channel, tracks, readSurfaces, store, conditions]);

    useSceneFrame((_, dt) => {
        const mesh = meshRef.current;
        if (!mesh) return;
        if (!tracks.marks.length && !active) return;
        const drag = store.getState().activeDragPreview;
        tracks.advance(
            dt,
            readSurfaces(drag?.targets),
            conditions,
            drag?.relative,
        );
        const { matrix, color } = scratch;
        let count = 0;
        for (const mark of tracks.marks) {
            const { dx, dz, riseX, riseZ } = mark;
            color.setRGB(1, 1, 1).lerp(tint, mark.remaining);
            for (const [side, forward, width, length] of snowTrackShapes[
                mark.kind
            ]) {
                const x = side * dz + forward * dx;
                const z = -side * dx + forward * dz;
                // The soles follow the local tangent plane on snow ramps.
                matrix.set(
                    dz * width,
                    -dx * length,
                    0,
                    mark.x + x,
                    (riseX * dz - riseZ * dx) * width,
                    -(riseX * dx + riseZ * dz) * length,
                    1,
                    mark.top + x * riseX + z * riseZ,
                    -dx * width,
                    -dz * length,
                    0,
                    mark.z + z,
                    0,
                    0,
                    0,
                    1,
                );
                mesh.setMatrixAt(count, matrix);
                mesh.setColorAt(count++, color);
            }
        }
        mesh.count = count;
        if (count === 0) {
            setActive(false);
            return;
        }
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });

    return (
        <instancedMesh
            name="SnowFootprints"
            ref={meshRef}
            args={[undefined, undefined, limit * snowTrackShapes.paw.length]}
            count={0}
            frustumCulled={false}
            raycast={ignoreRaycast}
        >
            <circleGeometry args={[1, 10]} />
            <meshBasicMaterial
                {...contactShadowMultiplyBlending}
                transparent
                toneMapped={false}
                depthWrite={false}
            />
        </instancedMesh>
    );
}
