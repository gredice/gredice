import 'server-only';

// Non-Postgres stages deliberately keep the same v1 Redis queue and chunk IDs.
// No bad configuration or provider error may silently turn on database writes.
export function liveStorage() {
    const stage = process.env.GREDICE_LIVE_STORAGE?.trim() || 'postgres';
    const mode = process.env.GREDICE_LIVE_INGEST_MODE?.trim() || 'direct';
    if (stage === 'postgres' && (mode === 'direct' || mode === 'buffered'))
        return {
            stage,
            buffered: mode === 'buffered',
            readAzure: false,
            writeAzure: false,
            writePostgres: true,
        };
    if (
        mode === 'buffered' &&
        (stage === 'mirror' || stage === 'azure' || stage === 'verify')
    )
        return {
            stage,
            buffered: true,
            readAzure: stage !== 'mirror',
            writeAzure: true,
            writePostgres: stage !== 'azure',
        };
    throw new Error('Invalid live activity configuration.');
}
