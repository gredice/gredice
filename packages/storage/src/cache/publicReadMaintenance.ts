import { SettingsKeys } from '../schema/settingsSchema';

export const publicReadCacheActivationLock = 1_731_194_263;

/** Call after BEGIN on the connection that will write. Transaction locks also
 * work with a pooled Neon URL and are released on commit, rollback or loss. */
export async function lockPausedPublicReadCache(client: {
    query(
        text: string,
        values: (number | string)[],
    ): Promise<{ rowCount: number | null }>;
}) {
    await client.query('select pg_advisory_xact_lock_shared($1::bigint)', [
        publicReadCacheActivationLock,
    ]);
    const active = await client.query('select 1 from settings where key = $1', [
        SettingsKeys.PublicReadCache,
    ]);
    if (active.rowCount)
        throw new Error(
            'Pause the public read cache before running this maintenance command.',
        );
}
