import {
    GameCameraIcon,
    GameIdeaIcon,
    GameSpeakerIcon,
} from '@gredice/ui/GameIcons';
import * as ReactQuery from '@tanstack/react-query';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { type ReactNode, useEffect, useMemo } from 'react';
import { GameFlagsContext } from '../../../packages/game/src/GameFlagsContext';
import {
    gameHudBottomBarClassName,
    gameHudBottomControlsClassName,
    gameHudBottomItemsClassName,
} from '../../../packages/game/src/GameHud';
import {
    currentGardenKeys,
    useCurrentGarden,
} from '../../../packages/game/src/hooks/useCurrentGarden';
import { gardenAccountGroupsKeys } from '../../../packages/game/src/hooks/useGardenAccountGroups';
import { gardenOperationsQueryKey } from '../../../packages/game/src/hooks/useGardenOperations';
import { raisedBedGardenNotificationsQueryKey } from '../../../packages/game/src/hooks/useRaisedBedGardenNotifications';
import { useShoppingCartQueryKey } from '../../../packages/game/src/hooks/useShoppingCart';
import { CameraHud } from '../../../packages/game/src/hud/CameraHud';
import { ControlsTooltipHud } from '../../../packages/game/src/hud/ControlsTooltipHud';
import { HudControlButton } from '../../../packages/game/src/hud/components/HudControlButton';
import {
    HudControlsDock,
    HudControlsDockProvider,
} from '../../../packages/game/src/hud/HudControlsDock';
import { RaisedBedDiaryAiAction } from '../../../packages/game/src/hud/raisedBed/RaisedBedDiaryAiAction';
import { SuncokretChatHud } from '../../../packages/game/src/hud/SuncokretChatHud';
import {
    SuncokretChatProvider,
    type SuncokretChatTarget,
} from '../../../packages/game/src/hud/SuncokretChatProvider';
import { SuncokretChatTrigger } from '../../../packages/game/src/hud/SuncokretChatTrigger';
import { GameModal } from '../../../packages/game/src/shared-ui/game-modal';
import {
    createGameState,
    GameStateContext,
} from '../../../packages/game/src/useGameState';
import {
    useCurrentGardenIdParam,
    useRaisedBedCloseupParams,
} from '../../../packages/game/src/useUrlState';
import {
    allSorts,
    buildField,
    buildOperation,
    testSorts,
} from './raisedBedFieldHudScenarios';

const gardenId = 1;
const raisedBedId = 11;
const raisedBedBlock = {
    id: 'raised-bed-active',
    name: 'Raised_Bed',
    rotation: 0,
};

const garden = {
    id: gardenId,
    name: 'Aleksov vrt',
    isSandbox: false,
    backgroundPalette: 'default',
    farmId: null,
    location: { lat: 45.739, lon: 16.572 },
    raisedBeds: [
        {
            id: raisedBedId,
            name: 'Sunčano Sunce',
            blockId: raisedBedBlock.id,
            physicalId: 'A1',
            fields: [
                {
                    ...buildField(
                        {
                            positionIndex: 1,
                            plantSortId: testSorts.tomato.id,
                            plantStatus: 'sprouted',
                        },
                        1,
                    ),
                    raisedBedId,
                },
            ],
            appliedOperations: [],
            weedState: null,
            status: 'active',
            abandonReason: null,
            isValid: true,
            orientation: 'horizontal',
            createdAt: '2026-07-01T12:00:00.000Z',
            updatedAt: '2026-07-01T12:00:00.000Z',
        },
    ],
    stacks: [
        {
            position: { x: 0, y: 0, z: 0 },
            blocks: [raisedBedBlock],
        },
    ],
};

const wateringOperationBase = buildOperation({
    id: 77,
    name: 'watering-raised-bed',
    label: 'Zalijevanje gredice',
    stageName: 'maintenance',
    stageLabel: 'Održavanje',
});
const wateringOperation = {
    ...wateringOperationBase,
    attributes: {
        ...wateringOperationBase.attributes,
        application: 'raisedBedFull' as const,
    },
};
const resistanceOperation = buildOperation({
    id: 569,
    name: 'applyTomatoResiliencePreparation',
    label: 'Jačanje otpornosti rajčice i patlidžana',
    stageName: 'maintenance',
    stageLabel: 'Održavanje',
});
const recommendationSorts = allSorts.map((plantSort) =>
    plantSort.id === testSorts.tomato.id
        ? {
              ...plantSort,
              information: {
                  ...plantSort.information,
                  plant: {
                      ...plantSort.information.plant,
                      information: {
                          ...plantSort.information.plant.information,
                          operations: [resistanceOperation],
                      },
                  },
              },
          }
        : plantSort,
);

