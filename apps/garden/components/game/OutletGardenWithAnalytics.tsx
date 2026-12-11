'use client';

import { GameAnalyticsProvider } from '@gredice/game/analytics';
import { usePostHog } from '@posthog/next';
import { useQueryClient } from '@tanstack/react-query';
import { gardenAccountState } from '../../lib/analytics/gardenAccountState';
import { OutletGardenRenderer } from './OutletGardenRenderer';

export function OutletGardenWithAnalytics() {
    const posthog = usePostHog();
    const queryClient = useQueryClient();

    return (
        <GameAnalyticsProvider
            capture={(eventName, properties) => {
                posthog?.capture(eventName, {
                    surface: 'outlet_garden',
                    ...properties,
                    account_state: gardenAccountState(queryClient),
                });
            }}
        >
            <OutletGardenRenderer />
        </GameAnalyticsProvider>
    );
}
