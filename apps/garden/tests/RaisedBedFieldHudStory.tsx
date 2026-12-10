import type { FavoriteItem } from '@gredice/client';
import { Modal } from '@gredice/ui/Modal';
import * as ReactQuery from '@tanstack/react-query';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import {
    type ComponentProps,
    type PropsWithChildren,
    useEffect,
    useMemo,
    useState,
} from 'react';
import { GameAnalyticsProvider } from '../../../packages/game/src/analytics/GameAnalyticsContext';
import { GameFlagsContext } from '../../../packages/game/src/GameFlagsContext';
import { useCurrentGarden } from '../../../packages/game/src/hooks/useCurrentGarden';
import {
    favoritesQueryKey,
    useSetFavorite,
} from '../../../packages/game/src/hooks/useFavorites';
import { gardenOperationsQueryKey } from '../../../packages/game/src/hooks/useGardenOperations';
import { operationDefinitionsQueryKey } from '../../../packages/game/src/hooks/useOperations';
import { queryKeys as raisedBedAiHistoryQueryKeys } from '../../../packages/game/src/hooks/useRaisedBedAiHistory';
import { queryKeys as raisedBedDiaryQueryKeys } from '../../../packages/game/src/hooks/useRaisedBedDiaryEntries';
import { queryKeys as raisedBedFieldDiaryQueryKeys } from '../../../packages/game/src/hooks/useRaisedBedFieldDiaryEntries';
import { RaisedBedFieldHud } from '../../../packages/game/src/hud/RaisedBedFieldHud';
import { FavoriteToggleButton } from '../../../packages/game/src/hud/raisedBed/FavoriteToggleButton';
import { RaisedBedField } from '../../../packages/game/src/hud/raisedBed/RaisedBedField';
import { RaisedBedFieldItem } from '../../../packages/game/src/hud/raisedBed/RaisedBedFieldItem';
import { RaisedBedFieldSuggestions } from '../../../packages/game/src/hud/raisedBed/RaisedBedFieldSuggestions';
import { RaisedBedInfo } from '../../../packages/game/src/hud/raisedBed/RaisedBedInfo';
import { SuncokretChatProvider } from '../../../packages/game/src/hud/SuncokretChatProvider';
import {
    createGameState,
    GameStateContext,
    useGameState,
} from '../../../packages/game/src/useGameState';
import {
    allPlants,
    allSorts,
    buildField,
    type RaisedBedScenario,
    TEST_GARDEN_ID,
    TEST_RAISED_BED_ID,
} from './raisedBedFieldHudScenarios';

const now = '2026-05-13T00:00:00.000Z';

function buildGarden(scenario: RaisedBedScenario) {
    const fields = scenario.fields.map((config, index) =>
        buildField(config, index + 1),
    );
    return {
        id: TEST_GARDEN_ID,
        name: 'Test garden',
        stacks: [],
        location: { lat: 45.739, lon: 16.572 },
        raisedBeds: [
            {
                id: TEST_RAISED_BED_ID,
                name: 'Raised Bed 1',
                blockId: 'raised-bed-1',
                physicalId: '1',
                fields,
                plantings: scenario.plantings ?? [],
                appliedOperations: [],
                status: scenario.raisedBedStatus ?? 'new',
                abandonReason: scenario.raisedBedAbandonReason ?? null,
                isValid: scenario.isRaisedBedValid ?? true,
                orientation: 'horizontal' as const,
                createdAt: now,
                updatedAt: now,
            },
        ],
    };
}