const harvestReadyGarden = {
    ...garden,
    raisedBeds: garden.raisedBeds.map((bed) => ({
        ...bed,
        fields: bed.fields.map((field) => ({
            ...field,
            plantStatus: 'ready',
        })),
    })),
};

type ReturnVisit =
    | 'completed'
    | 'completed-bed'
    | 'harvest'
    | 'quiet'
    | 'scheduled';

function createQueryClient(returnVisit?: ReturnVisit) {
    const queryClient = new ReactQuery.QueryClient({
        defaultOptions: {
            queries: { retry: false, staleTime: Infinity },
        },
    });
    queryClient.setQueryData(
        ['gardens'],
        [
            { id: gardenId, name: garden.name, isSandbox: false },
            { id: 2, name: 'Drugi vrt', isSandbox: false },
        ],
    );
    queryClient.setQueryData(
        currentGardenKeys('summer', gardenId),
        returnVisit === 'harvest' ? harvestReadyGarden : garden,
    );
    queryClient.setQueryData(gardenAccountGroupsKeys, [
        {
            accountId: 'review-account',
            isCurrent: true,
            gardens: [
                { id: gardenId, name: garden.name, isSandbox: false },
                { id: 2, name: 'Drugi vrt', isSandbox: false },
            ],
        },
    ]);
    queryClient.setQueryData(currentGardenKeys('summer', 2), {
        ...garden,
        id: 2,
        name: 'Drugi vrt',
        raisedBeds: [],
        stacks: [],
    });
    queryClient.setQueryData(
        ['operations'],
        [wateringOperation, resistanceOperation],
    );
    queryClient.setQueryData(['sorts'], recommendationSorts);
    queryClient.setQueryData(['currentUser'], { id: 'review-user' });
    if (returnVisit) {
        const time = new Date('2026-07-01T10:00:00Z');
        queryClient.setQueryData(
            raisedBedGardenNotificationsQueryKey(gardenId),
            returnVisit === 'completed' || returnVisit === 'completed-bed'
                ? [
                      {
                          id: 'operation-done',
                          header: 'Zalijevanje je završeno',
                          content: 'Farma je zalila gredicu.',
                          category: 'garden',
                          type: 'operation_completed',
                          priority: 'high',
                          gardenId,
                          raisedBedId,
                          imageUrl: null,
                          iconUrl: null,
                          linkUrl:
                              returnVisit === 'completed'
                                  ? 'https://vrt.gredice.com/?gredica=Sun%C4%8Dano+Sunce&polje=2'
                                  : 'https://vrt.gredice.com/?gredica=Sun%C4%8Dano+Sunce',
                          metadata: {},
                          readAt: null,
                          timestamp: time,
                          createdAt: time,
                      },
                  ]
                : [],
        );
        queryClient.setQueryData(
            gardenOperationsQueryKey({
                gardenId,
                includeCompleted: false,
                pageSize: 1,
                upcomingFrom: '2026-07-01',
            }),
            {
                pageParams: [undefined],
                pages: [
                    {
                        items:
                            returnVisit === 'scheduled'
                                ? [
                                      {
                                          id: 781,
                                          raisedBedId,
                                          raisedBedFieldId: null,
                                          status: 'planned',
                                          scheduledDate: '2026-07-03T08:00:00Z',
                                          scheduledAt: '2026-06-22T11:00:00Z',
                                      },
                                  ]
                                : [],
                        nextCursor: null,
                        total: returnVisit === 'scheduled' ? 1 : 0,
                    },
                ],
            },
        );
    }
    return queryClient;
}

function ShoppingCartQueryProbe() {
    const { data = 'učitavanje' } = ReactQuery.useQuery({
        queryKey: useShoppingCartQueryKey,
        queryFn: async () => {
            const response = await fetch('/api/test/suncokret-shopping-cart');
            if (!response.ok) {
                throw new Error('Shopping-cart test query failed');
            }
            return response.text();
        },
    });

    return <output aria-label="Verzija košarice">{data}</output>;
}

