import { useThree } from '@react-three/fiber';
import {
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
} from 'react';
import type { Group, Mesh } from 'three';
import { useGameFlags } from '../GameFlagsContext';
import {
    useAdventCalendar,
    useAdventCalendar2025,
} from '../hooks/useAdventCalendar';
import { usePineModel } from '../hooks/usePineModel';
import { useAdventDateSimulation } from '../hud/AdventDateSimulationProvider';
import { linkModelLodParts } from '../scene/modelLod/modelLodGraph';
import { useSceneFrame } from '../scene/SceneFrameProvider';
import { animated } from '../scene/sceneSpring';
import { seasonalEmissive, seasonalRoles } from '../scene/seasonalRoles';
import { useSnowMaterial, useSnowOverlayVisible } from '../snow/SnowOverlay';
import { useLocalSnowCoverReached } from '../snow/useLocalSnowCover';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { useGameState } from '../useGameState';
import {
    getAdventDecorationProgress,
    getAdventGiftHistory,
} from '../utils/adventGiftHistory';
import { useStackHeight } from '../utils/getStackHeight';
import { getNightGardenGlowAmount } from './helpers/nightGardenLight';
import { useAnimatedEntityRotation } from './helpers/useAnimatedEntityRotation';
import { PineAdventStar } from './PineAdventStar';
import {
    bulbGlow,
    createAdventDecorationBatch,
    createAdventHaloBatch,
    createAdventTrimGeometry,
} from './pineAdventDecorations';
import {
    type AdventPineLayout,
    adventDays,
    adventDressingYaw,
    adventPineDesign,
    adventShare,
    layoutAdventPine,
    layoutAdventString,
} from './pineAdventLayout';
import { createAdventLeafPress } from './pineAdventLeaves';
import { getAdventPineTiers } from './pineAdventShape';
import {
    adventPineScale,
    adventPineSnow,
    resolvePineAdventSnowOverride,
} from './pineAdventSnow';
import { createAdventSnowCapGeometry } from './pineAdventSnowCaps';
import { cameraBearing } from './winterFoxCurl';

const { snow, ornaments: baubles, garland } = adventPineDesign;

/** The light string's glow by day, as a share of its glow at night. */
const dayGlow = 0.45;

function SnowCaps({
    layout,
    thinTip,
    overrideSnow,
    weatherSnow,
}: {
    layout: AdventPineLayout;
    thinTip: boolean;
    overrideSnow: number | undefined;
    weatherSnow: boolean;
}) {
    const geometry = useMemo(
        () => createAdventSnowCapGeometry(layout, snow.depth, thinTip),
        [layout, thinTip],
    );
    useEffect(() => () => geometry.dispose(), [geometry]);
    const material = useSnowMaterial({
        ...adventPineSnow,
        maxThickness: snow.depth / adventPineSnow.winterAmount,
        overrideSnow,
        weatherSnow,
    });
    return (
        <mesh name="PineAdvent_Snow" geometry={geometry} material={material} />
    );
}

/** Light positions for each tree tier - placed on surface for better illumination */
const TIER_LIGHT_POSITIONS = [
    { y: -0.12, radius: 3.36 }, // bottom tier
    { y: 0.33, radius: 2.72 }, // middle tier
    { y: 0.8, radius: 1.76 }, // top tier
];

/** Number of lights per tier (placed around the circumference) */
const LIGHTS_PER_TIER = 4;

type TierLightsProps = {
    lightCount: number;
    maxLights: number;
};

