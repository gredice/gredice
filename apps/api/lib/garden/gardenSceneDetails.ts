import { isRaisedBedAbandoned } from '@gredice/js/raisedBeds';
import {
    getAllEvents,
    getAppliedRaisedBedOperationSummariesForGarden,
    getGarden,
    getGardenBlocks,
    knownEventTypes,
    type PublicGardenRaisedBed,
    type SelectGarden,
} from '@gredice/storage';
import {
    isAppliedOperationCurrentForRaisedBedFields,
    serializeAppliedRaisedBedOperation,
} from './appliedRaisedBedOperations';
import {
    createGardenBlockPaidSunflowersById,
    withGardenBlockPaidSunflowers,
} from './gardenBlockPaidSunflowersView';
import {
    canAccessGardenPreviewSource,
    createGardenPreviewSourceRevision,
} from './gardenPreview';
import { serializeRaisedBedPlantingsForGardenView } from './publicGardenSerialization';
import { calculateRaisedBedsValidity } from './raisedBedsService';

export function serializeGardenListItem(garden: SelectGarden) {
    return {
        id: garden.id,
        name: garden.name,
        isSandbox: garden.isSandbox,
        isPublic: garden.isPublic,
        backgroundPalette: garden.backgroundPalette,
        homeCamera: garden.homeCamera ?? null,
        createdAt: garden.createdAt,
    };
}

