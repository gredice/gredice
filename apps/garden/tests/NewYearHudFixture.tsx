import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
    AppRouterContext,
    type AppRouterInstance,
} from 'next/dist/shared/lib/app-router-context.shared-runtime';
import {
    PathnameContext,
    SearchParamsContext,
} from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { type ReactNode, useEffect, useState } from 'react';
import {
    type GameAnalyticsProperties,
    GameAnalyticsProvider,
} from '../../../packages/game/src/analytics/GameAnalyticsContext';
import { GameFlagsContext } from '../../../packages/game/src/GameFlagsContext';
import { GameHud } from '../../../packages/game/src/GameHud';
import { NewYearHud } from '../../../packages/game/src/newYear/hud/NewYearHud';
import { NewYearRecapLayer } from '../../../packages/game/src/newYear/hud/NewYearRecapLayer';
import { NewYearShowHud } from '../../../packages/game/src/newYear/hud/NewYearShowHud';
import {
    getNewYearShowStore,
    type NewYearShowStore,
    useNewYearShowActive,
} from '../../../packages/game/src/newYear/newYearShowStore';
import {
    createGameState,
    GameStateContext,
    useDisposeGameStateStore,
} from '../../../packages/game/src/useGameState';

declare global {
    interface Window {
        /** Stands in for the 3D scene, which moves the show along. */
        newYearShow?: NewYearShowStore;
        newYearEvents?: [string, GameAnalyticsProperties | undefined][];
    }
}

const router = {
    back: () => undefined,
    bfcacheId: 'new-year-hud-fixture',
    forward: () => undefined,
    prefetch: () => undefined,
    push: () => undefined,
    refresh: () => undefined,
    replace: () => undefined,
} satisfies AppRouterInstance;
const noSearchParams = new URLSearchParams();

type NewYearFixtureProps = {
    dark?: boolean;
    flag?: boolean;
    /** Without an account and the API, like the debug pages. */
    local?: boolean;
    muted?: boolean;
    userId?: string | null;
};

function NewYearFixtureProviders({
    children,
    dark = false,
    flag = false,
    local = false,
    muted = false,
    userId = 'new-year-user',
}: NewYearFixtureProps & { children: ReactNode }) {
    const [queryClient] = useState(() => {
        const client = new QueryClient({
            defaultOptions: { queries: { staleTime: Infinity } },
        });
        client.setQueryData(
            ['currentUser'],
            userId ? { id: userId, isTemporary: false } : null,
        );
        client.setQueryData(['blocks'], []);
        return client;
    });
    const [store] = useState(() => {
        const created = createGameState({
            appBaseUrl: '',
            // The scene's clock is somewhere else on purpose: only the real
            // one opens the celebration.
            freezeTime: new Date('2026-07-01T10:00:00.000Z'),
            isMock: local,
            localSandboxInitialStacks: local ? [] : undefined,
            localSandboxStorageKey: local ? 'new-year-fixture' : undefined,
            winterMode: 'summer',
        });
        created.getState().audio.setMasterMuted(muted);
        window.newYearShow = getNewYearShowStore(created);
        window.newYearEvents = [];
        return created;
    });
    useDisposeGameStateStore(store);
    useEffect(() => {
        document.documentElement.classList.toggle('dark', dark);
        return () => document.documentElement.classList.remove('dark');
    }, [dark]);

    return (
        <AppRouterContext.Provider value={router}>
            <PathnameContext.Provider value="/">
                <SearchParamsContext.Provider value={noSearchParams}>
                    <NuqsTestingAdapter hasMemory>
                        <QueryClientProvider client={queryClient}>
                            <GameStateContext.Provider value={store}>
                                <GameFlagsContext.Provider
                                    value={{ enableNewYearFireworksFlag: flag }}
                                >
                                    <GameAnalyticsProvider
                                        capture={(name, properties) =>
                                            window.newYearEvents?.push([
                                                name,
                                                properties,
                                            ])
                                        }
                                    >
                                        {children}
                                    </GameAnalyticsProvider>
                                </GameFlagsContext.Provider>
                            </GameStateContext.Provider>
                        </QueryClientProvider>
                    </NuqsTestingAdapter>
                </SearchParamsContext.Provider>
            </PathnameContext.Provider>
        </AppRouterContext.Provider>
    );
}

/** Switches between the two HUDs like `GameHud`. */
function NewYearHuds() {
    const active = useNewYearShowActive();
    return (
        <>
            {active ? (
                <NewYearShowHud />
            ) : (
                <div className="absolute top-32 left-2">
                    <NewYearHud />
                </div>
            )}
            <NewYearRecapLayer />
        </>
    );
}

/** The pieces of the show's HUD over a night garden, without the scene. */
export function NewYearHudFixture(props: NewYearFixtureProps) {
    return (
        <NewYearFixtureProviders {...props}>
            <div className="fixed inset-0 overflow-hidden bg-linear-to-b from-[#0d0b2b] via-[#1b1840] to-[#2c2a5e]">
                <div
                    aria-hidden
                    className="absolute inset-x-0 bottom-0 h-1/4 bg-[#1c2b25]"
                />
                <NewYearHuds />
            </div>
        </NewYearFixtureProviders>
    );
}

/** The whole `GameHud` of a garden that needs neither account nor API. */
export function NewYearGameHudFixture(
    props: NewYearFixtureProps & { suppressOpeningHud?: boolean },
) {
    const { suppressOpeningHud = false, ...rest } = props;
    return (
        <NewYearFixtureProviders local {...rest}>
            <div className="fixed inset-0 overflow-hidden bg-game-sky">
                <GameHud noWeather suppressOpeningHud={suppressOpeningHud} />
            </div>
        </NewYearFixtureProviders>
    );
}
