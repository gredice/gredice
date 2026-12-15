// Count logical origin attempts inside the cache loaders. No request,
// database, observation or farm identifiers, and no diagnostic queries.
export function recordWeatherAccess(
    operation:
        | 'insert'
        | 'page'
        | 'bounds'
        | 'range'
        | 'farms'
        | 'refill'
        | 'snow',
    source: 'postgres' | 'azure' = 'postgres',
) {
    if (process.env.WEATHER_DB_ATTRIBUTION !== '1') return;
    try {
        console.info('weather.database', { operation, source });
    } catch {
        // Logging must not block a cron write or a successful read.
    }
}
