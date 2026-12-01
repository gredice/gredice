import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { AdventReminderSettings } from '../../../packages/game/src/modals/advent/AdventReminderSettings';

export function AdventReminderSettingsFixture() {
    const [client] = useState(() => new QueryClient());
    return (
        <QueryClientProvider client={client}>
            <button
                type="button"
                onClick={() =>
                    void client.invalidateQueries({
                        queryKey: ['advent-reminders'],
                    })
                }
            >
                Osvježi postavke
            </button>
            <AdventReminderSettings
                mode="live"
                scope={{
                    accountId: 'fixture-account',
                    campaignId: 'calendar-2026',
                    userId: 'fixture-user',
                }}
            />
        </QueryClientProvider>
    );
}
