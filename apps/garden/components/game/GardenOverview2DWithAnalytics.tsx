'use client';

import { GameAnalyticsProvider } from '@gredice/game/analytics';
import {
    GardenOverview2DDynamic,
    type GardenOverview2DProps,
} from '@gredice/game/garden-2d';
import { usePostHog } from '@posthog/next';
import { useQueryClient } from '@tanstack/react-query';
import { gardenAccountState } from '../../lib/analytics/gardenAccountState';

export function GardenOverview2DWithAnalytics(props: GardenOverview2DProps) {
    const posthog = usePostHog();
    const queryClient = useQueryClient();

    return (
        <GameAnalyticsProvider
            capture={(eventName, properties) => {
                posthog?.capture(eventName, {
                    surface: 'garden_2d',
                    ...properties,
                    account_state: gardenAccountState(queryClient),
                });
            }}
        >
            <GardenOverview2DDynamic {...props} />
        </GameAnalyticsProvider>
    );
}
