import type { BlockData } from '@gredice/directory-types';
import {
    getAccountGardenRaisedBedPlacement,
    getAccountGardensMetadataPage,
    getEntitiesFormatted,
    getGarden,
    getGardenBlocks,
    getGardenOperationsByTimestampPage,
    getRaisedBedAiHistoryEntriesPage,
    getRaisedBedCountsByGardenIds,
    getRaisedBedsForGardens,
} from '@gredice/storage';
import { normalizeOperationNote } from '../../../../../../lib/ai/operationNotes';
import {
    buildGardenCompositionContext,
    visibleRaisedBedsForGarden,
} from '../../../../../../lib/ai/suncokretGardenContext';
import { cursorCodec, cursorPage } from '../../../../../../lib/http/pagination';
import {
    mcpListId,
    mcpListScope,
    mcpTimePosition,
    paginateMcpList,
} from '../../../../../../lib/mcp/listPagination';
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

async function getOwnedGardenPlacementOrThrow(
    auth: McpAuthContext,
    gardenId: number,
) {
    const garden = await getAccountGardenRaisedBedPlacement(
        auth.accountId,
        gardenId,
    );
    if (!garden) {
        throw new Error('Garden not found for authenticated account');
    }

    return garden;
}

function timePositionFor(row: { sortAt: string; id: number }) {
    return { sortAt: row.sortAt, id: row.id };
}

export async function executeGardenTool(
    name: string,
    args: unknown,
    auth: McpAuthContext,
) {
    switch (name) {
        case 'gardens/list-gardens': {
            const input = mcpToolInputs[name].parse(args ?? {});
            const codec = cursorCodec(
                mcpListScope(name, auth.accountId),
                mcpListId,
            );
            const gardens = await getAccountGardensMetadataPage(
                auth.accountId,
                {
                    limit: input.limit,
                    afterId:
                        input.cursor === undefined
                            ? undefined
                            : codec.decode(input.cursor),
                },
            );
            const page = cursorPage(gardens, input.limit, (garden) =>
                codec.encode(garden.id),
            );
            const raisedBedCounts = await getRaisedBedCountsByGardenIds(
                page.items.map((garden) => garden.id),
            );

            return {
                ...page,
                items: page.items.map((garden) => ({
                    id: garden.id,
                    name: garden.name,
                    isSandbox: garden.isSandbox,
                    createdAt: garden.createdAt,
                    raisedBedsCount: raisedBedCounts.get(garden.id) ?? 0,
                })),
            };
        }
        case 'gardens/list-raised-beds': {
            const input = mcpToolInputs[name].parse(args);
            const garden = await getOwnedGardenPlacementOrThrow(
                auth,
                input.gardenId,
            );
            const visibleRaisedBeds = visibleRaisedBedsForGarden(garden);
            const page = paginateMcpList(
                visibleRaisedBeds,
                input,
                mcpListScope(name, auth.accountId, garden.id),
                mcpListId,
                (bed) => bed.id,
                (a, b) => a - b,
            );
            const raisedBedIds = page.items.map((bed) => bed.id);
            const hydratedBeds =
                (
                    await getRaisedBedsForGardens([garden.id], { raisedBedIds })
                ).get(garden.id) ?? [];
            const hydratedBedsById = new Map(
                hydratedBeds.map((bed) => [bed.id, bed]),
            );
            return {
                ...page,
                gardenId: garden.id,
                gardenName: garden.name,
                items: raisedBedIds.flatMap((id) => {
                    const bed = hydratedBedsById.get(id);
                    return bed
                        ? [
                              {
                                  id: bed.id,
                                  name: bed.name,
                                  physicalId: bed.physicalId,
                                  status: bed.status,
                                  weedState: bed.weedState,
                                  fieldsCount: bed.fields.length,
                                  activeFieldsCount: bed.fields.filter(
                                      (field) => field.active,
                                  ).length,
                              },
                          ]
                        : [];
                }),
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
            const codec = cursorCodec(
                mcpListScope(
                    name,
                    auth.accountId,
                    input.gardenId,
                    input.raisedBedId ?? null,
                ),
                mcpTimePosition,
            );
            const cursor =
                input.cursor === undefined
                    ? undefined
                    : codec.decode(input.cursor);
            const garden = await getOwnedGardenPlacementOrThrow(
                auth,
                input.gardenId,
            );
            const visibleRaisedBedIds = visibleRaisedBedsForGarden(garden).map(
                (bed) => bed.id,
            );
            if (
                input.raisedBedId &&
                !visibleRaisedBedIds.includes(input.raisedBedId)
            ) {
                throw new Error('Raised bed not found in garden');
            }
            const operations = await getGardenOperationsByTimestampPage({
                accountId: auth.accountId,
                gardenId: garden.id,
                raisedBedId: input.raisedBedId,
                visibleRaisedBedIds,
                limit: input.limit,
                cursor,
            });
            const page = cursorPage(operations, input.limit, (operation) =>
                codec.encode(timePositionFor(operation)),
            );
            return {
                ...page,
                gardenId: garden.id,
                items: page.items.map((operation) => ({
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
            const codec = cursorCodec(
                mcpListScope(
                    name,
                    auth.accountId,
                    input.gardenId,
                    input.raisedBedId,
                ),
                mcpTimePosition,
            );
            const cursor =
                input.cursor === undefined
                    ? undefined
                    : codec.decode(input.cursor);
            const garden = await getOwnedGardenPlacementOrThrow(
                auth,
                input.gardenId,
            );
            const raisedBed = visibleRaisedBedsForGarden(garden).find(
                (bed) => bed.id === input.raisedBedId,
            );
            if (!raisedBed) {
                throw new Error('Raised bed not found in garden');
            }

            const entries = await getRaisedBedAiHistoryEntriesPage(
                raisedBed.id,
                {
                    limit: input.limit,
                    cursor,
                },
            );
            const page = cursorPage(entries, input.limit, (entry) =>
                codec.encode(timePositionFor(entry)),
            );
            return {
                ...page,
                gardenId: garden.id,
                raisedBedId: raisedBed.id,
                items: page.items.map(({ sortAt: _sortAt, ...entry }) => entry),
            };
        }
        default:
            throw new Error(`Method not found: ${name}`);
    }
}
