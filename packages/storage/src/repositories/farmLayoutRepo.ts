import 'server-only';

import { getLastLivingPlantStatus } from '@gredice/js/plants';
import { getFieldPhysicalPositionIndex } from '@gredice/js/raisedBeds';
import { and, asc, desc, eq, isNotNull, or, sql } from 'drizzle-orm';
import {
    type FarmLayout,
    farmLayoutSchema,
    isFarmPlacementValid,
    normalizePhysicalId,
    resolveFarmLayout,
} from '../farmLayout';
import {
    farms,
    farmUsers,
    gardens,
    raisedBeds,
    type SelectRaisedBed,
    settings,
    users,
} from '../schema';
import { storage } from '../storage';
import { getPublishedPlantSortVisuals } from './entitiesRepo';
import { getRaisedBedFieldsWithEventsForBeds } from './raisedBedFieldsRepo';
import { getRaisedBedPlantingsForRaisedBeds } from './raisedBedPlantingsRepo';

function layoutKey(farmId: number): `farm.layout.v1.${number}` {
    return `farm.layout.v1.${farmId}`;
}

async function getFarmLayoutFarms(userId: string) {
    return storage()
        .select({
            id: farms.id,
            name: farms.name,
            lat: farms.latitude,
            lon: farms.longitude,
        })
        .from(farms)
        .innerJoin(users, eq(users.id, userId))
        .leftJoin(
            farmUsers,
            and(eq(farmUsers.farmId, farms.id), eq(farmUsers.userId, users.id)),
        )
        .where(
            and(
                eq(farms.isDeleted, false),
                or(
                    eq(users.role, 'admin'),
                    and(eq(users.role, 'farmer'), isNotNull(farmUsers.id)),
                ),
            ),
        )
        .orderBy(asc(farms.name), asc(farms.id));
}

async function readFarmLayout(userId: string, farmId?: number) {
    const available = await getFarmLayoutFarms(userId);
    const farm =
        farmId === undefined
            ? available[0]
            : available.find((item) => item.id === farmId);
    if (!farm) return null;
    const [records, stored] = await Promise.all([
        storage()
            .select({
                id: raisedBeds.id,
                gardenId: gardens.id,
                physicalId: raisedBeds.physicalId,
                status: raisedBeds.status,
            })
            .from(raisedBeds)
            .innerJoin(gardens, eq(raisedBeds.gardenId, gardens.id))
            .where(
                and(
                    eq(gardens.farmId, farm.id),
                    eq(gardens.isDeleted, false),
                    eq(gardens.isSandbox, false),
                    eq(raisedBeds.isDeleted, false),
                    isNotNull(raisedBeds.physicalId),
                ),
            )
            .orderBy(desc(raisedBeds.id)),
        storage().query.settings.findFirst({
            columns: { value: true },
            where: eq(settings.key, layoutKey(farm.id)),
        }),
    ]);
    const saved = stored ? farmLayoutSchema.parse(stored.value) : undefined;
    const scene = resolveFarmLayout(records, saved);
    return { available, farm, scene, records };
}

export async function getFarmLayout(userId: string, farmId?: number) {
    const data = await readFarmLayout(userId, farmId);
    if (!data) return null;
    const { available, farm, scene, records } = data;
    if (!scene) return { available, farm, scene: null };

    const crops = await getFarmCrops(records);
    return { available, farm, scene: { ...scene, crops } };
}

export type FarmCrops = Awaited<ReturnType<typeof getFarmCrops>>;

/** Project only live crop visuals. No garden identity, photos, assignments
 * or event history belong in the editable layout or browser payload. */
