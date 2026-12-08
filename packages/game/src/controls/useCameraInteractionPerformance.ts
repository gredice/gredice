import { useCallback, useEffect, useRef, useState } from 'react';
import { useGameAnalytics } from '../analytics/GameAnalyticsContext';
import type { GameQualityProfileTier } from '../scene/gameQuality';
import {
    sceneFrameRates,
    useSceneFrameReceiptSubscription,
    useSceneRuntimeVisibility,
} from '../scene/SceneTime';
import {
    type CameraInteractionInput,
    type CameraInteractionKind,
    cameraInteractionSampleRate,
    cameraInteractionWindowMs,
    createCameraInteractionFrameSample,
} from './cameraInteractionPerformance';

type CameraInteraction = {
    input: CameraInteractionInput;
    kind: CameraInteractionKind;
    qualityTier: GameQualityProfileTier;
    sample: ReturnType<typeof createCameraInteractionFrameSample>;
    stop: () => void;
};

export function useCameraInteractionPerformance(
    qualityTier?: GameQualityProfileTier,
) {
    const { track } = useGameAnalytics();
    const subscribeFrame = useSceneFrameReceiptSubscription();
    const { getRuntimeVisible, subscribeRuntimeVisibility } =
        useSceneRuntimeVisibility();
    const [sampled] = useState(
        () =>
            qualityTier !== undefined &&
            Math.random() < cameraInteractionSampleRate,
    );
    const options = useRef({ qualityTier, track });
    const active = useRef<CameraInteraction | null>(null);
    const reported = useRef(false);

    const cancel = useCallback(() => {
        active.current?.stop();
        active.current = null;
    }, []);

    useEffect(() => {
        options.current = { qualityTier, track };
        if (!qualityTier) cancel();
    }, [cancel, qualityTier, track]);

    useEffect(() => cancel, [cancel]);

    const finish = useCallback(() => {
        const interaction = active.current;
        cancel();
        const current = options.current;
        if (!interaction || !getRuntimeVisible() || document.hidden) return;

        try {
            const properties = interaction.sample.summarize(performance.now());
            if (!properties) return;

            reported.current = true;
            current.track('game_active_frame_summary', {
                ...properties,
                interaction: interaction.kind,
                input_mode: interaction.input,
                quality_tier: interaction.qualityTier,
                target_fps: sceneFrameRates.interactive,
                sample_rate: cameraInteractionSampleRate,
            });
        } catch {
            // Analytics must not interrupt a camera gesture.
        }
    }, [cancel, getRuntimeVisible]);

    const start = useCallback(
        (kind: CameraInteractionKind, input: CameraInteractionInput) => {
            const current = options.current;
            if (
                !sampled ||
                !current.qualityTier ||
                !getRuntimeVisible() ||
                document.hidden ||
                reported.current ||
                active.current
            ) {
                return;
            }

            const sample = createCameraInteractionFrameSample(
                performance.now(),
            );
            const unsubscribeFrame = subscribeFrame(sample.recordFrame);
            const unsubscribeVisibility = subscribeRuntimeVisibility(
                (visible) => {
                    if (!visible) cancel();
                },
            );
            const timeout = window.setTimeout(
                finish,
                cameraInteractionWindowMs,
            );
            active.current = {
                kind,
                input,
                qualityTier: current.qualityTier,
                sample,
                stop: () => {
                    unsubscribeFrame();
                    unsubscribeVisibility();
                    window.clearTimeout(timeout);
                },
            };
        },
        [
            cancel,
            finish,
            getRuntimeVisible,
            sampled,
            subscribeFrame,
            subscribeRuntimeVisibility,
        ],
    );

    return { start, finish, cancel };
}
