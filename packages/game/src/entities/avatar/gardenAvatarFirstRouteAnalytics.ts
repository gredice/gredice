import type {
    GameQualityAutoProfileMetrics,
    GameQualityProfileTier,
} from '../../scene/gameQuality';
import type { PathfindingRequestResult } from '../pathfinding/pathfindingClient';

export type GardenAvatarFirstRouteAttempt = {
    readyWallSeconds: number;
    requestedWallSeconds: number;
    requestedSimulationSeconds: number;
    qualityTier: GameQualityProfileTier;
};

function elapsedMs(seconds: number) {
    return Math.max(0, Math.round(seconds * 1000));
}

export function getGardenAvatarFirstRouteProperties({
    attempt,
    device,
    result,
    settledWallSeconds,
}: {
    attempt: GardenAvatarFirstRouteAttempt;
    device?: Pick<GameQualityAutoProfileMetrics, 'coreCount' | 'memoryGb'>;
    result: PathfindingRequestResult<'avatar'>;
    settledWallSeconds: number;
}) {
    const routeResult =
        result.status === 'completed'
            ? result.output.length > 1
                ? 'route_found'
                : 'no_route'
            : result.status;

    return {
        outcome: routeResult,
        scene_wall_ms_at_request: elapsedMs(attempt.requestedWallSeconds),
        scene_simulation_ms_at_request: elapsedMs(
            attempt.requestedSimulationSeconds,
        ),
        ready_to_request_ms: elapsedMs(
            attempt.requestedWallSeconds - attempt.readyWallSeconds,
        ),
        request_to_result_ms: elapsedMs(
            settledWallSeconds - attempt.requestedWallSeconds,
        ),
        quality_tier: attempt.qualityTier,
        reported_cores_at_most_four:
            device?.coreCount === undefined ? null : device.coreCount <= 4,
        reported_memory_at_most_four_gib:
            device?.memoryGb === undefined ? null : device.memoryGb <= 4,
    };
}