function TierLights({ lightCount, maxLights }: TierLightsProps) {
    // Calculate intensity based on how many lights are placed
    // More lights = brighter glow (simulating cumulative light effect)
    const baseIntensity = (lightCount / maxLights) * 10;
    if (baseIntensity <= 0) {
        return null;
    }

    // The fairy lights' warm lamp glow
    const lightColor = seasonalEmissive.lampWarm;

    return (
        <>
            {TIER_LIGHT_POSITIONS.map((tier, tierIndex) => {
                // Only show lights for tiers that have decorations
                const tierProgress = lightCount / maxLights;
                const tierThreshold = tierIndex / TIER_LIGHT_POSITIONS.length;

                if (tierProgress < tierThreshold) {
                    return null;
                }

                // Scale intensity per tier based on how filled it is
                const tierIntensity = Math.min(
                    baseIntensity,
                    (tierProgress - tierThreshold) * 3 + 0.5,
                );

                // Place multiple lights around the circumference of each tier
                return Array.from({ length: LIGHTS_PER_TIER }).map(
                    (_, lightIndex) => {
                        // Distribute lights evenly around the tier
                        const angle =
                            (lightIndex / LIGHTS_PER_TIER) * Math.PI * 2;
                        // Position lights on the surface (at the radius)
                        const tierRadiusOffset = 1;
                        const x =
                            Math.cos(angle + tierIndex * 10) * tier.radius +
                            tierRadiusOffset;
                        const z =
                            Math.sin(angle + tierIndex * 10) * tier.radius +
                            tierRadiusOffset;

                        return (
                            <pointLight
                                key={`tier-${tier.y}-light-${angle.toFixed(2)}`}
                                position={[x, tier.y - 0.3, z]}
                                color={lightColor}
                                intensity={tierIntensity}
                                distance={tier.radius}
                                decay={0.5}
                            />
                        );
                    },
                );
            })}
        </>
    );
}

