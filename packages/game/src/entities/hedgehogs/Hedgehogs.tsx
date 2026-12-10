import { useCallback, useMemo, useState } from 'react';
import { Vector3 } from 'three';
import { useBlockData } from '../../hooks/useBlockData';
import { useSeasonState } from '../../hooks/useSeasonState';
import type { GameQualityProfile } from '../../scene/gameQuality';
import {
    useSceneDeadline,
    useSceneFixedTimeSeconds,
    useSceneRuntimeVisible,
} from '../../scene/SceneTime';
import { useGardenInitialDetail } from '../../scene/useGardenInitialDetail';
import type { Stack } from '../../types/Stack';
import { useGameState } from '../../useGameState';
import { usePathfindingResult } from '../pathfinding/usePathfinding';
import { Hedgehog } from './Hedgehog';
import type { HedgehogHabitat } from './hedgehogHabitat';
import { hedgehogVisitLimits } from './hedgehogVisit';

export function Hedgehogs({
    stacks,
    gardenId,
    quality,
    weather,
    enabled = true,
}: {
    stacks: Stack[] | undefined;
    gardenId?: string | number;
    enabled?: boolean;
    quality: GameQualityProfile;
    weather?: { rainy?: number | null; snowy?: number | null };
}) {
    const { data: blockData } = useBlockData();
    const season = useSeasonState();
    const visible = useSceneRuntimeVisible();
    const fixed = useSceneFixedTimeSeconds();
    const gameWeather = useGameState((state) => state.weather);
    const currentWeather = weather ?? gameWeather;
    const eligible =
        season.season === 'autumn' &&
        (currentWeather?.rainy ?? 0) < 0.2 &&
        (currentWeather?.snowy ?? 0) < 0.1;
    const habitatInput = useMemo(
        () =>
            eligible &&
            stacks?.some(
                (stack) => stack.blocks.at(-1)?.name === 'HedgehogShelter',
            )
                ? {
                      stacks,
                      blockData,
                      gardenSeed: String(gardenId ?? 'sandbox'),
                  }
                : null,
        [eligible, stacks, blockData, gardenId],
    );
    const plannedHabitats = usePathfindingResult(
        'hedgehogHabitats',
        habitatInput,
    );
    useGardenInitialDetail(
        enabled && habitatInput !== null && plannedHabitats === undefined,
        enabled && plannedHabitats === null,
    );
    const plannedHabitat = plannedHabitats?.[0];
    const habitat = useMemo((): HedgehogHabitat | undefined => {
        if (!plannedHabitat) return;
        const vector = ({ x, y, z }: { x: number; y: number; z: number }) =>
            new Vector3(x, y, z);
        return {
            ...plannedHabitat,
            approach: vector(plannedHabitat.approach),
            portal: vector(plannedHabitat.portal),
            routes: plannedHabitat.routes.map((route) => route.map(vector)),
        };
    }, [plannedHabitat]);
    const [visit, setVisit] = useState({
        sequence: 0,
        cooling: false,
        deadline: 0,
    });
    const finish = useCallback(() => {
        setVisit((v) => ({
            sequence: v.sequence + 1,
            cooling: true,
            deadline: performance.now() + hedgehogVisitLimits.cooldownMs,
        }));
    }, []);
    useSceneDeadline({
        owner: 'fauna:hedgehogs:cooldown',
        enabled:
            visible &&
            visit.cooling &&
            habitat !== undefined &&
            fixed === undefined,
        deadlineMs: visit.cooling ? visit.deadline : null,
        callback: () => setVisit((v) => ({ ...v, cooling: false })),
    });
    if (!habitat || visit.cooling) return null;
    return (
        <Hedgehog
            key={`${habitat.id}:${habitat.revision}:${visit.sequence}`}
            habitat={habitat}
            sequence={visit.sequence}
            enabled={enabled}
            lowQuality={
                quality.tier === 'low' || quality.tier === 'auto-constrained'
            }
            onComplete={finish}
        />
    );
}