function createScenarioQueryClient(
    scenario: RaisedBedScenario,
    favorites: FavoriteItem[] = [],
    authenticated = true,
) {
    const queryClient = new ReactQuery.QueryClient({
        defaultOptions: {
            queries: { retry: false, staleTime: Infinity },
        },
    });
    const garden = buildGarden(scenario);

    queryClient.setQueryData(
        ['currentUser'],
        authenticated ? { id: 'test-user' } : null,
    );
    queryClient.setQueryData(['gardens'], [{ id: TEST_GARDEN_ID }]);
    queryClient.setQueryData(
        ['gardens', 'current', 'summer', TEST_GARDEN_ID],
        garden,
    );
    queryClient.setQueryData(['shopping-cart'], {
        id: 1,
        items: scenario.cartItems ?? [],
    });
    queryClient.setQueryData(['inventory'], { items: [] });
    if (authenticated) {
        queryClient.setQueryData(favoritesQueryKey, favorites);
    }
    queryClient.setQueryData(['plants'], scenario.plants ?? allPlants);
    if (scenario.sorts !== null)
        queryClient.setQueryData(['sorts'], scenario.sorts ?? allSorts);
    queryClient.setQueryData(['operations'], scenario.operations ?? []);
    queryClient.setQueryData(
        operationDefinitionsQueryKey.all,
        scenario.operations ?? [],
    );
    const operationHistoryItems = scenario.operationHistoryItems ?? [];
    const raisedBedOperationDiaryEntries =
        scenario.raisedBedOperationDiaryEntries ?? [];
    const operationDiaryEntries = scenario.operationDiaryEntries ?? [];
    queryClient.setQueryData(
        raisedBedDiaryQueryKeys.byId(TEST_RAISED_BED_ID),
        raisedBedOperationDiaryEntries,
    );
    queryClient.setQueryData(
        raisedBedAiHistoryQueryKeys.byId(TEST_GARDEN_ID, TEST_RAISED_BED_ID),
        [...raisedBedOperationDiaryEntries, ...operationDiaryEntries],
    );
    queryClient.setQueryData(
        gardenOperationsQueryKey({
            gardenId: TEST_GARDEN_ID,
            includeCompleted: true,
            pageSize: 20,
            raisedBedId: TEST_RAISED_BED_ID,
        }),
        {
            pages: [
                {
                    items: operationHistoryItems,
                    nextCursor: scenario.operationHistoryNextCursor ?? null,
                    total: operationHistoryItems.length,
                },
            ],
            pageParams: [undefined],
        },
    );

    for (const field of garden.raisedBeds[0]?.fields ?? []) {
        const fieldIds = garden.raisedBeds[0].fields
            .filter(
                (candidate) => candidate.positionIndex === field.positionIndex,
            )
            .map((candidate) => candidate.id);
        const fieldOperationHistoryItems = operationHistoryItems.filter(
            (operation) =>
                operation.raisedBedFieldId !== null &&
                fieldIds.includes(operation.raisedBedFieldId),
        );
        queryClient.setQueryData(
            raisedBedFieldDiaryQueryKeys.byId(
                TEST_RAISED_BED_ID,
                field.positionIndex,
            ),
            operationDiaryEntries,
        );
        queryClient.setQueryData(
            gardenOperationsQueryKey({
                gardenId: TEST_GARDEN_ID,
                includeCompleted: true,
                pageSize: 20,
                raisedBedId: TEST_RAISED_BED_ID,
                positionIndex: field.positionIndex,
            }),
            {
                pages: [
                    {
                        items: fieldOperationHistoryItems,
                        nextCursor: null,
                        total: fieldOperationHistoryItems.length,
                    },
                ],
                pageParams: [undefined],
            },
        );
    }

    return queryClient;
}

type FavoriteTestMode = 'authenticated' | 'guest' | 'mock' | 'sandbox';

type ProvidersProps = PropsWithChildren<{
    favorites?: FavoriteItem[];
    favoriteTestMode?: FavoriteTestMode;
    scenario: RaisedBedScenario;
    searchParams?: string;
}>;