export function PineAdvent({
    stack,
    block,
    rotation,
    variant,
}: EntityInstanceProps) {
    const { geometry, material, clustered } = usePineModel();
    const [animatedRotation] = useAnimatedEntityRotation(rotation);
    const currentStackHeight = useStackHeight(stack, block);
    // Snowed over in winter; in other seasons it follows the lying snow.
    const snowOverride = useGameState((state) =>
        resolvePineAdventSnowOverride({
            season: state.seasonState.season,
            winterMode: state.winterMode,
        }),
    );
    const { enableAdventCalendarRedesignFlag } = useGameFlags();
    const simulation = useAdventDateSimulation();
    const allowLive = !simulation.active;
    const { data: historical } = useAdventCalendar2025(allowLive);
    const { data: latest } = useAdventCalendar(
        Boolean(enableAdventCalendarRedesignFlag && allowLive),
    );
    const calendar = simulation.active ? simulation.calendar : latest;
    const { openDays: openCalendarDays, showStar } =
        getAdventDecorationProgress(
            calendar ? getAdventGiftHistory(calendar) : [],
            allowLive ? historical : undefined,
            allowLive ? variant : undefined,
        );

    const layout = useMemo(
        () => layoutAdventPine(getAdventPineTiers(clustered)),
        [clustered],
    );
    // A share of the baubles and of the light string for every opened day.
    const ornamentCount = adventShare(
        layout.ornaments.length,
        openCalendarDays,
    );
    const bulbCount = adventShare(layout.bulbs.length, openCalendarDays);
    const ornaments = useMemo(
        () => layout.ornaments.slice(0, ornamentCount),
        [layout, ornamentCount],
    );
    const lit = useMemo(
        () => layout.bulbs.slice(0, bulbCount),
        [layout, bulbCount],
    );

    const crown = useRef<Mesh>(null);
    const balls = useMemo(
        () => createAdventDecorationBatch('ball', ornaments, baubles.radius),
        [ornaments],
    );
    const bulbs = useMemo(
        () => createAdventDecorationBatch('bulb', lit, garland.bulbRadius),
        [lit],
    );
    const halos = useMemo(
        () => createAdventHaloBatch(lit, garland.bulbRadius),
        [lit],
    );
    const trim = useMemo(
        () =>
            createAdventTrimGeometry(
                layoutAdventString(layout, bulbCount),
                ornaments,
                baubles.radius,
            ),
        [layout, bulbCount, ornaments],
    );
    useLayoutEffect(() => {
        if (!crown.current) return;
        return linkModelLodParts(crown.current, {
            // Both the original scaled GLTF and the leaf clusters fill one tile.
            footprintRadius: 0.5,
            setLevel(level) {
                balls?.setLevel(level);
                bulbs?.setLevel(level);
            },
        });
    }, [balls, bulbs]);
    useEffect(() => () => balls?.dispose(), [balls]);
    useEffect(() => () => bulbs?.dispose(), [bulbs]);
    useEffect(() => () => halos?.dispose(), [halos]);
    useEffect(() => () => trim?.dispose(), [trim]);

    // The bulbs glow a little by day and fully at night.
    const night = useGameState((state) =>
        getNightGardenGlowAmount(state.timeOfDay),
    );
    useLayoutEffect(() => {
        halos?.setStrength(dayGlow + (1 - dayGlow) * night);
        bulbs?.setGlow(bulbGlow.day + (bulbGlow.night - bulbGlow.day) * night);
    }, [halos, bulbs, night]);

    // The snow, baubles, lights and star keep their front toward the
    // camera, whichever way the tree and the garden are turned: the first
    // of them would otherwise hang out of sight at the back, and the flat
    // star would show its edge.
    const dressing = useRef<Group>(null);
    const camera = useThree((state) => state.camera);
    const gameCamera = useGameState((state) => state.gameCamera);
    const faceCamera = useCallback(() => {
        const bearing = cameraBearing(camera);
        if (dressing.current && bearing !== undefined)
            dressing.current.rotation.y = adventDressingYaw(bearing);
    }, [camera]);
    // The camera tells its pose before a frame is drawn; the frame itself
    // covers scenes without the garden camera.
    useLayoutEffect(() => {
        faceCamera();
        return gameCamera?.subscribe(faceCamera);
    }, [faceCamera, gameCamera]);
    useSceneFrame(faceCamera);

    const weatherSnow = useSnowOverlayVisible({
        coverageMultiplier: adventPineSnow.coverageMultiplier,
        overrideSnow: snowOverride,
    });
    const localSnow = useLocalSnowCoverReached();
    const capped = weatherSnow || localSnow;
    // Under the snow caps the leaves lie down, so none sticks out through
    // one at any turn of the tree. The smooth model has no leaves to press.
    const leafPress = useMemo(
        () => (clustered ? createAdventLeafPress(geometry, layout) : null),
        [clustered, geometry, layout],
    );
    useLayoutEffect(() => leafPress?.press(capped), [leafPress, capped]);

    return (
        <group position={stack.position.clone().setY(currentStackHeight + 1)}>
            <animated.group
                rotation={
                    animatedRotation as unknown as [number, number, number]
                }
            >
                {/* The model is authored wide: the crown alone is narrowed. */}
                <mesh
                    ref={crown}
                    name="PineAdvent_Crown"
                    castShadow
                    receiveShadow
                    geometry={geometry}
                    material={material}
                    scale={adventPineScale}
                />
                <group scale={adventPineScale}>
                    {/* Optimized tier lights to simulate string light glow */}
                    <TierLights
                        lightCount={openCalendarDays}
                        maxLights={adventDays}
                    />
                </group>
            </animated.group>
            <group ref={dressing}>
                <group scale={adventPineScale}>
                    <PineAdventStar isVisible={showStar} />
                </group>
                {capped && (
                    <SnowCaps
                        layout={layout}
                        thinTip={showStar}
                        overrideSnow={snowOverride}
                        weatherSnow={weatherSnow}
                    />
                )}
                {balls && <primitive object={balls.mesh} />}
                {trim && (
                    <mesh name="PineAdvent_Trim" geometry={trim}>
                        <meshStandardMaterial
                            color={seasonalRoles.holidayGold.albedo}
                            roughness={seasonalRoles.holidayGold.roughness}
                        />
                    </mesh>
                )}
                {bulbs && <primitive object={bulbs.mesh} />}
                {halos && <primitive object={halos.mesh} />}
            </group>
        </group>
    );
}
