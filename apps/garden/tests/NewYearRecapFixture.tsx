import type { NewYearRecap } from '@gredice/js/newYear';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { type ReactNode, useEffect, useState } from 'react';
import { GameAnalyticsProvider } from '../../../packages/game/src/analytics/GameAnalyticsContext';
import { NewYearRecapDialog } from '../../../packages/game/src/newYear/recap/NewYearRecapDialog';
import { NewYearRecapModal } from '../../../packages/game/src/newYear/recap/NewYearRecapModal';
import { GameCandyButton } from '../../../packages/game/src/shared-ui/game-pieces/GamePieces';
import {
    createGameState,
    GameStateContext,
} from '../../../packages/game/src/useGameState';

type TrackedEvent = { name: string; properties?: Record<string, unknown> };

/** A night behind the dialog, and every analytics event as text. */
function Stage({
    children,
    dark,
}: {
    children: (track: (event: TrackedEvent) => void) => ReactNode;
    dark: boolean;
}) {
    const [events, setEvents] = useState<TrackedEvent[]>([]);
    useEffect(() => {
        document.documentElement.classList.toggle('dark', dark);
    }, [dark]);
    return (
        <div className="min-h-dvh bg-[#0c1030] text-white">
            {children((event) => setEvents((current) => [...current, event]))}
            <output data-testid="events">{JSON.stringify(events)}</output>
        </div>
    );
}

/** The recap with given data; `null` keeps it loading. */
export function NewYearRecapDialogFixture({
    dark = false,
    publicGardenUrl,
    recap,
    startClosed = false,
}: {
    dark?: boolean;
    publicGardenUrl?: string;
    recap: NewYearRecap | null;
    startClosed?: boolean;
}) {
    const [open, setOpen] = useState(!startClosed);
    return (
        <Stage dark={dark}>
            {(track) => (
                <GameAnalyticsProvider
                    capture={(name, properties) => track({ name, properties })}
                >
                    <GameCandyButton onClick={() => setOpen(true)}>
                        Otvori pregled
                    </GameCandyButton>
                    <NewYearRecapDialog
                        onClose={() => setOpen(false)}
                        open={open}
                        publicGardenUrl={publicGardenUrl}
                        recap={recap}
                    />
                </GameAnalyticsProvider>
            )}
        </Stage>
    );
}

/** The whole modal: it asks the API, or shows the sample in a mock garden. */
export function NewYearRecapModalFixture({
    isMock = false,
}: {
    isMock?: boolean;
}) {
    const [open, setOpen] = useState(true);
    const [queryClient] = useState(() => {
        const client = new QueryClient();
        client.setQueryData(['currentUser'], { id: 'user' });
        client.setQueryData(['accounts', 'current'], { id: 'account' });
        return client;
    });
    const [gameStore] = useState(() =>
        createGameState({ appBaseUrl: '', freezeTime: null, isMock }),
    );
    return (
        <NuqsTestingAdapter>
            <QueryClientProvider client={queryClient}>
                <GameStateContext.Provider value={gameStore}>
                    <NewYearRecapModal
                        onClose={() => setOpen(false)}
                        open={open}
                    />
                </GameStateContext.Provider>
            </QueryClientProvider>
        </NuqsTestingAdapter>
    );
}
