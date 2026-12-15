import { useThree } from '@react-three/fiber';
import { useContext, useMemo, useRef } from 'react';
import {
    DataTexture,
    LinearFilter,
    MathUtils,
    type Mesh,
    MeshStandardMaterial,
    RepeatWrapping,
    SRGBColorSpace,
} from 'three';
import { usePlantModel } from '../hooks/usePlantModel';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { resolveGameQualityProfile } from '../scene/gameQuality';
import { useSceneFrame } from '../scene/SceneFrameProvider';
import {
    useSceneFixedTimeSeconds,
    useSceneTimeInvalidation,
    useSceneTimeUniform,
} from '../scene/SceneTime';
import { animated } from '../scene/sceneSpring';
import { seasonalEmissive, seasonalRoles } from '../scene/seasonalRoles';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { useGameState } from '../useGameState';
import { useStackHeight } from '../utils/getStackHeight';
import { useGameGLTF } from '../utils/useGameGLTF';
import { EntityPreviewContext } from './helpers/EntityPreviewContext';
import { GardenNightLight } from './helpers/GardenNightLight';
import { useAnimatedEntityRotation } from './helpers/useAnimatedEntityRotation';
import { WeatheredEntityPart } from './helpers/WeatheredEntityPart';
import {
    createSharedTerrainRimResources,
    useSharedTerrainRimResource,
} from './terrainRim/terrainRimSharedResources';
import { WinterTerrain } from './WinterTerrain';
import {
    getWinterAuroraGlow,
    getWinterShimmer,
    winterCandleLights,
} from './winterLighting';
import { getWinterPropParts } from './winterPropParts';

const auroraMaterials = createSharedTerrainRimResources<MeshStandardMaterial>(
    (material) => {
        material.emissiveMap?.dispose();
        material.dispose();
    },
);

function channels(hex: string) {
    return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
}

/**
 * The light of the band, laid over its UVs: across it (u) the glow rises
 * from nothing at the edge through teal and violet and falls back to
 * nothing, so it has no outline; along it (v) brighter patches repeat, and
 * scrolling them makes the shimmer.
 */
function createAuroraGlowMap() {
    const width = 8;
    const height = 32;
    const teal = channels(seasonalRoles.auroraTeal.screen);
    const violet = channels(seasonalRoles.auroraViolet.screen);
    const data = new Uint8Array(width * height * 4);
    for (let row = 0; row < height; row++) {
        const patch =
            0.78 + 0.22 * Math.sin(((row + 0.5) / height) * Math.PI * 4);
        for (let column = 0; column < width; column++) {
            const u = (column + 0.5) / width;
            const strength = Math.sin(Math.PI * u) ** 1.5 * patch;
            const mix = MathUtils.smoothstep(u, 0.3, 0.7);
            for (let channel = 0; channel < 3; channel++) {
                data[(row * width + column) * 4 + channel] =
                    MathUtils.lerp(teal[channel], violet[channel], mix) *
                    strength;
            }
            data[(row * width + column) * 4 + 3] = 255;
        }
    }
    const map = new DataTexture(data, width, height);
    map.colorSpace = SRGBColorSpace;
    map.magFilter = LinearFilter;
    map.minFilter = LinearFilter;
    map.wrapT = RepeatWrapping;
    map.needsUpdate = true;
    return map;
}

