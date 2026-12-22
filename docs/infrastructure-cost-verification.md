# Infrastructure cost verification

Epic [#5089](https://github.com/gredice/gredice/issues/5089) delivered the eight
implementation areas in PRs #5091–#5098 and the Status capacity follow-up #5101.
Budget acceptance requires matched production evidence. This runbook makes that
evidence reproducible; passing local checks does not establish monthly savings.

## Billing and rollout readback on 2 October 2026

Read-only Vercel Marketplace configuration reports the Neon **Launch** plan,
`launch_v3`, with advertised compute at **$0.106/CU-hour** and storage at
**$0.35/GB-month**. The billing snapshot at `2026-10-02T10:27:10Z` reports the
October period starting `2026-10-01T00:00:00Z`: **17.326 CU-hours / $1.84**,
classified as **Compute**, with line-item price `0.106198776`. The snapshot
contains no egress line item. This is a current provider snapshot, not the final
monthly invoice or evidence that storage/history/transfer are free.

The authenticated Neon API subsequently confirmed one organization with one
storage project in `aws-eu-central-1`; a second inventory page was empty. The
main endpoint uses **0.25–8 CU autoscaling**, **300-second autosuspend**, and was
active at readback. Its recorded start was 10 September 02:00:41 UTC, with last
activity 2 October 11:03:36 UTC. There is one ready main branch and six archived
preview branches, with seven read-write endpoints (six idle) and no replicas.
PITR is **86,400 seconds (one day)**. The root logical/synthetic size is
**231,727,104 bytes**. Preview suspend setting zero means provider default;
it must not be interpreted as disabled autosuspend.

Neon's V2 hourly consumption history gives **36.9402778 CU-hours** and
**13.860766875 GB public transfer** for the complete baseline. Compute alone
would cost **$3.9156694** at the advertised rate. The transition day records
**12.3238889 CU-hours / 5.639840761 GB**. The first four complete post-cutover
hours (2 October 07:00–11:00 UTC) record **2.0 CU-hours / 0.113884969 GB**;
branch attribution assigns all of that compute/transfer to main. The short
window's compute-only linear pace is **$38.16 per 30 days**, so it does not
establish the €5 goal. It requires remaining wakeup/compute attribution, not a
claim that transfer reduction achieved the budget.

Storage/history metric unit normalization, archived-branch billable allowances,
included transfer and final all-resource invoice reconciliation remain open.
Raw storage/history metrics are retained locally: observed normalized values
must be reconciled with the provider's byte-hour documentation before costing.
Split metric records for the same hour count as one coverage hour; the baseline
has 72 unique hours. Keep compute distinct from transfer and confirm every
billable resource rather than only the production connection.

The serving API alias resolved to READY deployment
`dpl_Gxav5HvJqqJtaWpGkGXdjJKXS6B3`, merge SHA
`c463a6e52c3f93f090ba28f2f2564dc660e6cd96`, ready at
`2026-10-02T05:56:15.809Z`, with 19 cron definitions. Its alias assignment was
`2026-10-02T05:56:16.087Z`. Between 05:57 and 10:30 UTC, Vercel's dispatcher
request-path query returned 274 records: 273 HTTP 200 and one HTTP 401. The
same production window returned no warning/error records. These request
aggregates do not prove queue completion, Redis-only execution or provider
delivery latency; inspect worker attribution and durable outcomes separately.

A bounded read-only snapshot at 11:14:04 UTC found zero queued/retrying/running
automation runs, zero queued/sending checkout/order-confirmation email rows,
and zero queued/scheduled social posts. At 11:11:36 UTC, Status Redis held 14
records with an oldest receipt 54 seconds old; the five dispatcher hints had
null due times and recent acknowledgements. These aggregate snapshots contain
no customer payloads and do not establish historical throughput, notification
delivery or authoritative emptiness for other queues.

The complete pre-change billing window, 28 September 07:00–1 October 07:00 UTC,
reproduces **$2.6621856** Vercel infrastructure EffectiveCost, about
**$26.62 per 30 days** at a linear pace. BilledCost was **$1.8615943** after
the provider's credit treatment. Subscription licenses are separate. The
transition day, 1 October 07:00–2 October 07:00 UTC, cost **$2.5838988**,
including **17.118 GB / $0.8559084** Blob transfer, **$0.5744594** active CPU
and **$0.5743404** Observability events. It straddles implementation rollout
and cannot establish post-change savings. Attribute that traffic before
selecting another optimization.

The earliest complete three-day provider billing window after cutover is
**2 October 07:00–5 October 07:00 UTC**, or **2 October 09:00–5 October 09:00
Europe/Zagreb**, subject to billing export settlement. Record any later code or
configuration changes and choose a new stable measurement window if necessary.
Do not join partial billing days or extrapolate a few quiet hours as the required
72-hour evidence.

## Public API read costs

After hourly temporary-account cleanup, the API checks the versioned public
garden ID index, cards and active-plant counts independently of the homepage
featured list. Only a confirmed miss with both witnesses current loads that
projection. Hits retain their expiry. Above 512 public gardens the warmup stops
at the ID check. Cards over 480 KiB skip count hydration. Warmup failures leave
cleanup successful. Validate with `publicGardenCache.node.spec.ts` and the API
unit test `lib/cron/publicGardenWarmup.node.spec.ts`.

When the versioned cache is paused, the public garden list reuses the
featured-garden active-plant-count cache
(45-minute TTL with jitter and the existing lifecycle invalidations). Only
compact ID/count pairs are cached. Publication/deletion, member profiles and
preview metadata are read from current rows; a stale count cache cannot restore
an unpublished garden. Warm list reads do not hydrate field event histories.

Outlet list/detail routes check current availability before loading the formatted
plant-sort catalogue. Empty lists and missing, expired or sold-out details skip
that catalogue work. Availability responses retain zero-age cache headers;
reservation and checkout validation remain unchanged.

Validate these paths with the featured-public-garden storage suites and
`apps/api/lib/outlet/outletRoutes.node.spec.ts`. Compare matched billing windows
after deployment; fewer hydrated rows are not proof of lower Neon CU-hours.

### Public plant statistics

After hourly account cleanup, the content warmer checks `statistics:plants:v1`
before News. When both Redis witnesses are current and the entry is missing or
stale, the warmer runs one aggregate query under the shared 60-second lease
and eight-second admission budget. New entries expire at the last UTC hour
boundary within 24 hours. For example, a fill at 23:50 UTC expires at 23:00 UTC
the next day, when maintenance can refill it. The cache key still uses the
full day and hits keep their expiry. Writes to `entities`, `entity_types` or
plant placements invalidate the counts immediately.

If either witness is unavailable or a write is pending, maintenance skips the
query and the public route can still read live counts. A failed aggregate leaves
the entry cold and allows the remaining warmers to run. Check query counts with
`pnpm --filter @gredice/storage test:node publicPlantStatisticsWarmup.node.spec.ts publicContentWarmup.node.spec.ts`
using disposable PostgreSQL and local Redis binaries.

### Activating the versioned public read cache

The public read cache shares selected anonymous projections for up to 24 hours
by default. Only [on-demand profile data](#on-demand-profile-data) opts into
a seven-day maximum.
A warm response checks the current revisions and pending writes independently
in the Gredice and Plants Redis stores. Only Gredice Redis stores shared
payloads. One oversized published catalogue can stay in process memory
under the same two checks, as described below.
Garden unpublish, deletion, preview replacement and other relevant writes mark
at least one store before changing PostgreSQL. Readers use live data whenever a
store is unavailable, revisions differ from the stored payload, or a relevant
transaction is pending. The invalidation namespace follows the physical
database across deployments, environments and payload versions.

#### Reusing a projection across deployments

Only production builds with a Vercel marker, deployment ID or commit SHA share
reviewed entries. The [allowlist](../packages/storage/src/cache/publicReadProjections.ts)
matches both a versioned key and its exact set of tracked tables. It covers
published directory data, published CMS pages, lists and slug indexes, plant statistics,
applied contributor summaries, selected public garden projections and the public
user routes. `profile:v3:<decoded lowercase UUID>` uses `publicProfileDataTables`
for the public user, account membership, achievements, visible gardens, previews
and applied edit requests. Page references keep their original order. Only
profiles with pages read `profile-labels:v1:<sorted unique entity IDs>` for up
to six titles. This batch follows entities, entity types, attribute definitions
and values. A miss in either part reports an origin read.

The leaderboard (`users:public-leaderboard:v1`) follows users, account
memberships, accounts, achievements and edit requests. Account deletion can
cascade to memberships and achievements. The edit request's entity foreign key
uses `NO ACTION`. Edits to the catalogue, garden previews or request details
alone leave rankings current. Legacy leaderboards and v2 profiles retain the
broader `publicProfileTables` set. Its distinct fingerprint keeps the old
payload separate until expiry. Expect one initial fill for the new dependency
set. Both routes ignore viewer identity and keep HTTP `no-store`. Private
user reads bypass this cache. Bump both keys when changing
the recognized achievement keys used for scoring. Unreviewed garden scene
versions, arbitrary CMS slug lookups outside the rules below and unknown keys
stay build-specific.
Preview and local reads use separate namespaces even against the same database.
Build-specific reads without a deployment ID or SHA share only within one
module instance. All payloads include the effective TTL and sorted dependencies
in their identity. A hit never extends the original expiry.

WWW and CMS Open Graph requests share `cms:published-page:v1:<slug>` for
normalized paths of up to 200 characters under the `cms_pages` revision.
Only published, non-deleted pages whose publication time has arrived can fill
a detail entry. The slug index includes scheduled paths so a later lookup
can find the page without a write. Misses never fill a detail entry. Authorized
drafts bypass this lookup. The OG route resolves public visibility on every
request and keys cached pixels by card inputs, page update time and renderer
version. Bump `cms-og-card-v2` when changing the template, dimensions or bundled
assets. Run `pnpm --filter @gredice/storage test:node publishedCmsPageCache.node.spec.ts`
and `pnpm --filter www test:cms-pages` to check reuse and invalidation.

The paginated directory and News APIs apply the same time cutoff before
pagination. Their deployment-local cache records up to 128 distinct future
publication times and one overflow marker. Each elapsed cutoff selects a
revision-checked replacement list. After the overflow marker passes, reads go
to storage until the original entry expires or a CMS write invalidates it.

Profile v2 checks the last broad users revision and one of 4,096 hashed user
buckets on each witness. Profile v3 uses the same revision checks. Collisions
can only cause extra misses. Standalone
Drizzle updates by ID to display name or avatar advance the bucket and the
global users revision for older readers, garden owners, contributors and the
leaderboard. Recognized private activity, birthday and preference updates,
confirmed zero-row updates and confirmed rollbacks release the same pre-write
pending mark without advancing revisions. A missing completion leaves reads
live. Legacy UUID revisions, raw SQL, explicit transactions, inserts, deletes,
temporary status and unrecognized updates invalidate broadly. Keep this scope
limited to profiles that read public user fields only from the requested user.

Profile v3 also checks a separate preview bucket for the same user on each
witness. A dedicated day or night upsert or removal holds the global
`garden_previews` pending mark before reading membership. After the write,
a fresh READ COMMITTED query finds every account member of the returned
public, non-deleted garden. On commit each witness advances their buckets and
the global revision together. Cold fills recheck the same scoped revision.
The first v3 read across this change misses because the revision format changed.
Older builds, v2, garden cards and other readers still follow the global revision.

Missing or ambiguous ownership, more than 64 membership rows, a single
available witness, caller-managed transactions, raw SQL through storage and
legacy writers invalidate broadly. The database guard still rejects unfenced
SQL. Account transfers, membership, visibility and achievements keep their full
table revisions. Confirmed rollbacks and empty dedicated deletes release the
marks unchanged when both witnesses are available. An uncertain commit leaves
reads live. Run `pnpm --filter @gredice/storage test:node publicProfilePreviews.node.spec.ts`
with PostgreSQL and local Redis binaries to check member changes during an
upload, concurrent fills and fallback behavior.

#### Published directory entity pages

The entities API keys the first 100 FAQs as `directory-page:v1:["faq",101]`
and the page after ID 42 as `directory-page:v1:["faq",101,42]`. The existing
block and operation warmup uses the same first-page format. Only the
reviewed published directory types share pages. The storage limit
includes one lookahead row (2–101 in total). The optional cursor is a positive
32-bit integer. Results follow ascending entity ID and the full
`publicCatalogTables` revisions on both Redis stores. Bump the page version
for incompatible formatting, visibility or ordering changes, independently
of the full-list key. Run
`pnpm --filter @gredice/storage test:node publishedDirectoryPages.node.spec.ts`
with disposable PostgreSQL and local Redis to verify cross-build SQL counts,
invalidation and fallback.

#### Published directory entity details

The public detail route passes both the requested type and the canonical
positive 32-bit ID to storage. For example, `directory-entity:v1:["faq",42]`
can cross production builds for the same database. Only the types reviewed
for directory pages share details. Other types stay build-local. Private
reads use a separate key. Missing, deleted, unpublished and wrong-type
records never fill a detail entry.

Both Redis stores must validate all `publicCatalogTables` revisions. These
cover the FAQ's referenced category, defaults, plant relationships and
health data as well as direct edits. Bump the detail version for incompatible
formatting or visibility changes, independently of page and list versions.
Run `pnpm --filter @gredice/storage test:node publishedDirectoryDetails.node.spec.ts`
with disposable PostgreSQL and local Redis to check the five-query FAQ read,
zero SQL on the next build, revocation and live fallback. Run
`pnpm --filter api unit lib/http/directoryEntityRoute.node.spec.ts` to check
ID validation and the response type guard.

#### Published directory searches and contributor targets

Only the first page of an unfiltered v1 search for one normalized word
(`[a-z]{2,32}`) with a public limit of 1 or 20 and no custom block image
version can cross builds. The storage limit includes one lookahead row.
Publication checks also apply to linked plants, varieties and stage images
or visual keys. Search results still follow the full catalogue dependencies,
including the search index. Each HTTP request keeps its quota check and
private response headers. Contributor target indexes share only published
IDs and parent IDs for the six supported types. Contributor details are read
separately. Date-sensitive landing content and pricing rules stay build-local.

Directory payloads above 64 KiB use the existing Brotli format when smaller.
Redis still accepts at most 512 KiB. One compressed full published catalogue
over that limit and up to 1 MiB can stay in a module-local slot after a cold read. Only reviewed
shared full-list keys qualify. This slot never causes a Redis fill, stores
no live objects and expires on the original fixed TTL. Every reuse requires
the same database, projection, TTL and two current revision vectors with no
pending writes. Each reader decodes a fresh copy. Larger results continue to
read through to storage. This adds no warming job, extra key or probe.

Run `pnpm --filter @gredice/storage test:node publicDirectorySearch.node.spec.ts publicLeaderboard.node.spec.ts publicReadDiagnostics.node.spec.ts publicReadCache.node.spec.ts`
with local PostgreSQL and Redis. The deployment replay compares legacy and
current projection choices with the same scripts, a preview write and two
builds. It records loader calls, requests, JSON bytes in both directions
and Redis commands including script operations, separately for both stores.
For production measurements compare these [diagnostics](public-read-diagnostics.md)
with provider counters, matched request volumes and deployment windows.

#### On-demand profile data

Only a request for the profile itself can fill its v3 data. A successful
fill expires after seven days, so a return visit on a later day can reuse it
if both witnesses still validate every dependency. Hits never reset this
clock. The TTL is part of the key, so older builds keep separate one-day
entries. The same writes invalidate both. Contribution labels retain their
one-day limit. Neither malformed IDs nor missing profiles create payloads.

Within one API process, overlapping requests for a profile or label batch
wait up to two seconds for the first lookup. Each then checks Redis for
itself. Separate processes, slow fills, missing users, unavailable witnesses
and intervening writes can still cause multiple live reads. No profile is
loaded by a timer or a request for another resource.

Run `pnpm --filter @gredice/storage test:node ../../apps/api/lib/users/publicProfileOnDemand.storage.node.spec.ts`
with Docker and local Redis binaries. The test counts prepared SQL statements
in the real handler and advances expiry by reducing the remaining Redis TTL.
For a profile without applied edits, a cold read takes two statements. The
first selects the earliest membership, public user fields, achievements and
applied edit count. The second selects only visible gardens and previews.
Applied edits add a page query and, on a separate label miss, a title lookup.

#### Reviewing a shared projection

1. Keep calling `publicReadCached(key, read, tables, ttlSeconds, whilePaused)`.
   Before adding a key, review the anonymous result, publication filters,
   membership and revocation rules, and every contributing table, cascade and
   event family. Exclude request-specific or secret data. Include every input
   in the key. Register the exact key or an anchored match for its version and
   parameters under `sharedProjections`. A `:v1` suffix alone grants no reuse.
2. Bump the caller key and its allowlist match together (for example
   `cms:published-slugs:v1` to `cms:published-slugs:v2`) whenever either build
   could misinterpret the other's fields, dates, ordering, filters, visibility,
   derived values or empty/overflow markers. For directory and CMS list keys
   update the corresponding `cacheKeys` helper. A dependency change also needs
   a fresh review. Different sets cannot share an entry.
3. For incompatible envelope, serialization, compression or Redis layout changes,
   increment `payloadFormat` in [publicReadCache.ts](../packages/storage/src/cache/publicReadCache.ts)
   and update codec tests. Never recycle a version. Leave the database control
   key and both write fences intact. Legacy SHA keys and different payload
   formats expire independently. The first read of a new format is cold.
4. A rollback to a compatible writer can reuse its own version only while both
   witnesses still validate it. A version bump cannot fix unsafe logic in an
   older running reader. Retire that reader before tightening visibility, and
   follow the pause procedure below for incompatible writers or bulk SQL.

Run `pnpm --filter @gredice/storage test:node publicReadCacheDeployments.node.spec.ts publicReadCache.node.spec.ts`
with disposable PostgreSQL and local `redis-server` and `redis-cli`. The first
suite exercises key isolation with mocks. Check that the second ran without
skips, reported `originReadsAcrossTwoBuilds: 1` and asserted zero prepared
queries on warm cross-build sitemap and CMS list reads. These checks verify
avoided reads in fixtures. Measure production impact separately.

#### Activation and recovery

Use a trusted environment with the target `POSTGRES_URL`, `GREDICE_SILO_KV_REST_API_URL`,
`GREDICE_SILO_KV_REST_API_TOKEN`, `PLANTS_SILO_KV_REST_API_URL` and
`PLANTS_SILO_KV_REST_API_TOKEN`. Supply write-capable tokens for two independent
stores. Deploy the current writer code before enabling. The PostgreSQL role
used for activation must be able to install triggers on the tracked tables.
Old deployments that submit writes affecting a cached response receive a database
error while active. Other tables and recognized unrelated delivery events keep
their usual write path.

```bash
pnpm --filter @gredice/storage public-cache status
pnpm --filter @gredice/storage public-cache enable
pnpm --filter @gredice/storage public-cache status
```

Expect `enabled: true`, `writerProtection: true` and two `reachable: true`,
`current: true` witnesses. `pendingWriters` counts open marks by table or event
family. Both reads and writes work through one unavailable store by falling back
to live reads and fencing through the other. When both stores are unreachable,
PostgreSQL rejects cache-relevant writes while protection is active. Retrying
`enable` installs a fresh epoch across both stores. An activation that stops
after the database commit can leave `writerProtection: true` with `enabled: false`.
Each store stages write permission before this commit, so ordinary writes can still
proceed through either store. `canFenceCurrent` shows which store can protect
the active epoch. Retry `enable` when both stores are reachable, or `pause`
through one reachable store to restore the previous behavior. The management lock is nonblocking. If a
writer or maintenance operation holds it, retry after that transaction finishes.

Pause before a planned bulk SQL operation on tracked data, restore, or rollback
to a release that predates the writer guard. Verify `enabled: false` and
`writerProtection: false` before proceeding. After the operation finishes, enable
the cache with the current writer code. Uncertainty about a commit can leave a
pending mark. Associated projections read live until recovery. After pausing,
verify that the in-flight writers have completed and both witnesses are reachable
and have `hasEpoch: false` (repeat `pause` to reach a recovered store).
Then clear the marks and obtain a fresh epoch.

```bash
pnpm --filter @gredice/storage public-cache pause
pnpm --filter @gredice/storage public-cache status
pnpm --filter @gredice/storage public-cache recover --writers-drained
pnpm --filter @gredice/storage public-cache enable
```

Compare matched provider billing windows after activation. Count both Redis
probes per warm read along with Neon CU-hours and Vercel function execution.

### Public delivery calendar

After hourly cleanup has used PostgreSQL, public content maintenance checks
one calendar entry for `/dostava/termini`. The page and maintenance use the
same rolling 30 × 24 hours, covering 31 UTC dates even across daylight saving
changes. The entry includes scheduled, closed and archived slots for all
locations and both modes. Its key changes at UTC midnight.

The calendar shares the content warmup's eight-second admission budget and
60-second lease. Only a confirmed miss with both Redis witnesses current can
start a slot query. Hits keep their expiry. If warming fails or skips the
entry, the next request can still load it normally.

Production builds can reuse `delivery-slots:v1` for date ranges of up to
32 days. The key records the first UTC day, the number of whole days covering
both endpoints (up to 33), mode, location and requested statuses. Only the
public combinations of scheduled slots with optional closed and archived
slots qualify. Wider and open-ended pages stay build-specific. Each page
applies its exact bounds and the PostgreSQL microsecond timestamp and ID
cursor to the cached rows. Booking still checks the current slot in PostgreSQL.

Both `time_slots` and `pickup_locations` fence this payload. The close and
archive jobs probe for one eligible row before issuing a fenced update with
the same predicate. This avoids advancing revisions on idle runs. A concurrent
change after a positive probe can still cause a conservative invalidation.

Run `pnpm --filter @gredice/storage test:node deliveryCalendarWarmup.node.spec.ts deliveryCalendarCache.node.spec.ts publicContentWarmup.node.spec.ts timeSlotAutomation.node.spec.ts publicReadCacheDeployments.node.spec.ts publicReadCache.node.spec.ts`
with disposable PostgreSQL and local Redis. Check for zero calendar queries
on warm reads across production builds and after idle close runs, then a
refill after a real close or location edit.

## CI infrastructure isolation

Routine Next.js builds and test shards run through
`scripts/ci-isolated-tests.sh` on Ubuntu 24.04. Dependency/browser installation
happens first. The wrapper creates a Linux network namespace with loopback and
a dummy link without a peer or gateway. The dummy link preserves Chromium's
online/offline behavior without providing an external route. Subprocesses,
Chromium, native clients, redirects and raw IP connections
cannot reach production, previews or other external services. The Actions runner
and artifact/cache actions remain outside the test namespace. A CI check verifies
that external TCP is unreachable with the JavaScript preload removed.
Storage, game, JS, email and guard unit-test jobs use the same namespace boundary.

CI does not pull Vercel environments, inherit project secrets or use Turbo remote
caching. Storage uses a disposable PostgreSQL instance inside the namespace with
explicit UTF-8 encoding and a deterministic `C.UTF-8` locale. Setup validates the
encoding, and a bounded checked-in public catalogue fixture supplies content.
Production-style news tests use
synthetic local CMS pages. API/news rewrites point to loopback, featured gardens
use the existing fixture, and Google Fonts use system-font CSS fixtures. Blob/CDN
images and Open Graph emoji fetches receive local fixtures; checked-in game assets
are served from disk. New tests
must supply local fixtures/services rather than adding an external allowlist.

The fixture modes, database environment and fixture inputs participate in Turbo
cache keys. Next build caches use a separate isolation prefix. Fixture artifacts
must never become production deployment output.

### Blob fixtures

Routine GitHub Actions Next.js build/test jobs enable
`GREDICE_CI_BLOB_FIXTURES=1` and preload
`scripts/ci-blob-network-guard.mjs` through `NODE_OPTIONS`. Node image reads from
any Vercel Blob tenant receive the checked-in plant placeholder. Writes and
non-image reads require an explicit local fixture. DNS lookups for Blob hosts
are blocked as a backstop for redirects and clients that bypass global `fetch`.

Chromium regression configs also block Blob host resolution in this mode. WWW
route and component tests use context-wide image fixtures, including extra
pages; manually created contexts must call `installBlobImageFixtures`. Service
workers are disabled in these fixtures so they cannot bypass interception.
Unexpected non-image Blob requests fail with a fixture instruction.
Browser asset replacement is enabled only by the explicit CI fixture flags;
deliberate live-asset QA with those flags unset keeps real asset behavior.

This protects routine CI from repeatedly downloading the production photos. It
does not measure their visual content or prove a production asset is reachable.
Keep any deliberate live-asset verification bounded and separate from routine
CI. Local servers and production builds do not enable the preload. Turbo hashes
the fixture mode separately and tracks the guard/placeholder inputs so fixture
build output cannot be reused for a production build.

Run the guard checks without building the app or accessing production storage:

```bash
pnpm --filter www run test:blob-guard
```

Existing CI concurrency cancels superseded runs; keep that protection and batch
related pushes. Keep sitemap/accessibility checks over the local fixture
catalogue and route-family unit coverage. Attribute transfer again after the
guard is merged before claiming billed
savings. Vercel usage alerts are a secondary signal, not the CI egress guard.

## Repeatable Vercel report

Export the full team's newline-delimited charge data from the official
[FOCUS billing charges endpoint](https://vercel.com/docs/rest-api/billing/list-focus-billing-charges).
It provides one-day granularity. Keep the authenticated export local and ensure
it contains every project, SKU, region and the entire response. The report has
no network access and accepts an existing export:

```bash
node scripts/infrastructure-cost-report.mjs \
  --input /tmp/charges.ndjson \
  --from 2026-10-02T07:00:00Z \
  --until 2026-10-05T07:00:00Z \
  --cutover 2026-10-02T05:56:16.087Z \
  --baseline-from 2026-09-28T07:00:00Z \
  --baseline-until 2026-10-01T07:00:00Z
```

It groups metered consumption by project, stable SKU and unit, keeps unattributed
spend, separates `Subscription Licenses`, and reports EffectiveCost and
BilledCost separately. It rejects future windows, missing or overlapping
periods, partial provider periods, mixed currency and unsupported charge
categories/providers. Null consumption stays unavailable rather than becoming
zero. A covered 72-hour post-rollout window is only a time/coverage gate; it
does not prove completeness, comparable traffic, database savings or correctness.
The forecast flags compare the linear infrastructure pace with $15 headroom
and $20 included usage; both need provider allowance verification and traffic
context. Subscriptions, Neon and Silo charges are outside those flags.

Run the pure report regression with:

```bash
pnpm --filter api run test:infrastructure-cost-report
```

## Database budget and operational acceptance

Use the account's actual rates and an explicit dated USD-to-EUR conversion.
For a 30-day forecast, compute cost is `observed CU-hours / observed days *
30 * account rate`; add storage, history, branch allowances/overages, transfer,
all other resources and invoice taxes/fees before comparing with €5. A 0.25-CU
endpoint active for all 720 hours would use 180 CU-hours, costing $19.08 in
compute at the advertised rate alone. This is a sizing example; measured
endpoint activity, autoscaling and all resources determine the total. Do not compare
USD totals directly with the euro target or a transfer quantity with a compute
charge.

Pair each cost window with these measurements:

- Neon active CU-hours, transfer and statement read/write evidence, using
  provider counters rather than additional frequent database polling.
- [Due-work attribution](./cron-cadences.md#optional-dispatcher-attribution):
  idle skips, recovery scans, signal failures/races and signal-to-worker-start
  delay. Also record actual enqueue-to-provider completion from durable
  outboxes; the signal timestamp is only a scheduling proxy.
- Scheduled invocation counts, cache hits/misses and payloads, and real
  traffic/build/deployment activity. Separate middleware and function records.
- Status nonempty flush sizes, oldest queue age, duplicate/retry behavior and
  retention; hourly notification and daily Blob claimed/deleted/backlog counts
  and capacity warnings. Empty snapshots cannot prove burst capacity.
- [Admin navigation and idle measurement](./admin-request-attribution.md),
  followed by authenticated post-mutation freshness and an active automation
  session. Fixture tests and signed-out checks have separate evidentiary limits.
- Checkout ordering/idempotency and delivery provider outcomes; two-minute
  read-time location expiry, hourly physical retention, public visibility
  invalidation and scheduled News/social publishing/retry outcomes.

Keep attribution flags bounded and disable them after capture. Include their
overhead and all Silo/provider costs. If the combined measured budget exceeds
the targets, name the remaining SKU/project/wakeup source and propose a bounded
change. Retain unresolved billing/configuration or authenticated acceptance
explicitly; the report must never turn unknown metrics into a passed budget.


## Anonymous garden scenes

`GET /api/gardens/:id/public` checks the current public card before every
scene lookup and sends `Cache-Control: no-store`. The card owns membership,
public profiles, achievements, previews and likes. Removing a member refreshes
the card even if the scene stays warm. Hidden or deleted gardens return 404
before the scene lookup. A fill checks publication again in PostgreSQL.

Only `garden:public-scene:v3:<id>` with a canonical decimal ID from 1 through
2147483647 can cross production builds. Both Redis witnesses must validate the
same nine dependencies used at fill time. Gardens, accounts and farms cover
visibility, ownership and coordinates. Stacks, blocks, beds and fields supply
placement, validity and task targets. Operations and `events:garden` cover
acceptance, assignment status, schedules, corrections, completion, abandonment,
weed state and field history. The operation reader may load assignee profiles,
but the scene derives assignment status from events. A planting reference comes
from the operation row. The public route never loads the private planting view.

V3 excludes cart items, purchase amounts, staff identities, weed notes and
task evidence. V2 payloads expire separately. Bump both the route and the
allowlist version for incompatible changes to these projections or their
derived values. Private routes retain their own responses.

Run `pnpm --filter @gredice/storage test:node ../../apps/api/lib/garden/publicGardenSceneCache.storage.node.spec.ts`
with disposable PostgreSQL and local Redis binaries. With a warm card and one
planned task, the route prepares eight SQL statements on the first build and
zero on the next for identical JSON. The test also exercises edits, visibility
revocation and live fallback when either witness is unavailable.

## Garden operation scene reads

Garden detail/preview reads and the garden operations endpoint use
`getAppliedRaisedBedOperationSummariesForGarden`. It returns the eight scene
fields and reuses canonical operation replay, but fetches only status/date event
types. Ordinary event payloads contain only the scheduled date; admin corrections
retain their complete payload for schema validation. Evidence, assignments and
assigned-user enrichment are omitted. Full operation history readers retain their
existing behavior. There is no persisted snapshot or new cross-request cache.

A bounded read-only production sample on 2026-10-04 compared the same 1,228
applied operations in a large garden. Event rows fell from 5,913 to 3,869 and
`row_to_json` payload bytes from 1,321,596 to 545,359 (58.7% less). Warm database
execution including selection was 21.3 ms for full history and 24.9 ms for the
compact read, with identical shared-buffer hits. These are a single query-plan
sample and serialized row sizes, not measured network billing or end-to-end p95.

Compare matched post-deployment traffic for garden detail/operations requests:
Neon transfer and compute, Vercel function CPU/duration, error rate, and p95.
Confirm correction, rescheduling, edited/deleted events and cross-account access
still behave as expected. Persistent snapshots need a separate writer/concurrency
migration; this read optimization keeps immediate event replay semantics.
