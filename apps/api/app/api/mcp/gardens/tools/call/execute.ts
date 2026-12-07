import type { BlockData } from '@gredice/directory-types';
import {
    getAccountGardens,
    getEntitiesFormatted,
    getGarden,
    getGardenBlocks,
    getOperations,
    getRaisedBedAiHistoryEntries,
} from '@gredice/storage';
import { normalizeOperationNote } from '../../../../../../lib/ai/operationNotes';
import {
    buildGardenCompositionContext,
    visibleOperationsForGarden,
    visibleRaisedBedsForGarden,
} from '../../../../../../lib/ai/suncokretGardenContext';
import { mcpToolInputs } from '../../../toolInputs';

type McpAuthContext = {
    accountId: string;
    userId: string;
    role: string;
};

type PlantSortSummary = {
    id: number;
    information?: { name?: string };
};

async function plantSortNamesById() {
    try {
        const plantSorts =
            await getEntitiesFormatted<PlantSortSummary>('plantSort');
        return new Map(
            plantSorts.map((plantSort) => [
                plantSort.id,
                plantSort.information?.name ?? `Biljka #${plantSort.id}`,
            ]),
        );
    } catch {
        return new Map<number, string>();
    }
}

async function getOwnedGardenOrThrow(auth: McpAuthContext, gardenId: number) {
    const garden = await getGarden(gardenId);
    if (!garden || garden.accountId !== auth.accountId) {
        throw new Error('Garden not found for authenticated account');
    }

    return garden;
}

