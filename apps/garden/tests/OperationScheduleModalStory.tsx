import type { OperationData } from '@gredice/client';
import * as ReactQuery from '@tanstack/react-query';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { useMemo, useState } from 'react';
import {
    type GardenOperationItem,
    gardenOperationsQueryKey,
} from '../../../packages/game/src/hooks/useGardenOperations';
import { operationDefinitionsQueryKey } from '../../../packages/game/src/hooks/useOperations';
import type { ShoppingCartItemData } from '../../../packages/game/src/hooks/useShoppingCart';
import { OperationScheduleModal } from '../../../packages/game/src/hud/raisedBed/shared/OperationScheduleModal';
import { LocalHudPreviewContext } from '../../../packages/game/src/localPreview';
import {
    createGameState,
    GameStateContext,
} from '../../../packages/game/src/useGameState';
import {
    buildField,
    buildOperation,
    TEST_GARDEN_ID,
    TEST_RAISED_BED_ID,
    testSorts,
} from './raisedBedFieldHudScenarios';

/** "Today" in the story: Sunday 21 June 2026, so the 22nd opens selected. */
const storyNow = '2026-06-21T10:00:00.000Z';
const storyPositionIndex = 0;

export type OperationScheduleModalStoryVariant = 'plain' | 'watering' | 'bare';

const hoeingOperation = {
    ...buildOperation({
        id: 201,
        name: 'hoeing',
        label: 'Okopavanje',
        stageName: 'maintenance',
        stageLabel: 'Održavanje',
    }),
    information: {
        description: 'Okopavanje tla oko biljke.',
        shortDescription:
            'Rahlimo tlo oko biljke da lakše diše i bolje upija vodu.',
        name: 'hoeing',
        label: 'Okopavanje',
        instructions: 'Okopaj tlo oko biljke.',
    },
    prices: { perOperation: 1.2 },
} satisfies OperationData;

const wateringOperation = {
    ...buildOperation({
        id: 301,
        name: 'surface-raised-bed-watering',
        label: 'Površinsko zalijevanje gredice (20L)',
        stageName: 'watering',
        stageLabel: 'Zalijevanje',
    }),
    information: {
        description: 'Površinsko zalijevanje cijele gredice.',
        shortDescription:
            'Zalijevamo cijelu gredicu s 20 litara vode, uz korijen biljaka.',
        name: 'surface-raised-bed-watering',
        label: 'Površinsko zalijevanje gredice (20L)',
        instructions: 'Zalij gredicu.',
    },
    prices: { perOperation: 0.5 },
} satisfies OperationData;

const harvestOperation = {
    ...buildOperation({
        id: 401,
        name: 'harvest',
        label: 'Berba plodova',
        stageName: 'harvest',
        stageLabel: 'Berba',
    }),
    information: {
        description: 'Berba zrelih plodova.',
        shortDescription: 'Beremo zrele plodove i spremamo ih za dostavu.',
        name: 'harvest',
        label: 'Berba plodova',
        instructions: 'Uberi plodove.',
    },
    prices: { perOperation: 2 },
} satisfies OperationData;

const storyOperations = {
    bare: harvestOperation,
    plain: hoeingOperation,
    watering: wateringOperation,
} satisfies Record<OperationScheduleModalStoryVariant, OperationData>;

function buildHistoryItem({
    day,
    id,
    month = '06',
    operation,
    status,
}: {
    day: string;
    id: number;
    month?: string;
    operation: OperationData;
    status: 'completed' | 'confirmed';
}): GardenOperationItem {
    const date = `2026-${month}-${day}`;
    const completed = status === 'completed';
    return {
        id,
        entityId: operation.id,
        taskVersionEventId: id,
        entityTypeName: 'operation',
        raisedBedId: TEST_RAISED_BED_ID,
        raisedBedFieldId: 1,
        status,
        createdAt: `${date}T00:00:00.000Z`,
        scheduledDate: `${date}T00:00:00.000Z`,
        scheduledAt: `${date}T00:00:00.000Z`,
        completedAt: completed ? `${date}T08:00:00.000Z` : null,
        verifiedAt: completed ? `${date}T09:00:00.000Z` : null,
        canceledAt: null,
        cancellationReason: null,
        blockedAt: null,
        blockReasonLabel: null,
        blockNote: null,
        blockImageUrls: [],
        imageUrls: [],
        completionNotes: null,
        targetLabel: 'Gredica 1 › Polje 1',
        statusHistory: [{ status, changedAt: `${date}T08:00:00.000Z` }],
    };
}

function buildCartItem(operation: OperationData): ShoppingCartItemData {
    return {
        id: 91,
        cartId: 1,
        entityId: operation.id.toString(),
        entityTypeName: 'operation',
        gardenId: TEST_GARDEN_ID,
        raisedBedId: TEST_RAISED_BED_ID,
        positionIndex: storyPositionIndex,
        additionalData: JSON.stringify({
            scheduledDate: '2026-06-27T00:00:00.000Z',
        }),
        amount: 1,
        currency: 'eur',
        status: 'new',
        isDeleted: false,
        createdAt: storyNow,
        updatedAt: storyNow,
        usesInventory: false,
        inventoryAvailable: 0,
        outlet: undefined,
        shopData: {
            name: operation.information.label,
            description: operation.information.shortDescription,
            image: '',
            price: operation.prices.perOperation,
            discountPrice: undefined,
            discountDescription: undefined,
        },
        entityData: operation,
    };
}