function ReviewContainer({
    inModal,
    children,
}: {
    inModal: boolean;
    children: ReactNode;
}) {
    return inModal ? (
        <GameModal open title="Dnevnik gredice" className="h-[75dvh] max-w-4xl">
            {children}
        </GameModal>
    ) : (
        children
    );
}

function ChatProvider({ children }: { children: ReactNode }) {
    const { data: currentGarden } = useCurrentGarden();
    return (
        <SuncokretChatProvider gardenId={currentGarden?.id ?? null}>
            {children}
        </SuncokretChatProvider>
    );
}

/**
 * The bottom of the game HUD as `GameHud` lays it out: Suncokret in the
 * corner and the button row in its dock above a stand-in item tray.
 */
function ControlsDockFrame({ children }: { children: ReactNode }) {
    return (
        <HudControlsDockProvider>
            <div className="relative h-screen w-screen overflow-hidden">
                <div
                    data-game-hud-bottom-right
                    className="pointer-events-none absolute right-3 bottom-2 z-40 md:right-4 md:bottom-4"
                >
                    {children}
                </div>
                <div className={gameHudBottomBarClassName}>
                    <div
                        data-testid="bottom-controls"
                        className={gameHudBottomControlsClassName}
                    >
                        <HudControlsDock>
                            <CameraHud />
                            <HudControlButton
                                icon={<GameSpeakerIcon />}
                                label="Ugasi zvuk"
                            />
                            <HudControlButton
                                icon={<GameCameraIcon />}
                                label="Jesenski foto trenuci"
                            />
                            <ControlsTooltipHud />
                            <HudControlButton
                                icon={<GameIdeaIcon />}
                                label="Što je novo"
                            />
                        </HudControlsDock>
                    </div>
                    <div
                        data-game-hud-bottom-items
                        className={gameHudBottomItemsClassName}
                    >
                        <div
                            data-testid="stand-in-tray"
                            className="pointer-events-auto mx-3 mb-3 h-[98px] max-w-[26rem] flex-1 rounded-[22px] border-[3px] border-b-[6px] bg-background md:mx-auto md:mb-4 md:w-[30rem] md:flex-none"
                        />
                    </div>
                </div>
            </div>
        </HudControlsDockProvider>
    );
}

function GardenSwitch() {
    const [, setGardenId] = useCurrentGardenIdParam();
    return (
        <button type="button" onClick={() => void setGardenId(2)}>
            Otvori drugi vrt
        </button>
    );
}

function ReturnDestinationProbe() {
    const [target] = useRaisedBedCloseupParams();
    return (
        <output aria-label="Odredište posjeta">
            {[
                target.gredica,
                target['gredica-id'],
                target.polje,
                target['polje-kartica'],
                target['gredica-kartica'],
            ]
                .filter((value) => value !== null)
                .join(' / ')}
        </output>
    );
}