export async function executeGardenTool(
    name: string,
    args: unknown,
    auth: McpAuthContext,
) {
    switch (name) {
        case 'gardens/list-gardens': {
            const input = mcpToolInputs[name].parse(args ?? {});
            const gardens = await getAccountGardens(auth.accountId);
            return {
                items: gardens
                    .slice(input.offset, input.offset + input.limit)
                    .map((garden) => ({
                        id: garden.id,
                        name: garden.name,
                        isSandbox: garden.isSandbox,
                        createdAt: garden.createdAt,
                        raisedBedsCount: garden.raisedBeds.length,
                    })),
                total: gardens.length,
                limit: input.limit,
                offset: input.offset,
            };
        }
        case 'gardens/list-raised-beds': {
            const input = mcpToolInputs[name].parse(args);
            const garden = await getOwnedGardenOrThrow(auth, input.gardenId);
            const visibleRaisedBeds = visibleRaisedBedsForGarden(garden);
            return {
                gardenId: garden.id,
                gardenName: garden.name,
                items: visibleRaisedBeds.map((bed) => ({
                    id: bed.id,
                    name: bed.name,
                    physicalId: bed.physicalId,
                    status: bed.status,
                    weedState: bed.weedState,
                    fieldsCount: bed.fields.length,
                    activeFieldsCount: bed.fields.filter(
                        (field) => field.active,
                    ).length,
                })),
            };
        }
        case 'gardens/get-garden-composition': {
            const input = mcpToolInputs[name].parse(args);
            const garden = await getOwnedGardenOrThrow(auth, input.gardenId);
            const [blocks, blockData] = await Promise.all([
                getGardenBlocks(garden.id),
                getEntitiesFormatted<BlockData>('block')
                    .then((items) => items ?? [])
                    .catch(() => []),
            ]);

            return {
                gardenId: garden.id,
                gardenName: garden.name,
                isSandbox: garden.isSandbox,
                ...buildGardenCompositionContext({
                    blockData,
                    blocks,
                    isSandbox: garden.isSandbox,
                    stacks: garden.stacks,
                }),
            };
        }
        case 'gardens/get-raised-bed-fields': {
            const input = mcpToolInputs[name].parse(args);
            const garden = await getOwnedGardenOrThrow(auth, input.gardenId);
            const raisedBed = visibleRaisedBedsForGarden(garden).find(
                (bed) => bed.id === input.raisedBedId,
            );
            if (!raisedBed) {
                throw new Error('Raised bed not found in garden');
            }
            const plantSortNames = await plantSortNamesById();

            return {
                gardenId: garden.id,
                raisedBedId: raisedBed.id,
                raisedBedName: raisedBed.name,
                status: raisedBed.status,
                weedState: raisedBed.weedState,
                items: raisedBed.fields.map((field) => ({
                    id: field.id,
                    positionIndex: field.positionIndex,
                    active: field.active,
                    plantSortId: field.plantSortId,
                    plantSortName: field.plantSortId
                        ? (plantSortNames.get(field.plantSortId) ??
                          `Biljka #${field.plantSortId}`)
                        : null,
                    plantStatus: field.plantStatus,
                    plantScheduledDate: field.plantScheduledDate,
                    plantSowDate: field.plantSowDate,
                    plantGrowthDate: field.plantGrowthDate,
                    plantReadyDate: field.plantReadyDate,
                    sowingLocation: field.sowingLocation,
                    toBeRemoved: field.toBeRemoved,
                })),
            };
        }
        case 'gardens/list-operations': {
            const input = mcpToolInputs[name].parse(args);
            const garden = await getOwnedGardenOrThrow(auth, input.gardenId);
            if (
                input.raisedBedId &&
                !visibleRaisedBedsForGarden(garden).some(
                    (raisedBed) => raisedBed.id === input.raisedBedId,
                )
            ) {
                throw new Error('Raised bed not found in garden');
            }
            const operations = visibleOperationsForGarden(
                garden,
                await getOperations(
                    auth.accountId,
                    garden.id,
                    input.raisedBedId,
                ),
            );
            const sliced = operations.slice(
                input.offset,
                input.offset + input.limit,
            );
            return {
                gardenId: garden.id,
                items: sliced.map((operation) => ({
                    id: operation.id,
                    status: operation.status,
                    entityId: operation.entityId,
                    entityTypeName: operation.entityTypeName,
                    gardenId: operation.gardenId,
                    raisedBedId: operation.raisedBedId,
                    raisedBedFieldId: operation.raisedBedFieldId,
                    scheduledDate: operation.scheduledDate,
                    completedAt: operation.completedAt,
                    createdAt: operation.createdAt,
                    completionNotes: normalizeOperationNote(
                        operation.completionNotes,
                    ),
                    blockReasonLabel: normalizeOperationNote(
                        operation.blockReasonLabel,
                    ),
                    blockNote: normalizeOperationNote(operation.blockNote),
                })),
                total: operations.length,
                limit: input.limit,
                offset: input.offset,
            };
        }
        case 'gardens/get-lifecycle-context': {
            const input = mcpToolInputs[name].parse(args);
            const garden = await getOwnedGardenOrThrow(auth, input.gardenId);
            const visibleRaisedBeds = visibleRaisedBedsForGarden(garden);
            const activeFields = visibleRaisedBeds
                .flatMap((bed) => bed.fields)
                .filter((field) => field.active && field.plantSortId);
            return {
                gardenId: garden.id,
                gardenName: garden.name,
                raisedBedsCount: visibleRaisedBeds.length,
                activePlantFieldsCount: activeFields.length,
                hasLifecycleActivity: activeFields.length > 0,
            };
        }
        case 'gardens/get-raised-bed-ai-history': {
            const input = mcpToolInputs[name].parse(args);
            const garden = await getOwnedGardenOrThrow(auth, input.gardenId);
            const raisedBed = visibleRaisedBedsForGarden(garden).find(
                (bed) => bed.id === input.raisedBedId,
            );
            if (!raisedBed) {
                throw new Error('Raised bed not found in garden');
            }

            const entries = await getRaisedBedAiHistoryEntries(raisedBed.id);
            return {
                gardenId: garden.id,
                raisedBedId: raisedBed.id,
                items: entries.slice(0, input.limit),
            };
        }
        default:
            throw new Error(`Method not found: ${name}`);
    }
}
