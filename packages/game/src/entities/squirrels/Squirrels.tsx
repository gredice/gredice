import {
    useCallback,
    useEffect,
    useMemo,
    useState,
    useSyncExternalStore,
} from 'react';
import { Vector3 } from 'three';
import { useBlockData } from '../../hooks/useBlockData';
import {
    sceneFrameRates,
    useSceneDeadline,
    useSceneFixedTimeSeconds,
    useSceneTimeInvalidation,
} from '../../scene/SceneTime';
import { useGardenInitialDetail } from '../../scene/useGardenInitialDetail';
import type { Stack } from '../../types/Stack';
import { useGameState } from '../../useGameState';
import { usePathfindingResult } from '../pathfinding/usePathfinding';
import { Squirrel } from './Squirrel';
import { squirrelCachingEnabled } from './squirrelCaching';
import {
    isSquirrelHabitatTreeBlockName,
    type SquirrelTarget,
} from './squirrelHabitat';

function restoreTarget(target: SquirrelTarget): SquirrelTarget {
    const { x, y, z } = target.position;
    return { ...target, position: new Vector3(x, y, z) };
}

import {
    createSquirrelSpawnPlan,
    getSquirrelCooldownRemainingMs,
    reconcileSquirrelCooldowns,
    type SquirrelSpawnCooldown,
} from './squirrelSpawning';

const reducedMotionQuery = '(prefers-reduced-motion: reduce)';
function subscribeReducedMotion(listener: () => void) {
    const query = window.matchMedia(reducedMotionQuery);
    query.addEventListener('change', listener);
    return () => query.removeEventListener('change', listener);
}
function getReducedMotion() {
    return window.matchMedia(reducedMotionQuery).matches;
}

export function Squirrels({
    seasonalEffectsEnabled = true,
    farmId,
    stacks,
}: {
    seasonalEffectsEnabled?: boolean;
    farmId?: number | null;
    stacks: Stack[] | undefined;
}) {
    const { data: blockData } = useBlockData();
    const fixedTime = useSceneFixedTimeSeconds();
    const reducedMotion = useSyncExternalStore(
        subscribeReducedMotion,
        getReducedMotion,
        () => false,
    );
    const season = useGameState((state) => state.seasonState.season);
    const weatherAllowsCaching = useGameState((state) =>
        squirrelCachingEnabled({
            season: state.seasonState.season,
            rain: state.rainSurfaceIntensity,
            snow: state.snowCoverage,
            reducedMotion: false,
            enabled: !state.weatherVisualizationDisabled,
        }),
    );
    const cachingEnabled =
        seasonalEffectsEnabled && !reducedMotion && weatherAllowsCaching;
    const gardenSeed =
        farmId === null || farmId === undefined
            ? 'local-sandbox'
            : `farm-${farmId.toString()}`;
    const habitatInput = useMemo(
        () =>
            stacks?.some((stack) => {
                const block = stack.blocks.at(-1);
                return block && isSquirrelHabitatTreeBlockName(block.name);
            })
                ? { blockData, gardenSeed, stacks }
                : null,
        [blockData, gardenSeed, stacks],
    );
    const plannedHabitats = usePathfindingResult(
        'squirrelHabitats',
        habitatInput,
    );
    const habitatsPending =
        habitatInput !== null && plannedHabitats === undefined;
    useGardenInitialDetail(habitatsPending, plannedHabitats === null);
    const habitats = useMemo(
        () =>
            plannedHabitats?.map((habitat) => ({
                ...habitat,
                escapeTargets: habitat.escapeTargets.map(restoreTarget),
                roamTargets: habitat.roamTargets.map(restoreTarget),
                spawnTarget: restoreTarget(habitat.spawnTarget),
                treePosition: new Vector3(
                    habitat.treePosition.x,
                    habitat.treePosition.y,
                    habitat.treePosition.z,
                ),
            })) ?? [],
        [plannedHabitats],
    );
    const habitatById = useMemo(
        () => new Map(habitats.map((habitat) => [habitat.id, habitat])),
        [habitats],
    );
    const [cooldowns, setCooldowns] = useState(
        () => new Map<string, SquirrelSpawnCooldown>(),
    );
    const [now, setNow] = useState(Date.now);
    const spawnPlan = useMemo(
        () =>
            createSquirrelSpawnPlan({
                cooldowns,
                gardenSeed,
                habitats,
                now,
            }),
        [cooldowns, gardenSeed, habitats, now],
    );
    useSceneTimeInvalidation(
        'fauna:squirrels',
        spawnPlan.length > 0 && fixedTime === undefined && !reducedMotion,
        sceneFrameRates.ambient,
    );

    useEffect(() => {
        if (habitatsPending) return;
        setCooldowns((current) =>
            reconcileSquirrelCooldowns({
                cooldowns: current,
                habitats,
            }),
        );
    }, [habitats, habitatsPending]);

    const nextCooldownDelayMs = useMemo(() => {
        let nextDelay = Number.POSITIVE_INFINITY;
        for (const habitat of habitats) {
            const remaining = getSquirrelCooldownRemainingMs({
                cooldown: cooldowns.get(habitat.id),
                now,
            });
            if (remaining > 0) {
                nextDelay = Math.min(nextDelay, remaining);
            }
        }
        return Number.isFinite(nextDelay) ? Math.max(25, nextDelay + 1) : null;
    }, [cooldowns, habitats, now]);
    const cooldownDeadlineMs = useMemo(
        () =>
            nextCooldownDelayMs === null
                ? null
                : globalThis.performance.now() + nextCooldownDelayMs,
        [nextCooldownDelayMs],
    );
    useSceneDeadline({
        callback: () => setNow(Date.now()),
        deadlineMs: cooldownDeadlineMs,
        owner: 'fauna:squirrels:cooldown',
    });

    const handleDespawn = useCallback((habitatId: string) => {
        const despawnedAt = Date.now();
        setCooldowns((current) => {
            const next = new Map(current);
            const previous = next.get(habitatId);
            next.set(habitatId, {
                lastDespawnedAt: despawnedAt,
                spawnSequence: (previous?.spawnSequence ?? 0) + 1,
            });
            return next;
        });
        setNow(despawnedAt);
    }, []);

    return (
        <>
            {spawnPlan.map((spawn) => {
                const habitat = habitatById.get(spawn.habitatId);
                if (!habitat) {
                    return null;
                }
                return (
                    <Squirrel
                        cachingEnabled={cachingEnabled}
                        reducedMotion={reducedMotion}
                        habitat={habitat}
                        key={`${habitat.id}:${habitat.revisionKey}:${spawn.spawnSequence.toString()}:${fixedTime ?? 'live'}:${season}`}
                        onDespawn={handleDespawn}
                        spawnSequence={spawn.spawnSequence}
                    />
                );
            })}
        </>
    );
}