export function RaisedBedHudTestProviders({
    children,
    scenario,
    favorites = [],
    favoriteTestMode = 'authenticated',
    searchParams,
}: ProvidersProps) {
    const queryClient = useMemo(
        () =>
            createScenarioQueryClient(
                scenario,
                favorites,
                favoriteTestMode === 'authenticated',
            ),
        [favorites, scenario, favoriteTestMode],
    );
    const gameStore = useMemo(
        () =>
            createGameState({
                appBaseUrl: 'http://localhost',
                freezeTime: new Date('2026-05-13T12:00:00.000Z'),
                isMock: favoriteTestMode === 'mock',
                localSandboxStorageKey:
                    favoriteTestMode === 'sandbox' ? 'test-sandbox' : undefined,
                winterMode: 'summer',
            }),
        [favoriteTestMode],
    );

    return (
        <NuqsTestingAdapter hasMemory searchParams={searchParams}>
            <ReactQuery.QueryClientProvider client={queryClient}>
                <GameStateContext.Provider value={gameStore}>
                    <GameFlagsContext.Provider value={{}}>
                        <SuncokretChatProvider gardenId={TEST_GARDEN_ID}>
                            <GameAnalyticsProvider
                                capture={(eventName, properties) => {
                                    window.dispatchEvent(
                                        new CustomEvent(
                                            'gredice:game-analytics',
                                            {
                                                detail: {
                                                    eventName,
                                                    properties,
                                                },
                                            },
                                        ),
                                    );
                                }}
                            >
                                {children}
                            </GameAnalyticsProvider>
                        </SuncokretChatProvider>
                    </GameFlagsContext.Provider>
                </GameStateContext.Provider>
            </ReactQuery.QueryClientProvider>
        </NuqsTestingAdapter>
    );
}

export function OperationFavoriteTestStory({
    favoriteTestMode,
    entityIds = [171],
    favorites,
}: {
    favoriteTestMode: FavoriteTestMode;
    entityIds?: number[];
    favorites?: FavoriteItem[];
}) {
    return (
        <RaisedBedHudTestProviders
            favoriteTestMode={favoriteTestMode}
            favorites={favorites}
            scenario={{ fields: [] }}
        >
            {entityIds.map((entityId) => (
                <FavoriteToggleButton
                    key={entityId}
                    entityId={entityId}
                    entityType="operation"
                    label={`Radnja ${entityId}`}
                />
            ))}
        </RaisedBedHudTestProviders>
    );
}

export function RemountedOperationFavoriteTestStory() {
    return (
        <RaisedBedHudTestProviders scenario={{ fields: [] }}>
            <RemountedOperationFavoriteTestContent />
        </RaisedBedHudTestProviders>
    );
}

function RemountedOperationFavoriteTestContent() {
    const [open, setOpen] = useState(true);
    const [duplicateError, setDuplicateError] = useState('');
    const favorite = useSetFavorite('operation', 171);

    return (
        <>
            {open && (
                <div data-testid="dialog-favorite">
                    <FavoriteToggleButton
                        entityId={171}
                        entityType="operation"
                        label="Radnja 171"
                    />
                </div>
            )}
            <div data-testid="other-favorite">
                <FavoriteToggleButton
                    entityId={171}
                    entityType="operation"
                    label="Radnja 171"
                />
            </div>
            <button type="button" onClick={() => setOpen(!open)}>
                {open ? 'Close dialog' : 'Reopen dialog'}
            </button>
            <button
                type="button"
                onClick={() =>
                    favorite.mutate(false, {
                        onError: (error) => setDuplicateError(error.message),
                    })
                }
            >
                Attempt overlapping removal
            </button>
            <output>{duplicateError}</output>
        </>
    );
}

