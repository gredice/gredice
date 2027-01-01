# Gredice Status

Public status page for Gredice services. The page and JSON feed share one server-side Azure Table Storage reader. The live feed is independent.

The status page and `/api/status` require all six observations for an all-operational summary. Missing, invalid, future or older-than-45-minute observations are unknown. This allows 15 minutes of delay on a 30-minute schedule. The page timestamp is the newest actual observation, or an empty string in the feed if there is none.

Status reads live activity from Azure Table Storage and a Redis buffer.
The API dispatcher supplies the [domain snapshot](#domain-publication).
Status schedules only probes, flush, pressure and retention. It has no
PostgreSQL connection.

## Runtime environment

```bash
STATUS_AZURE_TENANT_ID=
STATUS_AZURE_READER_ID=
STATUS_AZURE_WRITER_ID=
STATUS_LIVE_AZURE_READER_ID=
STATUS_LIVE_AZURE_WRITER_ID=
STATUS_LIVE_AZURE_CHECKPOINT_ID=
STATUS_DOMAIN_SECRET=
GREDICE_LIVE_VERCEL_DRAIN_SECRET=
GREDICE_LIVE_GITHUB_WEBHOOK_SECRET=
GREDICE_LIVE_BUFFER_REST_API_URL=
GREDICE_LIVE_BUFFER_REST_API_TOKEN=
GREDICE_LIVE_BUFFER_PREFIX=status-live
CRON_SECRET=
```

The public feed maps allowlisted Gredice, Vercel, and
GitHub event types to privacy-safe Croatian descriptions. It never reads domain
event payloads or aggregate identifiers, and it never stores or renders Vercel
log text, request paths, hostnames, commit messages, branch names, repository
metadata, or actor details.

Vercel log batches and GitHub webhook
deliveries are reduced to allowlisted source/type/minute/count pulses before
storage. Redis and Azure deduplicate hashed delivery IDs. Raw bodies are discarded
after HMAC verification. `GREDICE_LIVE_VERCEL_DRAIN_SECRET` verifies
`x-vercel-signature` with HMAC-SHA1, and
`GREDICE_LIVE_GITHUB_WEBHOOK_SECRET` verifies `x-hub-signature-256` with
HMAC-SHA256.

The feed polls every 30 seconds and only includes the previous three hours. A
short playback queue softens bursts, then becomes genuinely quiet until another
event arrives.

Production integrations use the following endpoints.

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

### Verification

Use the [schedule commands](../../docs/cron-cadences.md#vercel-schedules)
for `status-probes`. Match execution receipts to the six partitions and
`heartbeat` at two consecutive half hours without using the page to trigger
work. Compare `/api/status` and the page to those rows. The last observation,
status and recent history must match even if there is a failed check. Missing
or stale checks stay unknown. The [independent Azure alerts](../../infra/README.md#availability-alerts)
cover service failure, recovery and a stopped runner.

During a storage outage the page should stay unknown. Preserve the table,
observer and alert rules. Check the production schedule, identity grants
and next complete interval. Never backfill missed checks as successes.

### Monitored responses

The five roots must return 200. The Admin path must return 401 without authentication.

- `https://www.gredice.com/`
- `https://vrt.gredice.com/`
- `https://farma.gredice.com/`
- `https://app.gredice.com/admin` (401 without credentials)
- `https://storybook.dev.gredice.com/`
- `https://api.gredice.com/`

## Buffered ingestion

Signed ingestion writes to a persistent Upstash Redis buffer. Missing
configuration, a full or aged queue, or a failed write returns 503 so the
source can retry.

Use the existing Gredice Silo capacity with the status-specific
`GREDICE_LIVE_BUFFER_REST_API_URL/TOKEN` environment names and the default
`status-live:production:v1` prefix. Do not share the Plants Silo credentials,
change provider eviction settings, or flush Redis globally. Preview keys include
the deployment URL and environment, so previews cannot acknowledge production
work. Configure production secrets only in production.

Use durable storage with eviction disabled. Check available capacity
before raising admission limits.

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
An authorized manual call to `/api/live/flush` always attempts a flush.
A fast burst can still fill the buffer between checks. New deliveries then get
503 and can retry when a worker frees space.

Each worker reads up to 50 oldest deliveries per batch, starts no more than 40
batches (2,000 records) and checks its 40-second time budget before each batch.
Empty or leased queues return before exchanging an Azure token. A 60-second
lease coordinates workers. Acknowledge only after Azure commits the batch.
The worker loads the ordered payloads in one Redis hash read. A missing
payload fails the whole read. After checking lease ownership, the acknowledgement
refreshes each replay marker before removing the batch from the pending hash
and sorted set. If a marker write fails, the whole batch remains available for
retry and Azure deduplicates the committed deliveries.

Buffered admission also updates Redis counts for recent allowlisted type/minute
buckets. Separate seven-day delivery markers prevent a retry from adding the
same pulse to the public view after a successful flush. The ACK refreshes the
marker for seven days. Vercel intake checks both forms of the signature,
with and without the optional `sha1=` prefix. Redis and Azure use the same
bucket identities. At most four UTC hour hashes cover the rolling three-hour
feed. Each hash expires once its newest minute is outside the feed.

The public page and JSON feed combine the current domain snapshot, Azure
system activity and recent Redis buckets. The two independent caches refresh
every 30 seconds. The feed deduplicates system events by public bucket ID,
keeps the newest 384, and filters out future and expired events on each read.
During provider outages, the feed serves surviving sources or reports unavailable.

## Azure tables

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
response or failed ACK leaves the immutable delivery retryable. Keep the
queue intact during recovery.

Hourly retention deletes up to 48 fully expired hour rows and 200 expired
batch indexes (at most 10,000 delivery markers) per pass. The oldest partial
hour is kept until its last minute expires. Each seven-day index and its
markers are removed together. Investigate `bounded: true` and repeat the
authenticated run if cleanup falls behind. Neither retention nor flushing
touches the transactional `events` table.

### Domain publication

Migration `0101_live_domain_outbox` records a marker in the business transaction
for inserts, deletes and changes to type, ID or creation time touching the 50
domain types. It seeds the initial projection and schedules future timestamps.
An event from `createEvent` is dated after its transaction began, so it adds a
second marker for that time. One run normally picks up both.
The trigger covers old deployments, direct bulk writes and account cleanup. No
event data or business identifiers enter the queue. Change the SQL allowlist
and shared catalog together. PostgreSQL owns business history.

Storage writers signal the existing API minute dispatcher after commit.
The UTC hourly recovery preflight checks the earliest pending marker, covering
old writers and missing hints. An idle healthy minute only checks Redis.
Missing Redis follows dispatcher fail-open recovery. A due batch selects up
to 4,096 visible markers before ranking the entire three-hour window by time
and ID, newest 96 per category. Deletion or correction can reveal older rows.
A transaction advisory lock orders snapshot versions from the outbox sequence.
It is released before HTTP. Only markers selected by ID are acknowledged after
the exact successful receipt, even if an earlier insert commits late.

Set the same independent 32-byte random hex `STATUS_DOMAIN_SECRET` on API
and Status as a production-only sensitive variable. The API signs the public
projection for `POST /api/live/domain`. Status checks
the production host, HMAC, age, allowed fields, types and bounds. The checkpoint
identity replaces one `domain/published` row in LiveDomainActivity under ETag.
Older versions cannot overwrite it. A timeout, collision or lost ACK leaves
work for another minute. Retry uses a fresh version and current projection.
A complete empty row is valid. Readers discard expired events even when no
changes arrive for hours.

## Validation

Run `pnpm --filter status test:node` for focused checks. With Docker available,
run `pnpm --filter status test:buffer` and `pnpm --filter status test:azure`
for disposable Redis and Azurite fixtures. These exercise signed ingestion,
lost acknowledgements, retention, version fencing and rolling expiration.

Verify the production alias, the four active schedules and their execution
receipts. Check `/live` and `/api/live` for all three connected sources.
For domain delays check the API work dispatcher, its Redis hint and pending
outbox markers. Leave the business history, queue and sequence intact.