function Aurora() {
    const { nodes } = useGameGLTF('WinterMagicIce');
    const sceneId = useThree((state) => state.scene.uuid);
    const preview = useContext(EntityPreviewContext);
    const night = useGameState((state) =>
        getWinterAuroraGlow(state.timeOfDay, preview),
    );
    const quality = useGameState((state) => state.gameQualitySetting);
    const custom = useGameState((state) => state.gameQualityCustomProfile);
    const tier = useMemo(
        () => resolveGameQualityProfile(quality, custom).tier,
        [quality, custom],
    );
    const reduced = usePrefersReducedMotion();
    const still = reduced || tier === 'low' || tier === 'auto-constrained';
    const clock = useSceneTimeUniform();
    const fixedTime = useSceneFixedTimeSeconds();
    // A garden full of magical ice shares this one material and its map.
    const material = useSharedTerrainRimResource(auroraMaterials, {
        key: `${sceneId}:${night}:${still}`,
        create: () => {
            const { glow, drift } = getWinterShimmer(night, clock.value, still);
            const map = createAuroraGlowMap();
            map.offset.y = drift;
            return new MeshStandardMaterial({
                vertexColors: true,
                emissive: '#ffffff',
                emissiveMap: map,
                emissiveIntensity: glow,
                roughness: seasonalRoles.iceBlue.roughness,
            });
        },
    });
    const moving = night > 0 && !still;
    // The shimmer is slow, so a low frame rate carries it through the night.
    useSceneTimeInvalidation(
        'winter-aurora',
        moving && fixedTime === undefined,
        20,
    );
    useSceneFrame(() => {
        // Every tile of the pond runs this; the first one updates the frame.
        if (!moving || material.userData.shimmerTime === clock.value) return;
        material.userData.shimmerTime = clock.value;
        const { glow, drift } = getWinterShimmer(night, clock.value, false);
        material.emissiveIntensity = glow;
        if (material.emissiveMap) material.emissiveMap.offset.y = drift;
    });
    return (
        <WeatheredEntityPart
            node={nodes.WinterMagicIce_Glow}
            castShadow={false}
            receiveShadow={false}
            material={material}
        />
    );
}

function Candle({
    node,
    name,
    lightKey,
}: {
    node: Mesh;
    name: keyof typeof winterCandleLights;
    lightKey: string;
}) {
    const flame = useRef<MeshStandardMaterial>(null);
    const materials = useMemo(() => [flame], []);
    return (
        <>
            <WeatheredEntityPart
                node={node}
                castShadow={false}
                receiveShadow={false}
            >
                <meshStandardMaterial
                    ref={flame}
                    color={seasonalRoles.lampWarm.albedo}
                    emissive={seasonalEmissive.lampWarm}
                    emissiveIntensity={0.025}
                    roughness={seasonalRoles.lampWarm.roughness}
                />
            </WeatheredEntityPart>
            <GardenNightLight
                {...winterCandleLights[name]}
                color={seasonalEmissive.lampWarm}
                lightKey={lightKey}
                emissiveMaterialRefs={materials}
                emissiveBaseIntensity={0.025}
            />
        </>
    );
}

function WinterLamp({
    stack,
    block,
    rotation,
    weatherDisabled,
}: EntityInstanceProps) {
    const name =
        block.name === 'WinterAdventWreath' ? block.name : 'WinterIceLantern';
    const { nodes } = usePlantModel(name);
    const glow = nodes[`${name}_Glow`];
    const height = useStackHeight(stack, block);
    const [turn] = useAnimatedEntityRotation(rotation);
    const disabled = useGameState(
        (state) => state.weatherVisualizationDisabled,
    );
    const lightKey = `${name}:${block.id}`;
    return (
        <animated.group
            name={lightKey}
            position={stack.position.clone().setY(height)}
            rotation-y={turn?.to((_, y) => y)}
        >
            {getWinterPropParts(name, nodes).map(({ node, snow }) => (
                <WeatheredEntityPart
                    key={node}
                    node={nodes[node]}
                    material={nodes[node].material}
                    snow={disabled || weatherDisabled ? false : snow}
                />
            ))}
            <Candle node={glow} name={name} lightKey={lightKey} />
        </animated.group>
    );
}

export function WinterLight(props: EntityInstanceProps) {
    return props.block.name === 'WinterMagicIce' ? (
        <WinterTerrain {...props} name="WinterMagicIce">
            <Aurora />
        </WinterTerrain>
    ) : (
        <WinterLamp {...props} />
    );
}
