import type { GameQualityProfileTier } from '../scene/gameQuality';
import type { GardenSceneLifecycleSnapshot } from '../scene/resources/gardenSceneLifecycle';
import type { GameAnalyticsProperties } from './GameAnalyticsContext';

type GardenSceneLoadOutcome =
    | 'ready'
    | 'data_error'
    | 'no_garden'
    | 'timeout'
    | 'left_before_ready';

type GardenSceneLoadEvent =
    | 'game_scene_load_started'
    | 'game_scene_load_finished';

type Track = (
    event: GardenSceneLoadEvent,
    properties: GameAnalyticsProperties,
) => void;

function gardenSizeBucket(stackCount: number) {
    if (stackCount === 0) return 'empty';
    if (stackCount <= 64) return '1_64';
    if (stackCount <= 256) return '65_256';
    if (stackCount <= 1024) return '257_1024';
    return '1025_plus';
}

/** One startup attempt per mounted, opted-in Garden entry. */
export class GardenSceneLoadTelemetry {
    private attemptId?: string;
    private finished = false;
    private wasHidden = false;
    private dataReadyMs?: number;
    private firstNonblankFrameMs?: number;
    private interactionReadyMs?: number;
    private qualityTier?: GameQualityProfileTier;
    private sizeBucket?: ReturnType<typeof gardenSizeBucket>;

    constructor(
        private readonly startedAtMs: number,
        private readonly avatarEnabled: boolean,
        private readonly track: Track,
        private readonly now: () => number,
        private readonly createAttemptId: () => string,
    ) {}

    start() {
        if (this.attemptId !== undefined) return;
        this.attemptId = this.createAttemptId();
        this.emit('game_scene_load_started', this.baseProperties());
    }

    markHidden() {
        this.wasHidden = true;
    }

    markDataReady(stackCount: number, qualityTier: GameQualityProfileTier) {
        if (this.finished) return;
        this.dataReadyMs ??= this.elapsedMs(this.now());
        this.qualityTier = qualityTier;
        this.sizeBucket = gardenSizeBucket(stackCount);
    }

    observeLifecycle(snapshot: GardenSceneLifecycleSnapshot) {
        if (this.finished || snapshot.gardenId === null) return;
        if (snapshot.firstNonblankFrameMs !== null) {
            this.firstNonblankFrameMs ??= this.elapsedMs(
                snapshot.startedAtMs + snapshot.firstNonblankFrameMs,
            );
        }
        if (
            snapshot.state === 'interaction-ready' &&
            snapshot.interactionReadyMs !== null
        ) {
            this.interactionReadyMs = this.elapsedMs(
                snapshot.startedAtMs + snapshot.interactionReadyMs,
            );
            this.finish('ready');
        }
    }

    finish(outcome: GardenSceneLoadOutcome) {
        if (this.finished) return;
        this.finished = true;
        this.start();
        this.emit('game_scene_load_finished', {
            ...this.baseProperties(),
            outcome,
            duration_ms: this.elapsedMs(this.now()),
            data_ready_ms: this.dataReadyMs,
            first_nonblank_frame_ms: this.firstNonblankFrameMs,
            interaction_ready_ms: this.interactionReadyMs,
            quality_tier: this.qualityTier,
            garden_size_bucket: this.sizeBucket,
            was_hidden: this.wasHidden,
        });
    }

    private elapsedMs(atMs: number) {
        return Math.max(0, Math.round(atMs - this.startedAtMs));
    }

    private baseProperties() {
        return {
            load_attempt_id: this.attemptId,
            renderer: 'webgl',
            avatar_enabled: this.avatarEnabled,
        };
    }

    private emit(
        event: GardenSceneLoadEvent,
        properties: GameAnalyticsProperties,
    ) {
        try {
            this.track(event, properties);
        } catch {
            // Analytics must not interrupt game loading.
        }
    }
}
