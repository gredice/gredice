import { useQueryClient } from '@tanstack/react-query';
import { type PropsWithChildren, useState } from 'react';
import {
    type GardenOperationItem,
    gardenOperationsQueryKey,
} from '../../../packages/game/src/hooks/useGardenOperations';
import { RaisedBedPhotosModal } from '../../../packages/game/src/hud/raisedBed/RaisedBedPhotosModal';
import { RaisedBedHudTestProviders } from './RaisedBedFieldHudStory';
import {
    buildCartItem,
    buildOperation,
    type RaisedBedScenario,
    TEST_GARDEN_ID,
    TEST_RAISED_BED_ID,
    testSorts,
} from './raisedBedFieldHudScenarios';

/** What the story's photos modal has to show. */
export type RaisedBedPhotosModalStoryState =
    | 'empty'
    | 'emptyRequested'
    | 'photos'
    | 'requested'
    | 'manyPhotos';

const photoBaseUrl = 'https://example.com/photos';

const plantPhotoOperation = {
    ...buildOperation({
        appliesToAllTargets: true,
        id: 550,
        name: 'plantPhoto',
        label: 'Fotografija biljke',
        stageName: 'maintenance',
        stageLabel: 'Održavanje',
    }),
    prices: { perOperation: 0.25 },
};

const wateringOperation = buildOperation({
    id: 301,
    name: 'mock-history-watering',
    label: 'Površinsko zalijevanje gredice (20L)',
    stageName: 'maintenance',
    stageLabel: 'Održavanje',
});

function buildHistoryItem({
    completedAt,
    completionNotes = null,
    entityId,
    id,
    imageNames,
    scheduledDate = null,
    status = 'completed',
}: {
    completedAt: string | null;
    completionNotes?: string | null;
    entityId: number;
    id: number;
    imageNames: string[];
    scheduledDate?: string | null;
    status?: GardenOperationItem['status'];
}): GardenOperationItem {
    const createdAt = completedAt ?? '2026-05-12T08:00:00.000Z';
    return {
        id,
        entityId,
        taskVersionEventId: id,
        entityTypeName: 'operation',
        raisedBedId: TEST_RAISED_BED_ID,
        raisedBedFieldId: 1,
        status,
        createdAt,
        scheduledDate,
        scheduledAt: null,
        completedAt,
        verifiedAt: null,
        canceledAt: null,
        cancellationReason: null,
        blockedAt: null,
        blockReasonLabel: null,
        blockNote: null,
        blockImageUrls: [],
        imageUrls: imageNames.map((name) => `${photoBaseUrl}/${name}.jpg`),
        completionNotes,
        targetLabel: 'Raised Bed 1 › Polje 1',
        statusHistory: [{ status, changedAt: createdAt }],
    };
}

const photoHistoryItems = [
    buildHistoryItem({
        id: 903,
        entityId: plantPhotoOperation.id,
        completedAt: '2026-05-11T09:30:00.000Z',
        imageNames: ['leaves'],
        completionNotes: 'Listovi su zdravi, bez tragova štetnika.',
    }),
    buildHistoryItem({
        id: 902,
        entityId: wateringOperation.id,
        completedAt: '2026-05-06T07:15:00.000Z',
        imageNames: ['watering-before', 'watering-after', 'soil'],
        completionNotes: 'Biljka je zalivena nakon pregleda tla.',
    }),
    buildHistoryItem({
        id: 901,
        entityId: plantPhotoOperation.id,
        completedAt: '2026-04-24T10:00:00.000Z',
        imageNames: ['sprout'],
    }),
];

const manyPhotoHistoryItems = Array.from({ length: 9 }, (_, index) =>
    buildHistoryItem({
        id: 920 - index,
        entityId: plantPhotoOperation.id,
        completedAt: new Date(
            Date.UTC(2026, 4, 11 - index * 4, 9, 0, 0),
        ).toISOString(),
        imageNames:
            index % 3 === 1
                ? [`many-${index}-a`, `many-${index}-b`]
                : [`many-${index}`],
        completionNotes:
            index === 0 ? 'Listovi su zdravi, bez tragova štetnika.' : null,
    }),
);

