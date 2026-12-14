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
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { useCameraSnapshot } from '../../../packages/game/src/controls/cameraSnapshots';
import { GameHud } from '../../../packages/game/src/GameHud';
import { GameScene } from '../../../packages/game/src/GameScene';
import { currentAccountKeys } from '../../../packages/game/src/hooks/useCurrentAccount';
import {
    currentGardenKeys,
    useCurrentGarden,
} from '../../../packages/game/src/hooks/useCurrentGarden';
import { queryKey as currentUserQueryKeys } from '../../../packages/game/src/hooks/useCurrentUser';
import { dailyRewardKeys } from '../../../packages/game/src/hooks/useDailyReward';
import { detailedRaisedBedInspectionReportsQueryKey } from '../../../packages/game/src/hooks/useDetailedRaisedBedInspectionReports';
import { gardenAccountGroupsKeys } from '../../../packages/game/src/hooks/useGardenAccountGroups';
import { useGardensKeys } from '../../../packages/game/src/hooks/useGardens';
import { useShoppingCartQueryKey } from '../../../packages/game/src/hooks/useShoppingCart';
import {
    type TutorialChecklistState,
    tutorialChecklistKeys,
} from '../../../packages/game/src/hooks/useTutorialChecklist';
import { useRaisedBedCloseupFrame } from '../../../packages/game/src/hud/raisedBed/raisedBedCloseupFrame';
import {
    createGameState,
    GameStateContext,
    useDisposeGameStateStore,
    useGameState,
} from '../../../packages/game/src/useGameState';
import {
    useRaisedBedCloseup,
    useSetRaisedBedCloseupParam,
} from '../../../packages/game/src/useRaisedBedCloseup';
import { createBlockOptionsFixtureBlockData } from '../../../packages/game/tests/blockOptionsFixtureData';
import {
    type RaisedBedCloseupFixtureBed,
    raisedBedCloseupFixtureBedCenter,
    raisedBedCloseupFixtureBedName,
    raisedBedCloseupFixtureCartItems,
    raisedBedCloseupFixtureDayTime,
    raisedBedCloseupFixtureGarden,
    raisedBedCloseupFixtureGardenId,
    raisedBedCloseupFixtureNightTime,
    raisedBedCloseupFixtureSearchParams,
    raisedBedCloseupFixtureSorts,
    raisedBedCloseupFixtureTutorialChecklist,
    raisedBedCloseupFixtureTutorialTaskKey,
} from './raisedBedCloseupFixtureData';

export type RaisedBedCloseupFixtureProps = {
    bed?: RaisedBedCloseupFixtureBed;
    duplicateBedName?: boolean;
    guest?: boolean;
    night?: boolean;
    startAtOverview?: boolean;
    renderDetails?: boolean;
    staticOpaqueSceneCache?: boolean;
    startInBedDiary?: boolean;
    tutorialState?: TutorialChecklistState;
    /** The account's sunflower balance. */
    sunflowers?: number;
};

type Vector = readonly [x: number, y: number, z: number];

function subtract(a: Vector, b: Vector): Vector {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a: Vector, b: Vector): Vector {
    return [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ];
}

function dot(a: Vector, b: Vector) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function normalize(a: Vector): Vector {
    const length = Math.hypot(...a) || 1;
    return [a[0] / length, a[1] / length, a[2] / length];
}

/**
 * Where an orthographic camera at `position`, looking at `target`, draws
 * the middle of the fixture's bed: pixels right of and below the middle of
 * the scene. Worked out apart from the camera rig, to check it.
 */
function bedScreenOffset(position: Vector, target: Vector, zoom: number) {
    const backward = normalize(subtract(position, target));
    const screenRight = normalize(cross([0, 1, 0], backward));
    const screenUp = cross(backward, screenRight);
    const fromTarget = subtract(
        [
            raisedBedCloseupFixtureBedCenter.x,
            target[1],
            raisedBedCloseupFixtureBedCenter.z,
        ],
        target,
    );
    return {
        x: dot(fromTarget, screenRight) * zoom,
        y: -dot(fromTarget, screenUp) * zoom,
    };
}

/**
 * Tells a spec how the close-up is framed: the frame the HUD asked for,
 * whether the camera has stopped, and where the camera draws the middle of
 * the bed, in pixels from the middle of the scene.
 */
