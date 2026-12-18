# Weather history and Neon activity

The default source is PostgreSQL. Azure infrastructure, application activation
and optional measurements are independent. There is no schema migration or
automatic dual write. The transactional farm and notification data stays in
PostgreSQL.

## What moves

The shared [repository](../packages/storage/src/repositories/weatherHistoryRepo.ts)
serves API history pages, date bounds, Admin chart ranges and raised-bed AI
history. The hourly API cron is the only application writer. Azure mode reads
the primary table directly, including on cold requests. It bypasses the PostgreSQL
Redis generations because those fences cover PostgreSQL writes only. The API
still requires browser and CDN revalidation. A missing or unverified checkpoint,
malformed data, identity failure or storage outage fails the operation. The old
database copy cannot silently stand in for live history.

The [table adapter](../packages/storage/src/weather/weatherTable.ts) uses one
partition for this single hourly series. Observation keys sort by UTC timestamp
with six fractional digits, then by zero-padded numeric ID. Existing observations
keep their original IDs, microseconds and nullable fields. Date values exposed
by the application still have millisecond precision. Both sources accept the
same scoped cursors. Queries use inclusive date bounds, an exclusive cursor
and a limit plus one for pagination. The SDK follows continuations. A point
read of the head provides bounds and the upper key for a consistent range.