const scheduledPhotoRequest = buildHistoryItem({
    id: 940,
    entityId: plantPhotoOperation.id,
    completedAt: null,
    imageNames: [],
    scheduledDate: '2026-05-16T00:00:00.000Z',
    status: 'planned',
});

/** A photo request for the story's field, still waiting in the cart. */
const photoRequestCartItem = {
    ...buildCartItem({ id: 77, sort: testSorts.tomato, positionIndex: 0 }),
    entityId: plantPhotoOperation.id.toString(),
    entityTypeName: plantPhotoOperation.entityType.name,
};

const historyItemsByState = {
    empty: [],
    emptyRequested: [scheduledPhotoRequest],
    photos: photoHistoryItems,
    requested: [scheduledPhotoRequest, ...photoHistoryItems],
    manyPhotos: manyPhotoHistoryItems,
} satisfies Record<RaisedBedPhotosModalStoryState, GardenOperationItem[]>;

function buildScenario(
    state: RaisedBedPhotosModalStoryState,
): RaisedBedScenario {
    const operationHistoryItems = historyItemsByState[state];

    return {
        cartItems: state === 'requested' ? [photoRequestCartItem] : [],
        fields: [
            {
                positionIndex: 0,
                plantSortId: testSorts.tomato.id,
                plantStatus: 'sprouted',
                plantSowDate: '2026-04-03T00:00:00.000Z',
                plantGrowthDate: '2026-04-13T00:00:00.000Z',
            },
        ],
        operations: [wateringOperation, plantPhotoOperation],
        operationHistoryItems,
        operationDiaryEntries: [
            {
                id: 991,
                name: 'Savjeti suncokreta',
                description:
                    '## Sažetak stanja\n\nBiljka izgleda dobro nakon zalijevanja.',
                status: null,
                timestamp: new Date('2026-05-06T10:00:00.000Z'),
                imageUrls: operationHistoryItems.find(
                    (operation) => operation.id === 902,
                )?.imageUrls,
                isMarkdown: true,
            },
        ],
    };
}

/**
 * Drops the seeded photo history before the modal first renders, so the
 * modal has to load it. The spec decides how that request ends.
 */
function UnloadedPhotoHistory({ children }: PropsWithChildren) {
    const queryClient = useQueryClient();
    useState(() =>
        queryClient.removeQueries({
            queryKey: gardenOperationsQueryKey({
                gardenId: TEST_GARDEN_ID,
                includeCompleted: true,
                pageSize: 20,
                raisedBedId: TEST_RAISED_BED_ID,
                positionIndex: 0,
            }),
        }),
    );
    return children;
}

/**
 * The photos modal behind its plant-header trigger, or the raised bed one
 * when `scope` is `raisedBed`. Click the trigger to open the modal.
 */
export function RaisedBedPhotosModalStory({
    historyLoaded = true,
    scope = 'plant',
    state = 'photos',
}: {
    /** `false` leaves the plant's photo history to the modal to load. */
    historyLoaded?: boolean;
    scope?: 'plant' | 'raisedBed';
    state?: RaisedBedPhotosModalStoryState;
}) {
    const plantPhotos = (
        <RaisedBedPhotosModal
            gardenId={TEST_GARDEN_ID}
            raisedBedId={TEST_RAISED_BED_ID}
            subjectName={testSorts.tomato.information.name}
            positionIndex={0}
        />
    );
    return (
        <RaisedBedHudTestProviders scenario={buildScenario(state)}>
            <div className="p-10">
                {scope === 'plant' ? (
                    historyLoaded ? (
                        plantPhotos
                    ) : (
                        <UnloadedPhotoHistory>
                            {plantPhotos}
                        </UnloadedPhotoHistory>
                    )
                ) : (
                    <RaisedBedPhotosModal
                        gardenId={TEST_GARDEN_ID}
                        raisedBedId={TEST_RAISED_BED_ID}
                        subjectName="Raised Bed 1"
                        triggerPlacement="cover"
                    />
                )}
            </div>
        </RaisedBedHudTestProviders>
    );
}
