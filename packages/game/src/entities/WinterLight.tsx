import { useThree } from '@react-three/fiber';
import { useContext, useMemo, useRef } from 'react';
import { type Mesh, MeshStandardMaterial } from 'three';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { resolveGameQualityProfile } from '../scene/gameQuality';
import { useSceneTimeUniform } from '../scene/SceneTime';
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
    (material) => material.dispose(),
);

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
    const material = useSharedTerrainRimResource(auroraMaterials, {
        key: `${sceneId}:${night}:${still}`,
        create: () => {
            const glow = new MeshStandardMaterial({
                vertexColors: true,
                emissive: seasonalRoles.iceBlue.screen,
                emissiveIntensity: getWinterShimmer(night, 0, true),
                roughness: seasonalRoles.iceBlue.roughness,
            });
            glow.color.setScalar(1 + night * 0.55);
            // Follow existing scene frames only. A garden full of magical
            // ice needs one material and never keeps an idle scene awake.
            if (night && !still) {
                let last = -1;
                glow.onBeforeRender = () => {
                    if (last === clock.value) return;
                    last = clock.value;
                    glow.emissiveIntensity = getWinterShimmer(
                        night,
                        last,
                        false,
                    );
                };
            }
            return glow;
        },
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
    const { nodes } = useGameGLTF(name);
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
