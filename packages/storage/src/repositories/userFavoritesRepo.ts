import 'server-only';

import { cursorCodec, cursorPage } from '@gredice/js/pagination';
import { and, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { storage } from '..';
import {
    entities,
    type FavoriteEntityType,
    favoriteEntityTypes,
    type SelectUserFavorite,
    userFavorites,
} from '../schema';

export class InvalidFavoriteEntityTypeError extends Error {
    constructor(entityType: string) {
        super(`Unsupported favorite entity type: ${entityType}`);
        this.name = 'InvalidFavoriteEntityTypeError';
    }
}

export class FavoriteEntityNotFoundError extends Error {
    constructor(entityType: FavoriteEntityType, entityId: number) {
        super(`Favorite target was not found: ${entityType}:${entityId}`);
        this.name = 'FavoriteEntityNotFoundError';
    }
}

export type UserFavoriteInput = {
    userId: string;
    entityType: FavoriteEntityType;
    entityId: number;
};

export type UserFavoriteStateInput = UserFavoriteInput & {
    favorited: boolean;
};

export type UserFavoriteState = {
    favorited: boolean;
    favorite: SelectUserFavorite | null;
};

export function isFavoriteEntityType(
    value: unknown,
): value is FavoriteEntityType {
    return (
        typeof value === 'string' &&
        favoriteEntityTypes.some((entityType) => entityType === value)
    );
}

export function parseFavoriteEntityType(value: string): FavoriteEntityType {
    if (!isFavoriteEntityType(value)) {
        throw new InvalidFavoriteEntityTypeError(value);
    }

    return value;
}

async function ensureFavoriteTarget({
    entityId,
    entityType,
}: Pick<UserFavoriteInput, 'entityId' | 'entityType'>) {
    const entity = await storage().query.entities.findFirst({
        where: and(
            eq(entities.id, entityId),
            eq(entities.entityTypeName, entityType),
            eq(entities.isDeleted, false),
        ),
    });

    if (!entity) {
        throw new FavoriteEntityNotFoundError(entityType, entityId);
    }
}

type FavoriteListFilter = { userId: string; entityType?: FavoriteEntityType };

async function readUserFavorites(
    { userId, entityType }: FavoriteListFilter,
    boundary?: { updatedAt: string; createdAt: string; id: number },
    limit?: number,
) {
    return storage().query.userFavorites.findMany({
        where: and(
            eq(userFavorites.userId, userId),
            entityType ? eq(userFavorites.entityType, entityType) : undefined,
            boundary
                ? sql`(${userFavorites.updatedAt}, ${userFavorites.createdAt}, ${userFavorites.id}) < (${boundary.updatedAt}::timestamp, ${boundary.createdAt}::timestamp, ${boundary.id})`
                : undefined,
        ),
        extras: {
            cursorUpdatedAt:
                sql<string>`to_char(${userFavorites.updatedAt}, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`.as(
                    'cursor_updated_at',
                ),
            cursorCreatedAt:
                sql<string>`to_char(${userFavorites.createdAt}, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`.as(
                    'cursor_created_at',
                ),
        },
        orderBy: [
            desc(userFavorites.updatedAt),
            desc(userFavorites.createdAt),
            desc(userFavorites.id),
        ],
        limit,
    });
}

export async function listUserFavorites(
    filter: FavoriteListFilter,
): Promise<SelectUserFavorite[]> {
    return (await readUserFavorites(filter)).map(
        ({ cursorUpdatedAt, cursorCreatedAt, ...row }) => row,
    );
}

export async function listUserFavoritesPage({
    limit,
    cursor,
    ...filter
}: FavoriteListFilter & { limit: number; cursor?: string }) {
    const codec = cursorCodec(
        JSON.stringify(['favorites', filter.userId, filter.entityType ?? null]),
        z.object({
            updatedAt: z.iso.datetime(),
            createdAt: z.iso.datetime(),
            id: z.number().int().positive(),
        }),
    );
    const rows = await readUserFavorites(
        filter,
        cursor === undefined ? undefined : codec.decode(cursor),
        limit + 1,
    );
    const page = cursorPage(rows, limit, (row) =>
        codec.encode({
            updatedAt: row.cursorUpdatedAt,
            createdAt: row.cursorCreatedAt,
            id: row.id,
        }),
    );
    return {
        items: page.items.map(
            ({ cursorUpdatedAt, cursorCreatedAt, ...row }) => row,
        ),
        nextCursor: page.nextCursor,
    };
}

export async function setUserFavorite({
    entityId,
    entityType,
    favorited,
    userId,
}: UserFavoriteStateInput): Promise<UserFavoriteState> {
    if (!favorited) {
        await storage()
            .delete(userFavorites)
            .where(
                and(
                    eq(userFavorites.userId, userId),
                    eq(userFavorites.entityType, entityType),
                    eq(userFavorites.entityId, entityId),
                ),
            );

        return {
            favorited: false,
            favorite: null,
        };
    }

    await ensureFavoriteTarget({ entityId, entityType });

    const now = new Date();
    const [favorite] = await storage()
        .insert(userFavorites)
        .values({
            userId,
            entityType,
            entityId,
            updatedAt: now,
        })
        .onConflictDoUpdate({
            target: [
                userFavorites.userId,
                userFavorites.entityType,
                userFavorites.entityId,
            ],
            set: {
                updatedAt: now,
            },
        })
        .returning();

    if (!favorite) {
        throw new FavoriteEntityNotFoundError(entityType, entityId);
    }

    return {
        favorited: true,
        favorite,
    };
}