function isAppliedRaisedBedOperationStatus(status: string) {
    return status === 'completed' || status === 'pendingVerification';
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function getAbandonReason(data: unknown) {
    if (!isRecord(data) || typeof data.reason !== 'string') {
        return null;
    }

    return data.reason;
}

type GardenDetail = NonNullable<Awaited<ReturnType<typeof getGarden>>>;
type PrivateGardenSceneFields = {
    fields:
        | GardenDetail['raisedBeds'][number]['fields']
        | PublicGardenRaisedBed['fields'];
} & ReturnType<typeof serializeRaisedBedPlantingsForGardenView>;
export type GardenSceneDetail<TRaisedBed extends PublicGardenRaisedBed> = Omit<
    GardenDetail,
    'raisedBeds'
> & {
    raisedBeds: TRaisedBed[];
};
type GardenBlocks = Awaited<ReturnType<typeof getGardenBlocks>>;
type AppliedGardenOperations = Awaited<
    ReturnType<typeof getAppliedRaisedBedOperationSummariesForGarden>
>;

function serializeGardenStacks(
    garden: Pick<GardenDetail, 'stacks'>,
    blocks: GardenBlocks,
) {
    const blocksById = new Map(blocks.map((block) => [block.id, block]));

    return garden.stacks.reduce(
        (acc, stack) => {
            if (!acc[stack.positionX]) {
                acc[stack.positionX] = {};
            }
            acc[stack.positionX][stack.positionY] = stack.blocks
                .map((blockId) => {
                    const block = blocksById.get(blockId);
                    if (!block) return null;

                    return {
                        id: blockId,
                        message: block.message,
                        name: block.name,
                        rotation: block.rotation ?? 0,
                        variant: block.variant,
                    };
                })
                .filter(Boolean) as {
                id: string;
                message?: string | null;
                name: string;
                rotation?: number | null;
                variant?: number | null;
            }[];
            return acc;
        },
        {} as Record<
            string,
            Record<
                string,
                {
                    id: string;
                    message?: string | null;
                    name: string;
                    rotation?: number | null;
                    variant?: number | null;
                }[]
            >
        >,
    );
}

export async function serializeGardenDetails<
    TRaisedBed extends PublicGardenRaisedBed,
    TFields extends { fields: unknown },
>(
    garden: GardenSceneDetail<TRaisedBed>,
    blocks: GardenBlocks,
    operations: AppliedGardenOperations,
    serializeFields: (raisedBed: TRaisedBed) => TFields,
) {
    const blockNameById = new Map(
        blocks.map((block) => [block.id, block.name] as const),
    );
    const raisedBedsById = new Map(
        garden.raisedBeds.map((raisedBed) => [raisedBed.id, raisedBed]),
    );
    const abandonedRaisedBedAggregateIds = garden.raisedBeds
        .filter((raisedBed) => isRaisedBedAbandoned(raisedBed.status))
        .map((raisedBed) => raisedBed.id.toString());
    const raisedBedAbandonEvents =
        abandonedRaisedBedAggregateIds.length > 0
            ? await getAllEvents(
                  knownEventTypes.raisedBeds.abandon,
                  abandonedRaisedBedAggregateIds,
              )
            : [];
    const abandonReasonByRaisedBedId = raisedBedAbandonEvents.reduce(
        (acc, event) => {
            const raisedBedId = Number(event.aggregateId);
            if (!Number.isInteger(raisedBedId)) {
                return acc;
            }

            acc.set(raisedBedId, getAbandonReason(event.data));
            return acc;
        },
        new Map<number, string | null>(),
    );
    const appliedOperationsByRaisedBedId = operations.reduce(
        (acc, operation) => {
            if (
                !operation.raisedBedId ||
                !isAppliedRaisedBedOperationStatus(operation.status)
            ) {
                return acc;
            }

            const raisedBed = raisedBedsById.get(operation.raisedBedId);
            if (
                !raisedBed ||
                !isAppliedOperationCurrentForRaisedBedFields(
                    operation,
                    raisedBed.fields,
                )
            ) {
                return acc;
            }

            const existing = acc.get(operation.raisedBedId) ?? [];
            existing.push(serializeAppliedRaisedBedOperation(operation));
            acc.set(operation.raisedBedId, existing);
            return acc;
        },
        new Map<
            number,
            ReturnType<typeof serializeAppliedRaisedBedOperation>[]
        >(),
    );
    const validityMap = calculateRaisedBedsValidity(
        garden.raisedBeds,
        garden.stacks,
        blockNameById,
    );
    return {
        id: garden.id,
        name: garden.name,
        isSandbox: garden.isSandbox,
        isPublic: garden.isPublic,
        backgroundPalette: garden.backgroundPalette,
        homeCamera: garden.homeCamera ?? null,
        previewImage: garden.previewImage,
        previewImages: garden.previewImages,
        farmId: garden.farmId,
        latitude: garden.farm.latitude,
        longitude: garden.farm.longitude,
        stacks: serializeGardenStacks(garden, blocks),
        raisedBeds: garden.raisedBeds.map((raisedBed) => ({
            id: raisedBed.id,
            name: raisedBed.name,
            physicalId: raisedBed.physicalId,
            blockId: raisedBed.blockId,
            status: raisedBed.status,
            weedState: raisedBed.weedState,
            abandonReason: abandonReasonByRaisedBedId.get(raisedBed.id) ?? null,
            orientation: raisedBed.orientation,
            ...serializeFields(raisedBed),
            appliedOperations:
                appliedOperationsByRaisedBedId.get(raisedBed.id) ?? [],
            createdAt: raisedBed.createdAt,
            updatedAt: raisedBed.updatedAt,
            isValid: validityMap.get(raisedBed.id) ?? false,
        })),
        createdAt: garden.createdAt,
        updatedAt: garden.updatedAt,
    };
}

export async function getAuthorizedGardenPreviewSource(
    gardenId: number,
    {
        accountId,
        role,
    }: {
        accountId: string;
        role: string;
    },
) {
    const garden = await getGarden(gardenId);
    if (
        !garden ||
        !canAccessGardenPreviewSource({
            gardenAccountId: garden.accountId,
            gardenIsPublic: garden.isPublic,
            requestAccountId: accountId,
            requestRole: role,
        })
    ) {
        return null;
    }

    const [blocks, operations] = await Promise.all([
        getGardenBlocks(gardenId),
        getAppliedRaisedBedOperationSummariesForGarden(
            garden.accountId,
            gardenId,
        ),
    ]);

    const details = await serializeGardenDetails(
        garden,
        blocks,
        operations,
        (raisedBed): PrivateGardenSceneFields => ({
            fields: raisedBed.fields,
            ...serializeRaisedBedPlantingsForGardenView(raisedBed.plantings),
        }),
    );
    return {
        blocks,
        details,
        garden,
        sourceRevision: createGardenPreviewSourceRevision(details),
    };
}

export async function getAuthorizedGardenScene(
    gardenId: number,
    {
        accountId,
        publicPreviewRole,
    }: { accountId: string; publicPreviewRole?: string },
) {
    const source = await getAuthorizedGardenPreviewSource(gardenId, {
        accountId,
        role: publicPreviewRole ?? 'user',
    });
    if (!source) return null;

    // Only the owning account can see recycle refunds. Prices stay out of the
    // visual revision used by preview captures.
    return {
        ...source.details,
        stacks: withGardenBlockPaidSunflowers(
            source.details.stacks,
            source.garden.accountId === accountId
                ? createGardenBlockPaidSunflowersById(source.blocks)
                : null,
        ),
        previewSourceRevision: source.sourceRevision,
    };
}
