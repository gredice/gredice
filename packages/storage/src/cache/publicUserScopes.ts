import { createHash } from 'node:crypto';

// Keep the non-expiring control hash bounded. Collisions only cause extra
// misses. Never put a user ID or any profile field in a witness.
export function profileBucket(id: string) {
    return createHash('sha256').update(id).digest('hex').slice(0, 3);
}

const privateColumns = new Set([
    'last_active_at',
    'updated_at',
    'birthday_day',
    'birthday_month',
    'birthday_year',
    'birthday_last_updated_at',
    'whats_new_last_seen_at',
    'whats_new_popup_disabled',
    'farm_schedule_grouped_watering_enabled',
]);

export type UserWriteScope = { bucket?: string };

// Only for standalone Drizzle mutations. Match the complete, unmodified SQL
// and a concrete text primary key. Never infer a scope from comments, raw
// execute(), expressions, placeholders, PK changes or a partial WHERE clause.
export function standaloneUserUpdate(
    { sql, params }: { sql: string; params: unknown[] },
    metadata?: { type: string; tables: string[] },
): UserWriteScope | undefined {
    if (
        !metadata ||
        metadata.type === 'select' ||
        metadata.tables.length !== 1 ||
        metadata.tables[0] !== 'users'
    )
        return;

    if (
        /^update "users" set "last_active_at" = \$1, "updated_at" = \$2 where \("users"\."id" = \$3 and "users"\."is_temporary" = \$4 and "users"\."last_active_at" <> \$5 and (?:true|"users"\."last_active_at" < \$6)\) returning "id"$/u.test(
            sql,
        )
    )
        return {};

    const match =
        /^update "users" set ("[a-z_]+" = \$\d+(?:, "[a-z_]+" = \$\d+)*) where "users"\."id" = \$(\d+)$/u.exec(
            sql,
        );
    if (!match) return;
    const id = params[Number(match[2]) - 1];
    if (typeof id !== 'string') return;
    let visible = false;
    for (const [, column] of match[1].matchAll(/"([a-z_]+)"/gu)) {
        if (column === 'display_name' || column === 'avatar_url')
            visible = true;
        else if (!privateColumns.has(column)) return;
    }
    return visible ? { bucket: profileBucket(id) } : {};
}