export function SuncokretChatHudStory({
    reviewImageUrls = ['/web-app-manifest-192x192.png'],
    review = false,
    reviewInModal = false,
    switchGarden = false,
    freshReview = false,
    contextTarget,
    debug = false,
    fieldUiTarget,
    focusedRaisedBed = false,
    observeShoppingCart = false,
    settingsSection,
    returnVisit,
    controlsDock = false,
}: {
    /** Lay Suncokret out beside the bottom-left button row, as in the game. */
    controlsDock?: boolean;
    reviewImageUrls?: string[];
    review?: boolean;
    reviewInModal?: boolean;
    switchGarden?: boolean;
    freshReview?: boolean;
    contextTarget?: SuncokretChatTarget;
    debug?: boolean;
    fieldUiTarget?: SuncokretChatTarget;
    focusedRaisedBed?: boolean;
    observeShoppingCart?: boolean;
    settingsSection?: string;
    returnVisit?: ReturnVisit;
}) {
    const queryClient = useMemo(
        () => createQueryClient(returnVisit),
        [returnVisit],
    );
    // Tests ripen the plants, or clear them, so the greeting changes while
    // it is shown: `detail` true makes them ready to harvest.
    useEffect(() => {
        const setHarvestReady = (event: Event) => {
            const ready = event instanceof CustomEvent && event.detail === true;
            queryClient.setQueryData(
                currentGardenKeys('summer', gardenId),
                ready ? harvestReadyGarden : garden,
            );
        };
        window.addEventListener('test-suncokret-harvest', setHarvestReady);
        return () =>
            window.removeEventListener(
                'test-suncokret-harvest',
                setHarvestReady,
            );
    }, [queryClient]);
    const gameStore = useMemo(() => {
        const store = createGameState({
            appBaseUrl: 'http://localhost',
            freezeTime: new Date('2026-07-01T12:00:00.000Z'),
            isMock: false,
            winterMode: 'summer',
        });
        if (focusedRaisedBed) {
            store.getState().setView({
                view: 'closeup',
                block: raisedBedBlock,
            });
        }
        return store;
    }, [focusedRaisedBed]);
    // Tests step into the raised bed close-up and back out: `detail` true
    // focuses the bed.
    useEffect(() => {
        const setCloseup = (event: Event) => {
            gameStore
                .getState()
                .setView(
                    event instanceof CustomEvent && event.detail === true
                        ? { view: 'closeup', block: raisedBedBlock }
                        : { view: 'normal' },
                );
        };
        window.addEventListener('test-suncokret-closeup', setCloseup);
        return () =>
            window.removeEventListener('test-suncokret-closeup', setCloseup);
    }, [gameStore]);
    const searchParams = new URLSearchParams({ vrt: gardenId.toString() });
    if (settingsSection) {
        searchParams.set('pregled', settingsSection);
    }

    return (
        <NuqsTestingAdapter hasMemory searchParams={searchParams.toString()}>
            <ReactQuery.QueryClientProvider client={queryClient}>
                <GameStateContext.Provider value={gameStore}>
                    <GameFlagsContext.Provider
                        value={{
                            enableSuncokretDebugFlag: debug,
                        }}
                    >
                        <ChatProvider>
                            {switchGarden && <GardenSwitch />}
                            {review && (
                                <ReviewContainer inModal={reviewInModal}>
                                    <RaisedBedDiaryAiAction
                                        gardenId={gardenId}
                                        raisedBedId={raisedBedId}
                                        positionIndex={1}
                                        entryName="Fotografiranje gredice"
                                        imageUrls={reviewImageUrls}
                                        referenceDate="2026-09-22T12:00:00Z"
                                        historyEntries={
                                            freshReview
                                                ? []
                                                : [
                                                      {
                                                          id: 501,
                                                          description:
                                                              '## Sažetak stanja\nGrah ima zrele mahune.',
                                                          timestamp: new Date(
                                                              '2026-09-22T12:00:00Z',
                                                          ),
                                                          imageUrls:
                                                              reviewImageUrls,
                                                      },
                                                      {
                                                          id: 500,
                                                          description:
                                                              '## Prethodna analiza\nGrah raste.',
                                                          timestamp: new Date(
                                                              '2026-09-21T12:00:00Z',
                                                          ),
                                                          imageUrls:
                                                              reviewImageUrls,
                                                      },
                                                  ]
                                        }
                                    />
                                </ReviewContainer>
                            )}
                            {observeShoppingCart ? (
                                <ShoppingCartQueryProbe />
                            ) : null}
                            {fieldUiTarget ? (
                                <GameModal open title="Kartica biljke">
                                    <SuncokretChatTrigger
                                        title="Pitaj Suncokreta iz kartice biljke"
                                        target={fieldUiTarget}
                                    />
                                </GameModal>
                            ) : contextTarget ? (
                                <SuncokretChatTrigger
                                    title="Pitaj Suncokreta u kontekstu"
                                    target={contextTarget}
                                />
                            ) : null}
                            {controlsDock ? (
                                <ControlsDockFrame>
                                    <SuncokretChatHud
                                        showGardenUpdates={Boolean(returnVisit)}
                                    />
                                </ControlsDockFrame>
                            ) : (
                                <SuncokretChatHud
                                    showGardenUpdates={Boolean(returnVisit)}
                                />
                            )}
                            {returnVisit ? <ReturnDestinationProbe /> : null}
                        </ChatProvider>
                    </GameFlagsContext.Provider>
                </GameStateContext.Provider>
            </ReactQuery.QueryClientProvider>
        </NuqsTestingAdapter>
    );
}
