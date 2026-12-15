import { publicReadCached } from '../cache/publicReadCache';
import { recordWeatherAccess } from '../weather/attribution';
import {
    userAchievementCount,
    userAchievementExtras,
} from './userAchievementProgress';
import 'server-only';

import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import {
    farms,
    farmUsers,
    type InsertFarm,
    SettingsKeys,
    settings,
    storage,
    type UpdateFarm,
    users,
} from '..';

export type FarmAssignableFarmUser = {
    id: string;
    userName: string;
    displayName: string | null;
    avatarUrl: string | null;
    achievementCount?: number;
    farmId: number;
};

export type UniqueFarmAssignableFarmUser = Omit<
    FarmAssignableFarmUser,
    'farmId'
>;

type StorageClient = ReturnType<typeof storage>;
type TransactionClient = Parameters<
    Parameters<StorageClient['transaction']>[0]
>[0];
type DatabaseClient = StorageClient | TransactionClient;

export async function getFarms(db: DatabaseClient = storage()) {
    return db.query.farms.findMany({
        orderBy: desc(farms.createdAt),
    });
}

// The hourly cron and both public endpoints use the same fenced projection.
export function getWeatherForecastFarms({ warmOnly = false } = {}) {
    return publicReadCached(
        'weather:farms:v1',
        () => {
            recordWeatherAccess(warmOnly ? 'refill' : 'farms');
            return storage()
                .select({
                    id: farms.id,
                    latitude: farms.latitude,
                    longitude: farms.longitude,
                    snowAccumulation: farms.snowAccumulation,
                })
                .from(farms)
                .orderBy(desc(farms.createdAt), desc(farms.id));
        },
        ['farms'],
        undefined,
        warmOnly ? async () => [] : undefined,
    );
}

export async function getWeatherForecastFarm(farmId: string | undefined) {
    const projections = await getWeatherForecastFarms();
    const farm =
        projections.find((row) => String(row.id) === farmId) ?? projections[0];
    if (!farm) return undefined;
    return {
        latitude: farm.latitude,
        longitude: farm.longitude,
        snowAccumulation: farm.snowAccumulation,
    };
}

// Record a changed hour and its farm mutations in one transaction. No
// marker or database call for a no-op. Retrying history after an outage
// must not apply another hour of snow accumulation or melt.
export async function applyFarmSnow(
    now: Date,
    changes: { farmId: number; previousSnow: number; newSnow: number }[],
) {
    if (!changes.length) return [];
    recordWeatherAccess('snow');
    const hour = now.toISOString().slice(0, 13);
    return storage().transaction(async (tx) => {
        const [claim] = await tx
            .insert(settings)
            .values({ key: SettingsKeys.FarmSnowHour, value: { hour } })
            .onConflictDoUpdate({
                target: settings.key,
                set: { value: { hour } },
                setWhere: sql`${settings.value}->>'hour' < ${hour}`,
            })
            .returning({ key: settings.key });
        if (!claim) return [];

        for (const { farmId, previousSnow, newSnow } of changes) {
            const [updated] = await tx
                .update(farms)
                .set({ snowAccumulation: newSnow })
                .where(
                    and(
                        eq(farms.id, farmId),
                        eq(farms.snowAccumulation, sql`${previousSnow}::real`),
                    ),
                )
                .returning({ id: farms.id });
            if (!updated)
                throw new Error('Farm snow changed during weather update');
        }
        return changes.map(({ farmId, newSnow }) => ({ farmId, newSnow }));
    });
}

export async function getFarmsForUser(userId: string) {
    const rows = await storage()
        .select({ farm: farms })
        .from(farmUsers)
        .innerJoin(farms, eq(farmUsers.farmId, farms.id))
        .where(and(eq(farmUsers.userId, userId), eq(farms.isDeleted, false)))
        .orderBy(desc(farms.createdAt));

    return rows.map((row) => row.farm);
}

export async function getFarm(farmId: number) {
    return (
        (await storage().query.farms.findFirst({
            where: and(eq(farms.id, farmId), eq(farms.isDeleted, false)),
        })) ?? null
    );
}

export async function getFarmUsers(farmId: number) {
    return storage().query.farmUsers.findMany({
        where: eq(farmUsers.farmId, farmId),
        with: {
            user: { extras: userAchievementExtras },
        },
        orderBy: desc(farmUsers.createdAt),
    });
}

export async function getAssignableFarmUsersByFarmIds(farmIds: number[]) {
    const uniqueFarmIds = Array.from(new Set(farmIds));
    if (uniqueFarmIds.length === 0) {
        const emptyAssignableFarmUsersByFarmId: Record<
            number,
            FarmAssignableFarmUser[]
        > = {};

        return emptyAssignableFarmUsersByFarmId;
    }

    const farmUserRows = await storage()
        .selectDistinct({
            farmId: farmUsers.farmId,
            userId: users.id,
            userName: users.userName,
            displayName: users.displayName,
            avatarUrl: users.avatarUrl,
            achievementCount: userAchievementCount(users.id),
        })
        .from(farmUsers)
        .innerJoin(users, eq(farmUsers.userId, users.id))
        .where(inArray(farmUsers.farmId, uniqueFarmIds))
        .orderBy(asc(farmUsers.farmId), asc(users.userName));

    const assignableFarmUsersByFarmId: Record<
        number,
        FarmAssignableFarmUser[]
    > = {};
    for (const row of farmUserRows) {
        const existingUsers = assignableFarmUsersByFarmId[row.farmId] ?? [];
        existingUsers.push({
            id: row.userId,
            userName: row.userName,
            displayName: row.displayName,
            avatarUrl: row.avatarUrl,
            achievementCount: row.achievementCount,
            farmId: row.farmId,
        });
        assignableFarmUsersByFarmId[row.farmId] = existingUsers;
    }

    return assignableFarmUsersByFarmId;
}

export async function getUniqueAssignableFarmUsersByFarmIds(farmIds: number[]) {
    const assignableFarmUsersByFarmId =
        await getAssignableFarmUsersByFarmIds(farmIds);

    return Array.from(
        new Map(
            Object.values(assignableFarmUsersByFarmId)
                .flat()
                .map((row) => [
                    row.id,
                    {
                        id: row.id,
                        userName: row.userName,
                        displayName: row.displayName,
                        avatarUrl: row.avatarUrl,
                        achievementCount: row.achievementCount,
                    },
                ]),
        ).values(),
    ) satisfies UniqueFarmAssignableFarmUser[];
}

export async function assignUserToFarm(farmId: number, userId: string) {
    const result = await storage()
        .insert(farmUsers)
        .values({ farmId, userId })
        .onConflictDoNothing({
            target: [farmUsers.farmId, farmUsers.userId],
        })
        .returning({ id: farmUsers.id });

    return result[0] ?? null;
}

export async function createFarm(data: InsertFarm) {
    const farm = await storage()
        .insert(farms)
        .values(data)
        .returning({ id: farms.id });

    if (!farm[0].id) {
        throw new Error('Failed to create farm');
    }

    return farm[0].id;
}

export async function updateFarm(data: UpdateFarm) {
    const { id, ...updates } = data;
    const updateValues = Object.fromEntries(
        Object.entries(updates).filter(([, value]) => value !== undefined),
    );

    if (Object.keys(updateValues).length === 0) {
        return getFarm(id);
    }

    const result = await storage()
        .update(farms)
        .set(updateValues)
        .where(eq(farms.id, id))
        .returning();

    return result[0] ?? null;
}