function CloseupFrameProbe() {
    const frame = useRaisedBedCloseupFrame();
    const active = useGameState((state) => state.closeupCameraActive);
    const settled = useGameState((state) => state.closeupCameraSettled);
    const camera = useCameraSnapshot((snapshot) => snapshot);
    const bedOffset = useMemo(
        () =>
            camera
                ? bedScreenOffset(camera.position, camera.target, camera.zoom)
                : null,
        [camera],
    );

    return (
        <output
            data-closeup-bed-offset-x={bedOffset?.x}
            data-closeup-bed-offset-y={bedOffset?.y}
            data-closeup-camera-active={active ? 'true' : 'false'}
            data-closeup-camera-settled={settled ? 'true' : 'false'}
            data-closeup-camera-zoom={camera?.zoom}
            data-closeup-frame-offset-x={frame?.offsetX}
            data-closeup-frame-offset-y={frame?.offsetY}
            data-closeup-frame-scale={frame?.scale}
            hidden
        />
    );
}

/** Opens the bed's close-up, as the scene does for a link to the bed. */
function ConnectCloseup() {
    const { data: garden } = useCurrentGarden();
    useRaisedBedCloseup(garden);
    return null;
}

function OpenFixtureBed() {
    const { mutate } = useSetRaisedBedCloseupParam();
    return (
        <button
            type="button"
            data-testid="focus-fixture-bed"
            onClick={() => void mutate(raisedBedCloseupFixtureBedName)}
        >
            Open bed
        </button>
    );
}