The first observation for a new UTC hour gets the next ID after the highest
imported or committed ID. It uses the cron invocation time. One conditional
[Azure Table transaction](https://learn.microsoft.com/en-us/rest/api/storageservices/performing-entity-group-transactions)
creates immutable rows and updates the head using its ETag. Competing writes
and lost acknowledgements recheck the committed hour. Older hours cannot
overwrite newer data. Repeat a failed invocation within the same UTC hour.
If a full hour was missed, investigate the missing observation separately.
A later forecast cannot reliably reconstruct it.

## Reviewed activation

1. Deploy the application changes with `WEATHER_HISTORY_SOURCE=postgres`
   or unset on both Vercel projects. Check the serving revisions, cron and
   the current history range. Leave preview projects on PostgreSQL.
2. The separate [infrastructure change](../infra/azure/weather.tf) enables
   `grediceweather` in North Europe. Review the [Azure plan](../infra/README.md#local-workflow)
   before an authorized operator provisions the account, table and grants.
   Expect the account, one table, three identities, three federations and
   three table grants. Investigate unrelated changes. Shared keys remain
   disabled. Never use the Terraform state account or identity.
3. Set production-only `WEATHER_AZURE_TENANT_ID` and the following managed
   identity **client IDs**. Verify both projects have Vercel OIDC enabled
   with the team issuer and allow time for role propagation.

   | Vercel project | WEATHER_AZURE_READER_ID | WEATHER_AZURE_WRITER_ID |
   | --- | --- | --- |
   | api | gredice-weather-api-reader | gredice-weather-api-writer |
   | app | gredice-weather-app-reader | leave unset |

   Each identity trusts only the named production project under the Gredice
   team. The reader role is Storage Table Data Reader. Only the API writer
   receives Storage Table Data Contributor. Both API identities share the
   API project's trust boundary.
4. Use a private operator shell with Azure CLI signed into the Gredice Azure
   subscription, time-limited data access scoped to the WeatherHistory table
   and the intended `POSTGRES_URL`. Check the source database before the
   first copy. Use the same database throughout. The checkpoint stores its
   hashed host, port and database identity. Copy and seal need a PostgreSQL
   reader and Azure contributor. Verification needs only readers. The CLI
   never reads Terraform state or Vercel credentials.

   ```sh
   pnpm --filter @gredice/storage weather-history copy --apply
   pnpm --filter @gredice/storage weather-history verify
   ```

   Each copy processes up to ten batches of 99 rows plus their checkpoints.
   Repeat while `more` is true. An interrupted copy resumes at the committed
   tuple. Initial batches may run while the old cron appends. Verification
   compares the full ordered contents (including float32 precision for PostgreSQL
   real fields), counts, bounds, maximum ID and stable
   head in at most 51 pages of 1,000 per source. Investigate a mismatch or
   volume beyond that limit before proceeding. No verification step deletes
   or replaces an observation.
5. Immediately after a successful hourly run, drain outstanding invocations
   and exclude concurrent manual or scheduled writes through the switch.
   Complete the switch before the next hour or defer it. Repeat copy until
   caught up, then run the following commands. Sealing repeats verification
   and marks the checkpoint ready. It does not change application settings.

   ```sh
   pnpm --filter @gredice/storage weather-history verify
   pnpm --filter @gredice/storage weather-history seal --apply
   ```

6. Switch Admin and API to `WEATHER_HISTORY_SOURCE=azure` and redeploy both
   while the data still matches. Check both serving revisions, the range,
   a paginated interval crossing a cursor from the old source, the Admin
   chart and AI history. Confirm the next scheduled run records one observation,
   advances the bounds, and preserves snow and notification behavior. Remove
   temporary operator access. Do not retain an old PostgreSQL writer.

## Rollback

Exclude writers and drain in-flight calls again. After any Azure-only append,
switching the flag alone would lose the new suffix. Keep Azure authoritative
until it is accessible and parity is proven. Give the operator Azure read
access, PostgreSQL insert and sequence access and both normal public-cache
Redis credentials when fences are active. Run the following in order.

```sh
pnpm --filter @gredice/storage weather-history restore --apply
pnpm --filter @gredice/storage weather-history verify
```

Restore requires a sealed head and an exact PostgreSQL prefix. It inserts
at most 1,000 missing rows per invocation, preserving timestamps and IDs,
using the normal cache fences and advancing the serial sequence without
moving it backwards. Repeat until `remaining` is zero. A conflict or mismatch
requires investigation. After successful verification, switch both projects
to `postgres`, check the serving deployments, and confirm bounds and pagination.
Before resuming PostgreSQL writes, use an Azure contributor to run
`pnpm --filter @gredice/storage weather-history reopen --apply` to verify
parity and reopen staging for a future copy. Keep the table, grants and
existing rows. Do not switch Terraform resources off after provisioning.

## Farm lookups across deployments

The hourly cron, `/api/data/weather/now` and `/api/data/weather/alerts` reuse the same
[farm lookup](../packages/storage/src/repositories/farmsRepo.ts) across
production builds. Only `weather:farms:v1` with the single dependency
`farms` qualifies. The server caches farm IDs, coordinates and snow depth
for up to 24 hours. Unknown or absent IDs still select the newest farm.
Coordinates stay server-side for alert filtering. A configured region lets
`/alerts` skip the lookup. Only `/now` returns snow depth. Forecasts, alerts,
history and other farm reads keep their own policies.

Farm writes invalidate the lookup across builds. After a snow change commits,
the cron refills the new revision. A location edit also invalidates the list.
If either Redis witness is missing or disagrees with the stored revision,
requests read PostgreSQL. Bump the lookup key for incompatible field,
ordering or visibility changes. Removing its [allowlist entry](../packages/storage/src/cache/publicReadProjections.ts)
restores per-build caching.

Run `pnpm --filter @gredice/storage test:node weatherFarmsCache.node.spec.ts`
with disposable PostgreSQL and local Redis binaries to check query counts,
invalidation and fallback across two deployment IDs.

## Measuring impact

The 12–14 December 2026 UTC baseline for [#5105](https://github.com/gredice/gredice/issues/5105)
was 17.9006 CU-hours over 72 hours and 20 primary suspend/start pairs with
about 33 minutes suspended. Vercel's historical three-day metrics were
unavailable. Six five-minute production serverless log samples on 15 December
from 16:00 to 16:30 UTC showed one weather cron, no public weather history
reads, 44 accepted Status deliveries, five pressure calls, one flush and one
retention call. Another short sample included an off-hour weather-now request.
HTTP counts alone cannot attribute a Neon query. Use the [Status counters](../apps/status/README.md#live-database-attribution)
before moving buffered activity or changing pressure thresholds.

| Path | Expected PostgreSQL work avoided |
| --- | --- |
| Azure hourly insert | One insert and its public write fence per successful hour, normally 24 inserts per day |
| Azure page or bounds | One SELECT per previous cache miss, zero savings on a previous hit |
| Azure Admin or AI range | One SELECT per history range, excluding auth and other reads |
| Farm projection | One farm SELECT per warm cron run. A cold read or post-snow refill at minute zero may save a later off-hour miss |
| Alerts | No farm lookup for the alerts endpoint with a configured region. No garden scan without a warning. No membership or preference queries without matching gardens |

The local Redis and PostgreSQL test measured one cold farm query across
the cron and subsequent now and alerts lookups, then one refill following
a snow change. A changed hour also writes one transactional snow claim.
A warm, unchanged hour needs no farm SQL. Paused caches, unavailable witnesses,
incompatible key versions, eviction and concurrent mutations can still require
live reads.
Notifications use the existing regional filters, opt-ins and deduplication.
The cron waits for snow and alerts even on history failure. The snow claim
and all farm updates commit together, with a check against the previous snow
value to prevent a lost update. An unchanged hour creates no claim.

For comparable short captures before and after the switch, enable
`WEATHER_DB_ATTRIBUTION=1` on API and Admin. Group `weather.database` by
operation, source, UTC minute and request path. Page, bounds and farm records
are emitted inside the cache loaders on PostgreSQL. The other operations
cover range, insert, refill and changed snow. Each record counts a logical
attempt. A snow transaction can issue several statements. Provider retries,
Redis commands and notification queries are separate. Disable attribution
after capture and exclude migration traffic.

Compare equal settled 72-hour windows of Neon CU-hours, transfer, starts and
suspended minutes with similar traffic and deployment activity. Correlate
off-hour reads with idle gaps and the [dispatcher](cron-cadences.md).
Minute-zero maintenance still runs, so removing all history writes alone
does not establish any additional sleep. Include Azure requests, storage,
Redis and Vercel usage in cost comparisons. Avoid polling production SQL.