function createQueryClient(operation: OperationData) {
    const queryClient = new ReactQuery.QueryClient({
        defaultOptions: {
            queries: { retry: false, staleTime: Infinity },
        },
    });
    const operations = Object.values(storyOperations);
    const historyItems = [
        buildHistoryItem({
            day: '28',
            id: 900,
            month: '05',
            operation,
            status: 'completed',
        }),
        buildHistoryItem({
            day: '10',
            id: 901,
            operation,
            status: 'completed',
        }),
        buildHistoryItem({
            day: '14',
            id: 902,
            operation,
            status: 'completed',
        }),
        buildHistoryItem({
            day: '18',
            id: 903,
            operation,
            status: 'completed',
        }),
        buildHistoryItem({
            day: '24',
            id: 904,
            operation,
            status: 'confirmed',
        }),
    ];
    const historyPage = {
        pages: [
            {
                items: historyItems,
                nextCursor: null,
                total: historyItems.length,
            },
        ],
        pageParams: [undefined],
    };

    queryClient.setQueryData(['currentUser'], { id: 'test-user' });
    queryClient.setQueryData(['gardens'], [{ id: TEST_GARDEN_ID }]);
    queryClient.setQueryData(['gardens', 'current', 'summer', TEST_GARDEN_ID], {
        id: TEST_GARDEN_ID,
        name: 'Test garden',
        stacks: [],
        location: { lat: 45.739, lon: 16.572 },
        raisedBeds: [
            {
                id: TEST_RAISED_BED_ID,
                name: 'Gredica 1',
                blockId: 'raised-bed-1',
                physicalId: '1',
                fields: [
                    buildField(
                        {
                            positionIndex: storyPositionIndex,
                            plantSortId: testSorts.tomato.id,
                            plantStatus: 'sprouted',
                            plantScheduledDate: '2026-05-10T00:00:00.000Z',
                            plantSowDate: '2026-05-11T00:00:00.000Z',
                            plantGrowthDate: '2026-05-20T00:00:00.000Z',
                        },
                        1,
                    ),
                ],
                appliedOperations: [],
                status: 'new',
                isValid: true,
                orientation: 'horizontal',
                createdAt: storyNow,
                updatedAt: storyNow,
            },
        ],
    });
    queryClient.setQueryData(['shopping-cart'], {
        id: 1,
        items: [buildCartItem(operation)],
    });
    queryClient.setQueryData(['operations'], operations);
    queryClient.setQueryData(operationDefinitionsQueryKey.all, operations);
    // The field calendar and the watering calendar read different pages.
    queryClient.setQueryData(
        gardenOperationsQueryKey({
            gardenId: TEST_GARDEN_ID,
            includeCompleted: true,
            pageSize: 20,
            raisedBedId: TEST_RAISED_BED_ID,
            positionIndex: storyPositionIndex,
        }),
        historyPage,
    );
    queryClient.setQueryData(
        gardenOperationsQueryKey({
            gardenId: TEST_GARDEN_ID,
            includeCompleted: true,
            pageSize: 50,
            raisedBedId: TEST_RAISED_BED_ID,
        }),
        historyPage,
    );

    return queryClient;
}

/**
 * The scheduling modal with its calendar filled in: `plain` shows the
 * history of one operation on a field, `watering` the watering calendar of
 * the raised bed, and `bare` the calendar with no history (a harvest, so
 * the removal note shows too).
 */
export function OperationScheduleModalStory({
    coverUrl,
    fail = false,
    localPreview = false,
    targetLabel = 'Gredica 1 · Polje 1',
    variant = 'plain',
}: {
    /** The operation's own artwork; without it the stage icon shows. */
    coverUrl?: string;
    fail?: boolean;
    localPreview?: boolean;
    targetLabel?: string;
    variant?: OperationScheduleModalStoryVariant;
}) {
    const operation = useMemo(
        () =>
            coverUrl
                ? {
                      ...storyOperations[variant],
                      image: { cover: { url: coverUrl } },
                  }
                : storyOperations[variant],
        [coverUrl, variant],
    );
    const queryClient = useMemo(
        () => createQueryClient(operation),
        [operation],
    );
    const [store] = useState(() =>
        createGameState({
            appBaseUrl: 'http://localhost',
            freezeTime: new Date(storyNow),
            isMock: localPreview,
            localSandboxStorageKey: localPreview
                ? 'test.operation-preview'
                : undefined,
            winterMode: 'summer',
        }),
    );
    const [submitted, setSubmitted] = useState('');
    const [closeCount, setCloseCount] = useState(0);

    return (
        <NuqsTestingAdapter>
            <ReactQuery.QueryClientProvider client={queryClient}>
                <GameStateContext.Provider value={store}>
                    <LocalHudPreviewContext.Provider value={localPreview}>
                        <OperationScheduleModal
                            defaultOpen
                            gardenId={TEST_GARDEN_ID}
                            onClose={() => setCloseCount((count) => count + 1)}
                            onConfirm={async (date, note) => {
                                if (fail) throw new Error('Request failed');
                                setSubmitted(
                                    [
                                        date.toISOString().slice(0, 10),
                                        note ?? '(bez napomene)',
                                    ].join(' | '),
                                );
                            }}
                            operation={operation}
                            positionIndex={
                                variant === 'plain'
                                    ? storyPositionIndex
                                    : undefined
                            }
                            raisedBedId={
                                variant === 'bare'
                                    ? undefined
                                    : TEST_RAISED_BED_ID
                            }
                            showHistory={variant !== 'bare'}
                            targetLabel={targetLabel}
                        />
                        <output>{submitted}</output>
                        <span data-testid="close-count">{closeCount}</span>
                    </LocalHudPreviewContext.Provider>
                </GameStateContext.Provider>
            </ReactQuery.QueryClientProvider>
        </NuqsTestingAdapter>
    );
}
