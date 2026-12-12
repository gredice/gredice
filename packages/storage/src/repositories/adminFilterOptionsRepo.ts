import 'server-only';
import {
    and,
    asc,
    type Column,
    eq,
    exists,
    inArray,
    or,
    sql,
} from 'drizzle-orm';
import {
    accounts,
    accountUsers,
    attributeDefinitions,
    attributeValues,
    entities,
    users,
} from '../schema';
import { storage } from '../storage';
import { getAccountDisplayUsers } from './accountsRepo';
import { getEntityDisplayLabels } from './entitiesRepo';
import { normalizeDirectorySearchText } from './entitySearchRepo';

export type AdminFilterSource = 'user' | 'account' | 'operation';

// Treat punctuation (including SQL wildcards) literally in names, IDs and email.
function contains(column: Column, query: string) {
    return sql`strpos(translate(lower(${column}::text), 'ČĆŽŠĐčćžšđ', 'cczsdcczsd'), ${query}) > 0`;
}

function option(value: string, name?: string) {
    return { value, label: name ? `${name} · ${value}` : value };
}

/** For admin requests only. Resolve saved IDs independently of the search window. */
export async function getAdminFilterOptions(
    source: AdminFilterSource,
    input: { query: string } | { ids: string[] },
) {
    const ids = 'ids' in input ? [...new Set(input.ids)] : undefined;
    if (
        ids &&
        (!ids.length || ids.length > 50 || ids.some((id) => id.includes('\0')))
    )
        return [];
    const query =
        'query' in input ? normalizeDirectorySearchText(input.query) : '';
    const limit = ids?.length ?? 25;
    const db = storage();

    if (source === 'operation') {
        const matchingNames = db
            .select({ id: attributeValues.entityId })
            .from(attributeValues)
            .innerJoin(
                attributeDefinitions,
                eq(
                    attributeDefinitions.id,
                    attributeValues.attributeDefinitionId,
                ),
            )
            .where(
                and(
                    eq(attributeValues.isDeleted, false),
                    eq(attributeValues.entityTypeName, 'operation'),
                    eq(attributeDefinitions.category, 'information'),
                    inArray(attributeDefinitions.name, ['label', 'name']),
                    contains(attributeValues.value, query),
                ),
            );
        const results = await db
            .select({ id: entities.id })
            .from(entities)
            .where(
                and(
                    eq(entities.entityTypeName, 'operation'),
                    eq(entities.isDeleted, false),
                    ids ? inArray(sql`${entities.id}::text`, ids) : undefined,
                    query
                        ? or(
                              contains(entities.id, query),
                              inArray(entities.id, matchingNames),
                          )
                        : undefined,
                ),
            )
            .orderBy(
                sql`(${entities.id}::text = ${query}) desc`,
                asc(entities.id),
            )
            .limit(limit);
        const labels = await getEntityDisplayLabels(
            results.map(({ id }) => id),
        );
        return labels
            .filter((row) => !row.isDeleted)
            .map(({ id, label }) => option(String(id), label))
            .toSorted((a, b) =>
                a.label.localeCompare(b.label, 'hr', { numeric: true }),
            );
    }

    const memberMatch = or(
        contains(users.id, query),
        contains(users.displayName, query),
        contains(users.userName, query),
    );
    if (source === 'user') {
        const results = await db
            .select({
                id: users.id,
                displayName: users.displayName,
                userName: users.userName,
            })
            .from(users)
            .where(
                and(
                    exists(
                        db
                            .select({ id: accountUsers.id })
                            .from(accountUsers)
                            .where(eq(accountUsers.userId, users.id)),
                    ),
                    ids ? inArray(users.id, ids) : undefined,
                    query ? memberMatch : undefined,
                ),
            )
            .orderBy(
                sql`(lower(${users.id}) = ${query}) desc`,
                asc(users.displayName),
                asc(users.id),
            )
            .limit(limit);
        return results.map(({ id, displayName, userName }) =>
            option(id, displayName?.trim() || userName),
        );
    }

    const matchingAccounts = db
        .select({ id: accountUsers.accountId })
        .from(accountUsers)
        .innerJoin(users, eq(users.id, accountUsers.userId))
        .where(memberMatch);
    const results = await db
        .select({ id: accounts.id })
        .from(accounts)
        .where(
            and(
                ids ? inArray(accounts.id, ids) : undefined,
                query
                    ? or(
                          contains(accounts.id, query),
                          inArray(accounts.id, matchingAccounts),
                      )
                    : undefined,
            ),
        )
        .orderBy(sql`(lower(${accounts.id}) = ${query}) desc`, asc(accounts.id))
        .limit(limit);
    const labels = await getAccountDisplayUsers(results.map(({ id }) => id));
    return results.map(({ id }) => option(id, labels.get(id)?.name));
}