export function RaisedBedFieldHudStory({
    scenario,
    positionIndex,
    favorites = [],
    cellSize = 80,
    searchParams,
}: {
    scenario: RaisedBedScenario;
    positionIndex: number;
    favorites?: FavoriteItem[];
    cellSize?: number;
    searchParams?: string;
}) {
    const cartItem =
        scenario.cartItems?.find(
            (item) => item.positionIndex === positionIndex,
        ) ?? null;
    return (
        <RaisedBedHudTestProviders
            scenario={scenario}
            favorites={favorites}
            searchParams={searchParams}
        >
            <div
                data-testid="hud-cell"
                className="relative"
                style={{
                    width: `${cellSize}px`,
                    height: `${cellSize}px`,
                    margin: '40px',
                }}
            >
                <CurrentRaisedBedFieldItem
                    cartPlantItem={cartItem}
                    gardenId={TEST_GARDEN_ID}
                    isCartPending={false}
                    raisedBedId={TEST_RAISED_BED_ID}
                    positionIndex={positionIndex}
                />
            </div>
        </RaisedBedHudTestProviders>
    );
}

export function RaisedBedInfoModalStory({
    scenario,
}: {
    scenario: RaisedBedScenario;
}) {
    return (
        <RaisedBedHudTestProviders scenario={scenario}>
            <RaisedBedInfoModalStoryContent />
        </RaisedBedHudTestProviders>
    );
}

export function RaisedBedCloseupHudStory({
    scenario,
    searchParams,
}: {
    scenario: RaisedBedScenario;
    searchParams?: string;
}) {
    return (
        <RaisedBedHudTestProviders
            scenario={scenario}
            searchParams={searchParams}
        >
            <RaisedBedCloseupHudStoryContent />
        </RaisedBedHudTestProviders>
    );
}

function RaisedBedCloseupHudStoryContent() {
    const setView = useGameState((state) => state.setView);

    useEffect(() => {
        setView({
            view: 'closeup',
            block: {
                id: 'raised-bed-1',
                name: 'Raised_Bed',
                rotation: 0,
            },
        });
    }, [setView]);

    return (
        <div className="relative h-[620px] w-[720px]">
            <RaisedBedFieldHud />
        </div>
    );
}

function RaisedBedInfoModalStoryContent() {
    const { data: garden } = useCurrentGarden();
    const raisedBed = garden?.raisedBeds[0];

    if (!garden || !raisedBed) {
        return null;
    }

    return (
        <Modal
            open
            title="Informacije o gredici"
            modal={false}
            className="overflow-x-hidden md:max-w-4xl md:border-tertiary md:border-b-4"
        >
            <RaisedBedInfo gardenId={garden.id} raisedBed={raisedBed} />
        </Modal>
    );
}

export function RaisedBedFieldSuggestionsStory({
    scenario,
    raisedBedId = TEST_RAISED_BED_ID,
}: {
    scenario: RaisedBedScenario;
    raisedBedId?: number;
}) {
    return (
        <RaisedBedHudTestProviders scenario={scenario}>
            <RaisedBedFieldSuggestions
                gardenId={TEST_GARDEN_ID}
                raisedBedId={raisedBedId}
            />
        </RaisedBedHudTestProviders>
    );
}

export function RaisedBedFieldDndDialogStory({
    scenario,
}: {
    scenario: RaisedBedScenario;
}) {
    const [isDialogOpen, setIsDialogOpen] = useState(false);

    return (
        <RaisedBedHudTestProviders scenario={scenario}>
            <button
                type="button"
                onClick={() => setIsDialogOpen((open) => !open)}
            >
                Toggle dialog
            </button>
            {isDialogOpen && (
                <div role="dialog" data-state="open">
                    Test dialog
                </div>
            )}
            <div className="ml-12 size-60">
                <RaisedBedField
                    gardenId={TEST_GARDEN_ID}
                    raisedBedId={TEST_RAISED_BED_ID}
                />
            </div>
        </RaisedBedHudTestProviders>
    );
}

function CurrentRaisedBedFieldItem(
    props: Omit<
        ComponentProps<typeof RaisedBedFieldItem>,
        'raisedBed' | 'isGardenLoading'
    >,
) {
    const { data: garden, isLoading } = useCurrentGarden();
    return (
        <RaisedBedFieldItem
            {...props}
            isGardenLoading={isLoading}
            raisedBed={garden?.raisedBeds.find(
                (bed) => bed.id === props.raisedBedId,
            )}
        />
    );
}
