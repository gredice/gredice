'use client';

import {
    createContext,
    type PropsWithChildren,
    type RefObject,
    useContext,
    useMemo,
    useRef,
} from 'react';
import {
    type Material,
    type PointLight,
    Sphere,
    type Sprite,
    Vector3,
} from 'three';
import {
    getNightGardenGlowAmount,
    resolveNightGardenLightFrame,
} from '../entities/helpers/nightGardenLight';
import { useCameraFrame } from '../spatial/useCameraFrame';
import { useOptionalGameState } from '../useGameState';
import type { GameQualityProfileTier } from './gameQuality';
import {
    doesGardenLightInfluenceIntersectFrustum,
    resolveGardenLightBudget,
    selectActiveGardenLightKeys,
    selectSubmittedGardenLightKeys,
} from './gardenLightBudget';
import { GardenLightRegistryStore } from './gardenLightRegistry';
import { useSceneFrame } from './SceneFrameProvider';

export type GardenEmissiveMaterial = Material & {
    emissiveIntensity: number;
};

export type GardenEmissiveMaterialRef =
    RefObject<GardenEmissiveMaterial | null>;

export type GardenLightRegistration = {
    glowAmountOverride?: 0 | 1;
    emissiveBaseIntensity: number;
    emissiveMaterialRefs: readonly GardenEmissiveMaterialRef[];
    emissivePeakIntensity: number;
    /**
     * Soft glow sprite around the source, faded in with the night glow so a
     * lamp reads as lit against the light night garden (GAME_ART.md).
     */
    halo?: { opacity: number; ref: RefObject<Sprite | null> };
    key: string;
    lightIntensity: number;
    lightRef: RefObject<PointLight | null>;
};

type GardenLightRegistry = {
    register: (registration: GardenLightRegistration) => () => void;
};

const GardenLightRegistryContext = createContext<GardenLightRegistry | null>(
    null,
);

export function useGardenLightRegistry() {
    const registry = useContext(GardenLightRegistryContext);
    if (!registry) {
        throw new Error('Missing GardenLightProvider in scene tree');
    }
    return registry;
}

export function GardenLightProvider({
    children,
    qualityTier,
}: PropsWithChildren<{ qualityTier: GameQualityProfileTier }>) {
    const registrationsRef = useRef(
        new GardenLightRegistryStore<GardenLightRegistration>(),
    );
    const activeKeysRef = useRef<ReadonlySet<string>>(new Set());
    const influenceSphere = useMemo(() => new Sphere(), []);
    const projectedPosition = useMemo(() => new Vector3(), []);
    const worldPosition = useMemo(() => new Vector3(), []);
    const readCameraFrame = useCameraFrame();
    const budget = resolveGardenLightBudget(qualityTier);
    const timeOfDay = useOptionalGameState((state) => state.timeOfDay, 0.5);
    const registry = useMemo<GardenLightRegistry>(
        () => ({
            register: (registration) => {
                const registered =
                    registrationsRef.current.register(registration);

                return () => {
                    registered.unregister();
                    const light = registration.lightRef.current;
                    if (light) {
                        light.intensity = 0;
                        light.visible = false;
                    }
                };
            },
        }),
        [],
    );

    useSceneFrame(() => {
        const registrations = registrationsRef.current.getEntries();
        if (!registrations.length) return;
        const nightAmount = getNightGardenGlowAmount(timeOfDay);
        const cameraFrame =
            nightAmount > 0 ||
            registrations.some(
                ({ registration }) => registration.glowAmountOverride === 1,
            )
                ? readCameraFrame()
                : null;
        const candidates = cameraFrame
            ? registrations.flatMap(({ instanceKey, registration }) => {
                  const light = registration.lightRef.current;
                  if (
                      !light ||
                      (registration.glowAmountOverride ?? nightAmount) <= 0
                  ) {
                      return [];
                  }

                  light.updateWorldMatrix(true, false);
                  light.getWorldPosition(worldPosition);
                  cameraFrame.project(worldPosition, projectedPosition);

                  return [
                      {
                          influenceIntersectsFrustum:
                              doesGardenLightInfluenceIntersectFrustum({
                                  distance: light.distance,
                                  frustum: cameraFrame,
                                  influenceSphere,
                                  position: worldPosition,
                              }),
                          key: instanceKey,
                          x: projectedPosition.x,
                          y: projectedPosition.y,
                          z: projectedPosition.z,
                      },
                  ];
              })
            : [];
        const activeKeys = selectActiveGardenLightKeys(
            candidates,
            budget,
            activeKeysRef.current,
        );
        activeKeysRef.current = activeKeys;
        const submittedKeys = selectSubmittedGardenLightKeys(
            candidates,
            budget,
            activeKeys,
        );

        for (const { instanceKey, registration } of registrations) {
            const frame = resolveNightGardenLightFrame({
                glowAmountOverride: registration.glowAmountOverride,
                emissiveBaseIntensity: registration.emissiveBaseIntensity,
                emissivePeakIntensity: registration.emissivePeakIntensity,
                lightIntensity: registration.lightIntensity,
                physicalLightSelected: activeKeys.has(instanceKey),
                keepProgramSlot: submittedKeys.has(instanceKey),
                timeOfDay,
            });

            for (const materialRef of registration.emissiveMaterialRefs) {
                if (materialRef.current) {
                    materialRef.current.emissiveIntensity =
                        frame.emissiveIntensity;
                }
            }

            const halo = registration.halo?.ref.current;
            if (halo && registration.halo) {
                const glow = registration.glowAmountOverride ?? nightAmount;
                halo.visible = glow > 0.001;
                halo.material.opacity = glow * registration.halo.opacity;
            }

            const light = registration.lightRef.current;
            if (!light) {
                continue;
            }

            light.intensity = frame.lightIntensity;
            light.visible = frame.lightVisible;
        }
    });

    return (
        <GardenLightRegistryContext.Provider value={registry}>
            {children}
        </GardenLightRegistryContext.Provider>
    );
}