async function getFarmCrops(
    records: Pick<
        SelectRaisedBed,
        'id' | 'gardenId' | 'physicalId' | 'status'
    >[],
) {
    const active = records.filter(
        (row) => row.status === 'active' && row.physicalId?.trim(),
    );
    const groups = Map.groupBy(active, (row) =>
        normalizePhysicalId(row.physicalId ?? ''),
    );
    // Older gardens can have two nine-field blocks per label. If the label
    // has been reassigned, never combine crops from different gardens.
    const sources = [...groups].map(([physicalId, rows]) => ({
        physicalId,
        blocks: rows.filter((row) => row.gardenId === rows[0].gardenId),
    }));
    const ids = sources.flatMap(({ blocks }) =>
        blocks.map((block) => block.id),
    );
    const [fields, plantings] = await Promise.all([
        getRaisedBedFieldsWithEventsForBeds(ids),
        getRaisedBedPlantingsForRaisedBeds(ids),
    ]);
    const sortIds = new Set<number>();
    const beds = sources.map(({ physicalId, blocks }) => {
        const crops = [];
        const selected = [];
        for (const block of blocks) {
            const offset =
                getFieldPhysicalPositionIndex(
                    { raisedBedId: block.id, positionIndex: 0 },
                    blocks,
                ) - 1;
            for (const field of fields.get(block.id) ?? []) {
                if (!field.active || field.plantSortId === undefined) continue;
                sortIds.add(field.plantSortId);
                crops.push({
                    id: field.id,
                    positionIndex: offset + field.positionIndex,
                    active: field.active,
                    plantSortId: field.plantSortId,
                    plantSowDate: field.plantSowDate?.toISOString(),
                    // A crop that failed is drawn as it was the day it died,
                    // at the last stage it had alive. Only that one status
                    // leaves the server, not the history it comes from.
                    plantReadyDate: field.plantReadyDate?.toISOString(),
                    plantDeadDate: field.plantDeadDate?.toISOString(),
                    plantLastLivingStatus:
                        field.plantStatus === 'died'
                            ? getLastLivingPlantStatus(field.plantCycles)
                            : undefined,
                    plantStatus: field.plantStatus,
                });
            }
            for (const planting of plantings.get(block.id) ?? []) {
                if (
                    !planting.isActive ||
                    planting.configurationSource !== 'selected'
                )
                    continue;
                sortIds.add(planting.plantSortId);
                selected.push({
                    id: planting.id,
                    plantSortId: planting.plantSortId,
                    isActive: planting.isActive,
                    configurationSource: planting.configurationSource,
                    anchorPositionIndex: offset + planting.anchorPositionIndex,
                    layoutKey: planting.layoutKey,
                    layoutVersion: planting.layoutVersion,
                    lifecycleStartedAt:
                        planting.lifecycleStartedAt.toISOString(),
                    lifecycleStatus: planting.lifecycleStatus,
                    spanColumns: planting.spanColumns,
                    spanRows: planting.spanRows,
                    selectedSeedingDistanceCm:
                        planting.selectedSeedingDistanceCm,
                    plantCount: planting.plantCount,
                    plantsPerAxis: planting.plantsPerAxis,
                    memberships: planting.memberships.map(
                        ({
                            isAnchor,
                            raisedBedField,
                            relativeColumn,
                            relativeRow,
                        }) => ({
                            isAnchor,
                            positionIndex:
                                offset + raisedBedField.positionIndex,
                            relativeColumn,
                            relativeRow,
                        }),
                    ),
                });
            }
        }
        return {
            id: blocks[0].id,
            physicalId,
            fields: crops,
            plantings: selected,
        };
    });
    const batches = [];
    const sorted = [...sortIds].sort((a, b) => a - b);
    for (let i = 0; i < sorted.length; i += 100) {
        batches.push(getPublishedPlantSortVisuals(sorted.slice(i, i + 100)));
    }
    const visuals = (await Promise.all(batches)).flat();
    return { beds, visuals };
}

export async function saveFarmLayout(
    userId: string,
    farmId: number,
    input: unknown,
) {
    if (!Number.isSafeInteger(farmId) || farmId <= 0) return 'invalid';
    const parsed = farmLayoutSchema.safeParse(input);
    if (!parsed.success) return 'invalid';

    const current = await readFarmLayout(userId, farmId);
    if (!current) return 'forbidden';
    const layout = parsed.data;
    const previous = current.scene?.layout;
    if (!previous || previous.revision !== layout.revision) return 'conflict';
    const ids = new Set(layout.beds.map((bed) => bed.physicalId));
    if (
        ids.size !== layout.beds.length ||
        ids.size !== previous.beds.length ||
        previous.beds.some((bed) => !ids.has(bed.physicalId))
    )
        return 'conflict';

    if (!isFarmPlacementValid(layout, previous)) return 'invalid';

    // Compare and write in one statement, including simultaneous first saves.
    const key = layoutKey(farmId);
    const value: FarmLayout = { ...layout, revision: layout.revision + 1 };
    const rows =
        layout.revision === 0
            ? await storage()
                  .insert(settings)
                  .values({ key, value })
                  .onConflictDoNothing()
                  .returning({ key: settings.key })
            : await storage()
                  .update(settings)
                  .set({ value })
                  .where(
                      and(
                          eq(settings.key, key),
                          sql`${settings.value}->>'revision' = ${String(layout.revision)}`,
                      ),
                  )
                  .returning({ key: settings.key });
    return rows.length ? 'saved' : 'conflict';
}