function RaisedBedCloseupFixtureProviders({
    bed = 'full',
    children,
    duplicateBedName = false,
    guest = false,
    night = false,
    startAtOverview = false,
    startInBedDiary = false,
    sunflowers = 1_212_281,
    tutorialState,
}: RaisedBedCloseupFixtureProps & { children: ReactNode }) {
    useState(() => {
        // A returning player: the controls help has been read and closed,
        // and so has a finished tutorial checklist.
        const seen = { dismissedAt: Date.now(), seenVersion: 3 };
        window.localStorage.setItem(
            'game-controls-tooltip-v1',
            JSON.stringify({ desktop: seen, mobile: seen, tablet: seen }),
        );
        window.localStorage.setItem(
            'game:tutorial-checklist:completed-dismissed-v1',
            `day-1:${raisedBedCloseupFixtureTutorialTaskKey}`,
        );
        return null;
    });
    const time = night
        ? raisedBedCloseupFixtureNightTime
        : raisedBedCloseupFixtureDayTime;
    const queryClient = useMemo(() => {
        const client = new QueryClient({
            defaultOptions: {
                queries: { retry: false, staleTime: Infinity },
                mutations: { retry: false },
            },
        });
        const garden = raisedBedCloseupFixtureGarden(bed, time);
        const targetBed = garden.raisedBeds[0];
        if (duplicateBedName && targetBed) {
            const blockId = 'raised-bed-with-the-same-name';
            garden.raisedBeds.unshift({
                ...targetBed,
                id: targetBed.id + 1,
                blockId,
                fields: [],
            });
            garden.stacks.push({
                position: { x: 7, y: 0, z: 7 },
                blocks: [{ id: blockId, name: 'Raised_Bed', rotation: 0 }],
            });
        }
        const cartItems = raisedBedCloseupFixtureCartItems(bed);
        client.setQueryData(currentUserQueryKeys.currentUser, {
            id: 'closeup-user',
            userName: 'vrtlar@example.test',
            displayName: 'Vrtlar',
            isTemporary: guest,
            createdAt: new Date('2026-05-01T08:00:00Z'),
        });
        client.setQueryData(currentAccountKeys, {
            id: 'closeup-account',
            timeZone: 'Europe/Zagreb',
            createdAt: '2026-05-01T08:00:00Z',
            updatedAt: '2026-05-01T08:00:00Z',
            sunflowers: { amount: sunflowers, history: [], nextCursor: null },
        });
        client.setQueryData(useShoppingCartQueryKey, {
            id: 1,
            accountId: 'closeup-account',
            status: 'new',
            isDeleted: false,
            createdAt: '2026-06-01T08:00:00Z',
            updatedAt: '2026-06-01T08:00:00Z',
            items: cartItems,
            notes: [],
            total: cartItems.length * 1.5,
            totalSunflowers: 0,
            allowPurchase: true,
            hasDeliverableItems: false,
        });
        client.setQueryData(useGardensKeys, [garden]);
        client.setQueryData(gardenAccountGroupsKeys, [
            {
                accountId: 'closeup-account',
                isCurrent: true,
                gardens: [garden],
            },
        ]);
        client.setQueryData(
            currentGardenKeys('summer', raisedBedCloseupFixtureGardenId),
            garden,
        );
        client.setQueryData(
            detailedRaisedBedInspectionReportsQueryKey(
                raisedBedCloseupFixtureGardenId,
            ),
            { reports: [] },
        );
        client.setQueryData(['blocks'], createBlockOptionsFixtureBlockData());
        client.setQueryData(['sorts'], raisedBedCloseupFixtureSorts);
        client.setQueryData(['operations'], []);
        client.setQueryData(['inventory'], { items: [] });
        client.setQueryData(['weather', 'now', null], null);
        client.setQueryData(dailyRewardKeys, {
            current: { amount: 30, day: 3 },
            next: { amount: 40 },
        });
        client.setQueryData(
            tutorialChecklistKeys,
            tutorialState ?? raisedBedCloseupFixtureTutorialChecklist(bed),
        );
        return client;
    }, [bed, duplicateBedName, guest, sunflowers, time, tutorialState]);
    const store = useMemo(
        () =>
            createGameState({
                appBaseUrl: window.location.origin,
                spriteBaseUrl: window.location.origin,
                isMock: false,
                authenticatedGardenQueriesEnabled: true,
                freezeTime: new Date(time),
                dayNightCycleDisabled: false,
                initialQualitySetting: 'low',
                winterMode: 'summer',
            }),
        [time],
    );
    useDisposeGameStateStore(store);
    useEffect(() => {
        // The garden app's theme provider follows the game clock.
        document.documentElement.classList.toggle('dark', night);
        return () => document.documentElement.classList.remove('dark');
    }, [night]);

    // The HUD's dialogs keep their open state in the URL.
    const initialSearchParams = startAtOverview
        ? ''
        : `${raisedBedCloseupFixtureSearchParams}${startInBedDiary ? '&gredica-kartica=diary' : ''}`;
    const [destination, setDestination] = useState(`/${initialSearchParams}`);
    const router = useMemo(
        () =>
            ({
                back: () => undefined,
                bfcacheId: 'raised-bed-closeup-fixture',
                forward: () => undefined,
                prefetch: () => undefined,
                push: setDestination,
                refresh: () => undefined,
                replace: setDestination,
            }) satisfies AppRouterInstance,
        [],
    );
    const searchParams = useMemo(
        () => new URL(destination, 'https://vrt.gredice.test').searchParams,
        [destination],
    );

    return (
        <AppRouterContext.Provider value={router}>
            <PathnameContext.Provider value="/">
                <SearchParamsContext.Provider value={searchParams}>
                    <NuqsTestingAdapter
                        hasMemory
                        searchParams={initialSearchParams}
                    >
                        <QueryClientProvider client={queryClient}>
                            <GameStateContext.Provider value={store}>
                                <div
                                    className="fixed inset-0 overflow-hidden bg-game-sky"
                                    data-raised-bed-closeup-fixture={bed}
                                >
                                    {children}
                                    <CloseupFrameProbe />
                                </div>
                            </GameStateContext.Provider>
                        </QueryClientProvider>
                    </NuqsTestingAdapter>
                </SearchParamsContext.Provider>
            </PathnameContext.Provider>
        </AppRouterContext.Provider>
    );
}

/**
 * The raised-bed close-up as the garden shows it: the real scene and camera
 * with the whole `GameHud` over them, on a seeded query cache. It fills the
 * page, so the viewport is the phone, tablet or desktop under test. It
 * needs WebGL.
 */
export function RaisedBedCloseupSceneFixture(
    props: RaisedBedCloseupFixtureProps,
) {
    return (
        <RaisedBedCloseupFixtureProviders {...props}>
            <GameScene
                className="size-full"
                noSound
                noWeather
                quality="low"
                renderDetails={props.renderDetails ?? false}
                staticOpaqueSceneCache={props.staticOpaqueSceneCache ?? false}
                suppressOpeningHud
            />
            {props.startAtOverview && <OpenFixtureBed />}
        </RaisedBedCloseupFixtureProviders>
    );
}

/**
 * The close-up's whole `GameHud` without the scene behind it, for layout
 * checks that need no WebGL.
 */
export function RaisedBedCloseupHudFixture(
    props: RaisedBedCloseupFixtureProps,
) {
    return (
        <RaisedBedCloseupFixtureProviders {...props}>
            <ConnectCloseup />
            <GameHud noWeather suppressOpeningHud />
        </RaisedBedCloseupFixtureProviders>
    );
}
