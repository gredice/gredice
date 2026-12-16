# Gredice Status

Public status page for Gredice services. The page and JSON feed share one server-side Azure Table Storage reader. The live feed is independent.

The status page and `/api/status` require all six observations for an all-operational summary. Missing, invalid, future or older-than-45-minute observations are unknown. This allows 15 minutes of delay on a 30-minute schedule. The page timestamp is the newest actual observation, or an empty string in the feed if there is none.

Production uses `GREDICE_LIVE_STORAGE=azure`, buffered ingestion and
`STATUS_DOMAIN_READ=published`. Neither live database URL belongs in that
configuration. The API dispatcher supplies the domain snapshot. Status
schedules only probes, flush, pressure and retention. See
[domain publication](#domain-publication) for rollout and rollback.

## Runtime environment

```bash
STATUS_AZURE_TENANT_ID=
STATUS_AZURE_READER_ID=
STATUS_AZURE_WRITER_ID=
STATUS_LIVE_AZURE_READER_ID=
STATUS_LIVE_AZURE_WRITER_ID=
STATUS_LIVE_AZURE_CHECKPOINT_ID=
STATUS_DOMAIN_SECRET=
STATUS_DOMAIN_READ=hourly
GREDICE_LIVE_STORAGE=postgres
GREDICE_LIVE_DATABASE_URL=
GREDICE_LIVE_INGEST_DATABASE_URL=
GREDICE_LIVE_VERCEL_DRAIN_SECRET=
GREDICE_LIVE_GITHUB_WEBHOOK_SECRET=
GREDICE_LIVE_INGEST_MODE=direct
GREDICE_LIVE_BUFFER_REST_API_URL=
GREDICE_LIVE_BUFFER_REST_API_TOKEN=
GREDICE_LIVE_BUFFER_PREFIX=status-live
CRON_SECRET=
```

`GREDICE_LIVE_DATABASE_URL` is a read-only PostgreSQL connection. Give it
column-level `SELECT` on `events.id`, `events.type` and `events.created_at`.
Only the `postgres` and `mirror` read paths also need `SELECT` on
`status_live_events`. See the [Azure rollout](#azure-live-activity-rollout)
before changing these grants. The public feed maps allowlisted Gredice, Vercel, and
GitHub event types to privacy-safe Croatian descriptions. It never reads domain
event payloads or aggregate identifiers, and it never stores or renders Vercel
log text, request paths, hostnames, commit messages, branch names, repository
metadata, or actor details.

`GREDICE_LIVE_INGEST_DATABASE_URL` is a separate integration connection
used only while writing to PostgreSQL. Its role is limited to idempotent writes and retention cleanup in
`status_live_events` and `status_live_ingest_deliveries`. Vercel log batches and GitHub webhook
deliveries are reduced to allowlisted source/type/minute/count pulses before
storage. Each store deduplicates hashed delivery IDs. Raw bodies are discarded
after HMAC verification. `GREDICE_LIVE_VERCEL_DRAIN_SECRET` verifies
`x-vercel-signature` with HMAC-SHA1, and
`GREDICE_LIVE_GITHUB_WEBHOOK_SECRET` verifies `x-hub-signature-256` with
HMAC-SHA256.

In direct mode the feed polls every 30 seconds and only includes the previous three hours. A
short playback queue softens bursts, then becomes genuinely quiet until another
event arrives.

Production integrations target:

- Vercel Drain: `/api/live/ingest/vercel`, JSON encoding, production logs only,
  selected application projects, with sampling configured at the Drain.
- GitHub repository webhook: `/api/live/ingest/github`, `application/json`,
  subscribed only to the event families handled by the allowlist.

The view can be pinned with `?view=orbit`, `?view=rain`, `?view=soil`, or
`?view=network`. Omit the parameter to cycle through all four compositions.

## Availability rollout

The production Vercel schedule calls `GET /api/status/probe` with the existing
`CRON_SECRET` bearer token at :00 and :30 UTC. Neither the page nor the feeds
start probes. Fixed GET targets follow redirects without credentials, retry a
failure once and allow 20 seconds per attempt. A matching response slower
than five seconds is degraded. Bodies are discarded.

[Terraform](../../infra/azure/status.tf) provisions a dedicated North Europe
account and `ServiceObservations` table. Set the Entra tenant and reader and
writer managed identity client IDs in production only. Both identities trust
the production status project through Vercel OIDC. The reader has table read
access. The cron writer can insert and expire rows. Do not configure account
keys or grant either identity Terraform state access.

Each service partition uses reverse UTC half-hour keys. Insert-only writes
make the first durable result authoritative across retries. A heartbeat row
records a complete interval only after all six writes succeed. Reads return
the newest 24 checks in the last 30 days per service. Each run deletes up to
three expired rows per partition, allowing bounded catch-up after an outage.
The public feed never exposes credentials, error text or response bodies.

### Verification and rollback

Use the [schedule commands](../../docs/cron-cadences.md#vercel-schedules)
for `status-probes`. Match execution receipts to the six partitions and
`heartbeat` at two consecutive half hours without using the page to trigger
work. Compare `/api/status` and the page to those rows. The last observation,
status and recent history must match even if there is a failed check. Missing
or stale checks stay unknown. The [independent Azure alerts](../../infra/README.md#availability-alerts)
cover service failure, recovery and a stopped runner.

During migration, the deployment from #6195 with `STATUS_SOURCE=checkly`
was the rollback path while both sources were active. After retirement, roll
back to the last verified Azure deployment, including its identity settings
and schedule. If necessary use the #6195 release with `STATUS_SOURCE=azure`
and redeploy. Do not promote a build with obsolete provider settings. Leave
the table, observer and alert rules intact, restore the production schedule
and identity grants, then verify the next complete interval. During a storage
outage the page should stay unknown. Never backfill missed checks as successes
or roll back the live activity database.

### Monitored responses

The five roots must return 200. The Admin path must return 401 without authentication.

- `https://www.gredice.com/`
- `https://vrt.gredice.com/`
- `https://farma.gredice.com/`
- `https://app.gredice.com/admin` (401 without credentials)
- `https://storybook.dev.gredice.com/`
- `https://api.gredice.com/`

## Live database disconnects

The read and ingest connections use separate lazy `pg` pools with the same
error handling. Each background disconnect emits one bounded metadata record
with event `status.live.pool.error`, pool role (`read` or `ingest`), safe
SQLSTATE/transport code when available, and total/idle/waiting counts. Raw
errors, clients, connection configuration, names, messages, and stacks are
omitted. `pg` removes the failed idle client and opens a replacement on demand;
the handler does not restart the pool or retry work.

Ingest transactions also handle connection errors while a client is checked
out. Query and commit failures still reject; rollback failure preserves the
original error and discards the client. The route returns 503 on failure.
Delivery markers and event updates remain in one transaction, so redelivery
after rollback is retryable and a committed delivery is accepted without
counting it again.

Run `pnpm --filter status test:node` for the database-free tests. Run
`pnpm --filter status test:disconnect` for real disconnect regressions: it
requires Docker, starts a disposable `postgres:16-alpine` container bound only
to localhost, applies the existing live activity migration, and removes the
container afterward. It ignores configured database URLs. The suite exercises
both production pool call sites with the installed `pg` driver, repeated idle
disconnects (including abrupt TCP closure), active query/transaction termination,
failed rollback and commit, concurrent delivery deduplication, and signed ingest
failure/retry responses.
Only Next's cache is bypassed; database operations use real PostgreSQL.

## Buffered ingestion and rollout

`GREDICE_LIVE_INGEST_MODE=buffered` makes signed ingestion write only to a
persistent Upstash Redis buffer. It never falls back to PostgreSQL on buffer
failure. Missing configuration, full/aged storage, or failed writes return 503
so the source can retry. Default/unset mode remains `direct` during rollout;
direct mode bulk persists one delivery and retains bounded per-delivery cleanup.
An invalid mode fails closed.

Use the existing Gredice Silo capacity with the status-specific
`GREDICE_LIVE_BUFFER_REST_API_URL/TOKEN` environment names and the default
`status-live:production:v1` prefix. Do not share the Plants Silo credentials,
change provider eviction settings, or flush Redis globally. Preview keys include
the deployment URL and environment, so previews cannot acknowledge production
work. Configure production secrets only in production.

Before activation, verify provider persistence, `noeviction`, available capacity,
and command pricing. A read-only `INFO memory` check on 2026-10-02 found the
existing Gredice Silo at 476,146 bytes used, a 3,221,225,472-byte maximum, and
`maxmemory_policy:noeviction`. This is a capacity/policy snapshot, not a billing
plan confirmation. [Upstash durable storage](https://upstash.com/docs/redis/features/durability)
persists data; [eviction](https://upstash.com/docs/redis/features/eviction) must
remain disabled for acknowledged work.

The queue allows at most 2,048 pending deliveries, 128 sanitized events and
16 KiB per delivery (at most 32 MiB payload plus index/metadata). Once the oldest
pending receipt reaches 24 hours, new deliveries receive 503 until the worker
recovers. Pending work has **no expiry** and is never discarded to make room;
the 24-hour threshold is an admission bound. Repeated deliveries already pending
are accepted without changing their immutable contents.

The hourly `/api/live/flush` and `/api/live/retention` schedules share minute zero
with API maintenance. In between, `/api/live/pressure` checks Redis every five
minutes. It starts the same worker if at least 1,024 records are pending or the
oldest receipt has waited 65 minutes. Smaller, younger queues stay in Redis.
An authorized manual call to `/api/live/flush` always attempts a checkpoint.
A fast burst can still fill the buffer between checks. New deliveries then get
503 and can retry when a worker frees space.

Each worker reads up to 50 oldest deliveries per batch, starts no more than 40
batches (2,000 records) and checks its 40-second time budget before each batch.
Empty or leased queues return before opening Postgres or exchanging an Azure
token. A 60-second lease coordinates workers. In PostgreSQL, a single transaction
commits new delivery markers and updates the corresponding source/type/minute
buckets, with counts capped at the
PostgreSQL integer maximum. An ambiguous commit or a failed Redis ACK leaves
the deliveries eligible for replay. PostgreSQL deduplicates them for seven days
after persistence. The hourly retention statement removes at most 10,000 rows
per table and keeps 24 hours of event buckets and seven days of delivery markers.

Buffered admission also updates Redis counts for recent allowlisted type/minute
buckets. Separate seven-day delivery markers prevent a retry from adding the
same pulse to the public view after a successful flush. Once a record has
left pending storage, the same marker also skips requeueing across a store
change. The ACK refreshes the marker for seven days. Buffered Vercel intake
keeps the original header hash for compatibility with older handlers. It
also checks the alternate delivery or chunk ID with the optional `sha1=`
prefix added or removed. Redis, PostgreSQL and
Azure use the same bucket identities. At most four UTC hour
hashes cover the rolling three-hour feed. Each hash expires once its newest
minute is outside the feed. Acknowledged pending work has its own durable keys.

The live page keeps its 30-second polling interval. In `postgres` and `mirror`
the server combines recent Redis buckets with an hourly read of durable history
and domain events, matches identical buckets, and drops expired events. The retention schedule warms the
hourly read. An empty cache can also be populated by the first reader in that
UTC hour. System pulses become visible within polling and cache delays. New
domain events become visible after the next hourly read. A Redis outage leaves
the last database checkpoint available. Direct mode keeps the existing
PostgreSQL-backed 30-second snapshot.

### Live database attribution

For a short capture only, set `STATUS_LIVE_DB_ATTRIBUTION=1` and group
`status.live.database` log lines by the Vercel request path and UTC minute.
Each line contains just the operation. A PostgreSQL snapshot cache miss
emits `domain` and `system`. The legacy Azure checkpoint emits only `domain` when
it reads events. Public Azure snapshots emit neither. A `direct` or `batch` marks a
nonempty persistence attempt, including replays. A `retention` marks cleanup.
Count `batch` on the pressure route separately from hourly flushes. Empty,
leased and deferred queues emit no persistence attempt. Compare off-hour
snapshots on public routes with hourly warming and deployment timing.
An attempt can fail or share an already running database. Check actual
suspensions separately. Disable the flag after the capture.

### Cost and acceptance

The production burst on 2026-10-02 reached 1,393 pending records in roughly
20 minutes and later 1,828 records. Monitor `pending` and `oldestAgeMs` on deferred
pressure checks and `batches`, `deliveries`, `duplicates`, `buckets` and
`oldestAgeMs` on active flushes. Investigate sustained 503 responses, bounded
flushes or a backlog exceeding one checkpoint interval. Compare a matched
72-hour window of Neon compute hours and Redis commands, queue age, overflow,
replays and feed freshness. The schedules allow 72 routine checkpoint windows
in 72 hours. High traffic can trigger additional flushes between those windows.

For the initial PostgreSQL buffer rollout, configure the Redis URL, token and
`CRON_SECRET`. Check connectivity and queue contents. In direct mode, an authenticated flush
returns `disabled`. Set `GREDICE_LIVE_INGEST_MODE=buffered`, redeploy the merge SHA,
and verify an authenticated empty flush. Check signed ingestion, successful persistence,
duplicate replay, queue age/depth, and the live page. Compare a matched 72-hour
window of provider command costs, Postgres writes/retention/compute wakeups, and
visualization latency before accepting the cost target in #5084/#5089.

To leave buffered mode after returning to `postgres`, stop incoming deliveries
at the source and flush existing pending work. Confirm both queue structures
are empty, switch to direct mode and redeploy before resuming sources. Never turn off the worker with acknowledged work still
pending; direct mode alone does not drain it.

Run `pnpm --filter status test:node`, `pnpm typecheck --filter status`,
`pnpm --filter status test:buffer` (disposable Redis), and
`pnpm --filter status test:disconnect` (disposable PostgreSQL). The latter also
checks 50-delivery bulk coalescing, mixed replay, integer saturation, and bounded
retention. Both integration suites ignore production connection variables and
remove their local Docker containers afterward.

Large signed source batches are split into deterministic records within both the 16 KiB and 128-event limits. Buffer capacity counts these records. A partial admission returns 503; retrying the same provider delivery resumes its remaining records, while admitted or already persisted chunk IDs deduplicate. No raw identifiers are stored.

Oversized batches additionally retain a hashed parent admission cursor for seven days. The cursor advances atomically with durable admission; it survives durable commit and Redis ACK. A retry therefore skips a flushed prefix and can admit its suffix with only partial queue headroom. Cursor expiry matches the delivery replay horizon. The cursor count is bounded by admitted parent deliveries in that horizon, including initially pending work. Each new oversized chunk uses one GET and one SET for its cursor.

## Azure live activity rollout

The default remains `GREDICE_LIVE_STORAGE=postgres`. Other stages require
`GREDICE_LIVE_INGEST_MODE=buffered`, the existing persistent Redis v1 namespace,
both integration secrets and `CRON_SECRET`. Unknown stages and incompatible
modes fail closed. Keep direct PostgreSQL ingestion disabled throughout the
migration. Neither public route triggers a checkpoint in the Azure read stages.

| Storage stage | System stores required before Redis ACK | Public history alongside Redis | Domain checkpoint                     |
| ------------- | --------------------------------------- | ------------------------------ | ------------------------------------- |
| `postgres`    | PostgreSQL                              | PostgreSQL                     | Existing hourly cache                 |
| `mirror`      | PostgreSQL then Azure                   | PostgreSQL                     | Existing cache plus Azure publication |
| `verify`      | PostgreSQL then Azure                   | Azure                          | Azure publication                     |
| `azure`       | Azure                                   | Azure                          | Azure publication                     |

### Data and recovery

[Status live Terraform](../../infra/azure/status-live.tf) adds two tables in
`gredicestatus`. It reuses the production Status project OIDC subject and
`STATUS_AZURE_TENANT_ID`. Provision the following **client IDs** only in production.
The identities share the production project trust boundary. Keep account keys,
Terraform state access and the availability identities out of this path.

| Variable                          | Managed identity                 | Table grant                              |
| --------------------------------- | -------------------------------- | ---------------------------------------- |
| `STATUS_LIVE_AZURE_READER_ID`     | `gredice-status-live-reader`     | Data Reader on both live tables          |
| `STATUS_LIVE_AZURE_WRITER_ID`     | `gredice-status-live-writer`     | Data Contributor on `LiveSystemActivity` |
| `STATUS_LIVE_AZURE_CHECKPOINT_ID` | `gredice-status-live-checkpoint` | Data Contributor on `LiveDomainActivity` |

**System activity.** Each [Azure entity group transaction](https://learn.microsoft.com/en-us/rest/api/storageservices/performing-entity-group-transactions)
uses the `system` partition. It inserts up to 50 hashed delivery keys, a
time-ordered expiry index for exactly those keys, and at most 25 UTC hour
rows of minute counts across the last 24 hours. Updates require the observed
ETag. A collision rolls back the batch. The worker reloads conflicting keys,
recomputes counts and tries at most four times within a 12-second batch budget.
Future pulses and pulses outside history contribute no counts. A lost commit
response, one-sided mirror write or failed ACK leaves the immutable delivery
retryable. A duplicate in PostgreSQL still proceeds to Azure in dual-write
stages. Keep the queue intact during recovery.

Hourly retention deletes up to 48 fully expired hour rows and 200 expired
batch indexes (at most 10,000 delivery markers) per pass. The oldest partial
hour is kept until its last minute expires. Each seven-day index and its
markers are removed together. Investigate `bounded: true` and repeat the
authenticated run if cleanup falls behind. Neither retention nor flushing
touches the transactional `events` table in Azure mode.

### Domain publication

Migration `0101_live_domain_outbox` records a marker in the business transaction
for inserts, deletes and changes to type, ID or creation time touching the 50
domain types. It seeds the initial projection and schedules future timestamps.
The trigger covers old deployments, direct bulk writes and account cleanup. No
event data or business identifiers enter the queue. Change the SQL allowlist
and shared catalog together. PostgreSQL owns business history.

New storage writers signal the existing API minute dispatcher after commit.
The UTC hourly recovery preflight checks the earliest pending marker, covering
old writers and missing hints. An idle healthy minute only checks Redis.
Missing Redis follows dispatcher fail-open recovery. A due batch selects up
to 4,096 visible markers before ranking the entire three-hour window by time
and ID, newest 96 per category. Deletion or correction can reveal older rows.
A transaction advisory lock orders snapshot versions from the outbox sequence.
It is released before HTTP. Only markers selected by ID are acknowledged after
the exact successful receipt, even if an earlier insert commits late.

The API signs the public projection for `POST /api/live/domain`. Status checks
the production host, HMAC, age, allowed fields, types and bounds. The checkpoint
identity replaces one `domain/published` row in LiveDomainActivity under ETag.
Older versions cannot overwrite it. A timeout, collision or lost ACK leaves
work for another minute. Retry uses a fresh version and current projection.
A complete empty row is valid. Readers discard expired events even when no
changes arrive for hours. The old hourly writer only touches numeric keys.

1. Check the production migration journal ends at 0100. Review only the
   additive 0101 migration and deploy via the normal API production build.
   Configure the same independent 32-byte random hex `STATUS_DOMAIN_SECRET`
   on API and Status as production-only sensitive variables. Keep the Status
   reader hourly, with its limited SQL credential intact.
2. Confirm publication and queue drain. Sign the body `parity:<unix-ms>`
   with the same domain signature within 30 seconds. Send it as a POST to
   the same route with the hex signature in `x-status-domain`. This shadow
   check compares Azure via the reader to the legacy query at the identical
   cutoff. Require `matched: true` and check fresh events and backlog again.
3. Set `STATUS_DOMAIN_READ=published` on Status and redeploy. Verify both
   public paths and the active deployment. This disables SQL parity and
   checkpoint work. Retire the schedule and production read URL after parity.
   Preserve the old deployment for rollback. Never reset the sequence, rows
   or Redis keys. During publisher downtime the last projection ages out.
4. To roll back, restore the last hourly Status deployment with its limited
   URL and schedule. Verify a fresh numeric checkpoint. The API can keep
   publishing independently. If also reverting API, leave the trigger in
   place and monitor queue growth until dispatch resumes. Repeat parity
   before switching back. No operation here changes system ingestion,
   legacy cleanup policy, or availability probes.

**Retired domain checkpoint.** For hourly rollback, promote the verified
hourly Status build from [#6330](https://github.com/gredice/gredice/pull/6330)
with its own environment. Confirm the production alias, schedule list and next
receipt. If rebuilding, use that revision with `STATUS_DOMAIN_READ=hourly`,
the restricted read URL, Azure and buffering. Restore the following schedule
from that revision and validate parity again before returning to published
reads. The current schedule file intentionally omits it.

The old hourly `live-checkpoint` schedule calls
`GET /api/live/checkpoint` at minute zero, alongside existing API maintenance.
All live jobs require the `CRON_SECRET` bearer token. A claim for the UTC
hour precedes any SQL. A healthy hour performs **one read of PostgreSQL**
even when the domain window is empty. The Redis system queue cannot establish
whether domain activity occurred. The query selects only the three permitted
columns for allowlisted types over the last three hours, newest 96 per category.
PostgreSQL remains authoritative. Azure receives only the short public ID,
type, timestamp, lane and intensity. Text is rebuilt from the local catalog.

An ETag-conditional replace publishes all pages in a single row, including a
valid empty snapshot. Duplicate runs return `busy` or `complete` without SQL.
On a failed run, retry after 90 seconds to reclaim the hour. A recovery attempt
can repeat that read. A later hourly run rechecks the entire rolling window.
Each pass removes up to 24 older checkpoints outside the four relevant UTC hours.
Check scheduled receipts for `published`, event counts and repeated failures.

Both `/live` and `/api/live` use the newest complete snapshot and up to four
Azure system hours, cached for 30 seconds. They merge the Redis view by public
bucket ID, exclude future and expired data and cap system events at 384.
A missed publication leaves the preceding snapshot usable within the window.
During outages the feed serves surviving sources or reports unavailable.
There is no SQL fallback on a cold public cache or provider failure.

### Activation and rollback

1. Review the [Azure plan](../../infra/README.md#local-workflow) separately.
   Confirm the two live tables, three identities, three federations and four
   table grants, with no change to `ServiceObservations`, alerts or probe access.
   Apply only after approval. Verify production OIDC and grants after propagation.
2. Deploy the compatibility code in `postgres` with buffering enabled. Check the
   existing v1 queue, cursor and ACK markers, pressure, flush and retention.
   The new schedule must return `disabled`. Confirm old direct writers have
   stopped and old buffer workers have released their leases. Drain pre-upgrade
   pending work with the existing worker. Never delete or rename queue keys.
3. Set `mirror` and redeploy. Verify both signed sources, backlog recovery,
   duplicate replay, domain publication and retention in both stores. Allow
   **seven full days after the last PostgreSQL-only worker** for existing
   history and replay markers to age out while new deliveries populate Azure.
   Restart this interval if a PostgreSQL-only worker runs again. This avoids
   copying old payloads or changing the database schema. Alternatively, complete
   the full [reconciliation](#accelerated-reconciliation) below. Compare matching
   completed minutes, source totals and allowlisted domain events at the same
   cutoff. Resolve any mismatch or backlog before proceeding.
4. Set `verify` and redeploy. Check the actual public page and JSON, a fresh
   domain hour, signed deliveries and duplicate suppression with both writers
   active. Check production schedule paths, active state and receipts. Keep
   previews isolated. Roll back to `mirror` while both stores are current.
5. After verification, set `azure` and redeploy. Confirm the last dual writer
   has stopped. Remove the ingest URL and narrow the reader to the three
   domain columns. Keep rollback credentials recoverable outside the deployment.
   Legacy rows stop aging out automatically. After the replay window, arrange
   a separate approved cleanup using the existing bounded `activityRetentionSql`
   until both legacy tables report zero expired rows. Keep the tables and
   transactional domain records intact.
6. To reverse after Azure-only writes, restore the restricted PostgreSQL grants
   and connection settings, return to `verify` and warm PostgreSQL for the
   same full replay window after the final Azure-only worker. Compare both
   stores before returning through `mirror` to `postgres`. During an Azure
   outage, preserve pending work and the Redis view. Switching straight to a
   stale database loses coverage. Recover the store or reconcile the gap first.

### Accelerated reconciliation

Only use this path when PostgreSQL is authoritative and the last PostgreSQL-only
worker has stopped. Establish a UTC boundary between that final commit and
the first dual write using actual persistence times and deployment receipts.
Keep buffering enabled. Confirm the hourly schedules are healthy and avoid
the hourly retention run. A new domain checkpoint must have recorded the SQL
cutoff before parity can pass.

1. Generate a temporary 32-byte random token as lowercase hex. Set production
   `STATUS_LIVE_RECONCILE` to three dot-separated fields, the boundary in
   Unix milliseconds, expiry in Unix milliseconds (within four hours), and
   lowercase hex SHA-256 of the token text. Deploy the reviewed main commit.
   Keep the token out of logs, command arguments, URLs and project variables.
2. Invoke the existing authenticated flush. POST to
   `https://status.gredice.com/api/live/reconcile`
   with the token as bearer. The check acquires the flush lease only with both
   pending indexes empty. Intake continues. A busy response requires a fresh
   drain and retry. Never clear the queue. A scan is limited to 100,000
   markers and indexes per store, 30,000 PostgreSQL buckets and 25 Azure hours.
   Exceeding limits, corrupt rows or failed requests cannot establish parity.
3. Review the counts. Stop for unexpected gaps, conflicts or extra data. Only
   in mirror, add `X-Status-Reconcile: backfill` to fill earlier deficits.
   Absolute ETag-conditional hour writes preserve mirrored counts. Create-only
   marker batches retain original expiry to the next millisecond. Each pass
   starts at most 200 batches of 50 within 35 seconds. Repeat after bounded
   or uncertain results. A write receipt alone never establishes parity.
4. Require a separate read-only `matched` response before verify and again
   after fresh dual writes in verify. This compares every retained minute count,
   every seven-day hash, its expiry coverage and index membership, and the
   current complete public domain projection at its original query cutoff.
   Check backlog and worker receipts again. Restart verification on any return
   to PostgreSQL-only writes. Remove the temporary setting before Azure-only
   deployment and discard the token. The endpoint rejects deployment URLs, previews, expired
   credentials and writes outside mirror. It cannot reconcile a reverse migration.

Run `pnpm --filter status test:azure` for disposable Azurite, PostgreSQL and
Redis integration checks. They use local credentials and no provider endpoints.
The route fixture bypasses Next caching and counts application pool acquisitions
across pressure, lost ACKs, public polling, retention and repeated checkpoints.
The Azure-stage domain reader has no payload or system-table grants.

For [#5105](https://github.com/gredice/gredice/issues/5105), compare settled,
traffic-matched 72-hour windows after the last dual writer. Record SQL counts,
primary suspension, Neon CU-hours and transfer, Vercel invocations, Azure
operations, Redis commands, backlog, 503s, retries and freshness. The December
12–14 UTC project baseline of 17.90 CU-hours and about 33 minutes suspended
includes other workloads and probes. A reduction in Status queries alone
cannot establish autosuspend or billing savings.
