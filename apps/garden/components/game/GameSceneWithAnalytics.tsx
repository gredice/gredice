'use client';

import {
    GameAnalyticsProvider,
    GameScene,
    type GameSceneProps,
} from '@gredice/game';
import { usePostHog } from '@posthog/next';
import { useQueryClient } from '@tanstack/react-query';
import { gardenAccountState } from '../../lib/analytics/gardenAccountState';

const scenePerformanceEvents = new Set([
    'game_scene_load_started',
    'game_scene_load_finished',
    'game_active_frame_summary',
]);

export function GameSceneWithAnalytics({
    performanceRelease,
    ...props
}: GameSceneProps & { performanceRelease?: string }) {
    const posthog = usePostHog();
    const queryClient = useQueryClient();

    return (
        <GameAnalyticsProvider
            capture={(eventName, properties) => {
                const isScenePerformance =
                    scenePerformanceEvents.has(eventName);
                const pageUrl = isScenePerformance
                    ? window.location.origin + window.location.pathname
                    : undefined;
                posthog?.capture(
                    eventName,
                    {
                        surface: 'garden_game',
                        ...properties,
                        account_state: gardenAccountState(queryClient),
                        ...(pageUrl
                            ? {
                                  $current_url: pageUrl,
                                  $referrer: '',
                                  $session_entry_url: pageUrl,
                                  $session_entry_referrer: '',
                                  release: performanceRelease,
                              }
                            : {}),
                    },
                    eventName === 'game_scene_load_finished' &&
                        properties?.outcome === 'left_before_ready'
                        ? { send_instantly: true, transport: 'sendBeacon' }
                        : undefined,
                );
            }}
        >
            <GameScene {...props} />
        </GameAnalyticsProvider>
    );
}
