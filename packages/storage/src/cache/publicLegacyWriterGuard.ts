import { sql } from 'drizzle-orm';
import type { storage } from '../storage';
import {
    allPublicEventScopes,
    checkoutAttemptEventPrefix,
    plantPlacementEvent,
    pricePublicationEvent,
    unrelatedToGarden,
} from './publicEventScopes';
import { publicReadCacheActivationLock } from './publicReadMaintenance';
import { trackedPublicTables } from './publicReadTables';

type Database = Pick<ReturnType<typeof storage>, 'execute' | 'select'>;
const marker = 'gredice.public_write_scopes';
const guardName = 'gredice_public_cache_write_guard_v1';

export async function markPublicWriteScopes(
    tx: Database,
    tables: string[],
    epochs: string[],
) {
    const grants = Object.fromEntries(tables.map((table) => [table, epochs]));
    await tx.execute(sql`
        select set_config(${marker},
            (coalesce(nullif(current_setting(${marker}, true), ''), '{}')::jsonb
                || ${JSON.stringify(grants)}::jsonb)::text,
            true)
    `);
}

// The only interpolated identifiers and literal values come from the storage
// schema, known event definitions, and the UUID generated during enable.
function quote(value: string) {
    return "'" + value.replaceAll("'", "''") + "'";
}

const quotedScopes = allPublicEventScopes.map(quote).join(', ');
const excludedEvents = [...unrelatedToGarden].map(quote).join(', ');
const guardDefinition = `
create or replace function public.${guardName}() returns trigger
language plpgsql set search_path = pg_catalog, public as $guard$
declare
    epoch text := TG_ARGV[0];
    grants jsonb := coalesce(nullif(current_setting('${marker}', true), ''), '{}')::jsonb;
    scopes text[];
    event_type text;
    scope text;
begin
    if TG_LEVEL = 'STATEMENT' then
        perform pg_advisory_xact_lock_shared(${publicReadCacheActivationLock}::bigint);
    end if;
    if epoch = '' then return null; end if;
    if TG_TABLE_NAME <> 'events' then
        scopes := array[TG_TABLE_NAME];
    elsif TG_OP = 'TRUNCATE' then
        scopes := array[${quotedScopes}];
    elsif TG_LEVEL = 'STATEMENT' then
        return null;
    else
        scopes := array[]::text[];
        -- Updates must cover both the old projections and the new ones.
        foreach event_type in array array[OLD.type, NEW.type] loop
            if event_type is null then continue; end if;
            if starts_with(event_type, ${quote(checkoutAttemptEventPrefix)}) then
                scopes := array_append(scopes, 'events:outlet');
            elsif event_type = ${quote(pricePublicationEvent)} then
                scopes := array_append(scopes, 'events:price-list');
            elsif event_type <> all(array[${excludedEvents}]) then
                scopes := array_append(scopes, 'events:garden');
            end if;
            if event_type = ${quote(plantPlacementEvent)} then
                scopes := array_append(scopes, 'events:plant-placements');
            end if;
        end loop;
    end if;
    foreach scope in array scopes loop
        if not coalesce(grants -> scope ? epoch, false) then
            raise exception 'Public cache fence missing for %. Use the current deployment or pause the public cache before maintenance.', scope;
        end if;
    end loop;
    return null;
end
$guard$`;

/** The caller holds the exclusive activation lock inside this transaction.
 * Store the epoch on each trigger, outside a business transaction's MVCC
 * snapshot. A repeatable-read writer opened before activation cannot use
 * an old snapshot of settings to bypass a newly installed guard. */
export async function installPublicLegacyWriterGuard(
    tx: Database,
    epoch: string | null,
) {
    if (epoch === null) {
        const [state] = await tx
            .select({
                installed: sql<boolean>`to_regprocedure(${'public.' + guardName + '()'}) is not null`,
            })
            .from(sql`(values (1)) as singleton(n)`);
        if (!state?.installed) return;
    }
    await tx.execute(sql`select set_config('lock_timeout', '2s', true)`);
    const tables = [
        ...new Set(
            [...trackedPublicTables].map((scope) => scope.split(':')[0]),
        ),
    ].sort();
    await tx.execute(sql.raw(guardDefinition));
    const args = quote(epoch ?? '');
    const routine = `execute function public.${guardName}(${args})`;
    const ddl = tables.map(
        (table) =>
            `create or replace trigger ${guardName} before insert or update or delete or truncate on public."${table}" for each statement ${routine}`,
    );
    ddl.push(
        `create or replace trigger ${guardName}_event after insert or update or delete on public.events for each row ${routine}`,
    );
    // One round trip, one transaction. Failure to acquire a table lock leaves
    // the previous epoch and its complete set of triggers in place.
    await tx.execute(
        sql.raw('do $install$ begin ' + ddl.join('; ') + '; end $install$'),
    );
}
