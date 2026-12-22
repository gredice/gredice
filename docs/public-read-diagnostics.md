# Public read diagnostics

Filter existing production runtime logs for `storage.publicRead`. Each line
contains a JSON object grouped by projection family and cache outcome. For
example, `"news.cold":{"reads":8,"withQueries":2,"completedQueries":3}` means
eight cold lookups, two callbacks with observed database work and three
successful query executions between them. The other six have **unverified**
database use. A blob, another cache, an early return or a skipped warmup can
all satisfy a callback without SQL.

| Outcome | Lookup |
| --- | --- |
| `hit` | Both witnesses accepted the decoded payload. |
| `cold` | Both witnesses were current and the payload had no version. |
| `stale` | The stored primary or secondary revision differed. |
| `paused` | Both witnesses reported a pause. |
| `unavailable` | Missing configuration, a pending write, inconsistent or unreachable witnesses, or an invalid payload forced a fallback. |
| `bypass` | The dependencies or TTL did not qualify for caching. |

To prioritize remaining Neon work, sum `completedQueries` by family and
outcome across the same apps and comparable time windows. Only successful
Drizzle `execute` calls through shared storage observed before a loader settles
count. Nested loaders own their own queries. Failed statements, direct driver
calls, detached work that finishes later and reads outside `publicReadCached`
are outside this count. A failed loader can still have successful queries.

The [collector](../packages/storage/src/cache/publicReadDiagnostics.ts) keeps
only fixed categories and counters. Each production module instance emits at
most two summaries per minute, reserving capacity for a read with observed
SQL. Hits can trigger a summary only after 100 pending lookups. Summaries
clear their counters and require no timer, extra requests or configuration.
Idle or retired instances can leave unreported counts. The log timestamp
marks the flush, and a summary can span requests. These samples cannot
establish wakeups, compute hours or savings.

## Directory reads

Group the `directoryList`, `directoryPage`, `directoryDetail`, `directorySearch`,
`directoryTargets`, `directoryLanding`, `directoryVisuals` and remaining
`directory` buckets when comparing with earlier totals. The `signals` field
uses the scope and miss labels below. Directory history has its own limit of
512 fingerprints. Only a confirmed Redis fill supplies a local expiry estimate.
A hit checks no extra TTL and never extends that deadline. Expiry, eviction,
a first request on another instance and an interrupted fill can look alike.

The `fills` counts describe what happened after a miss. `stored` means Redis
acknowledged the fill. `raced` means it was refused, for example after an
intervening write. `failed` covers encoding or Redis errors. `local` means a
reviewed compressed catalogue exceeded the Redis limit and was retained only
in this process. `overflow` means neither location retained it. Null or skipped
loads and exceptions can leave misses without a fill count.

## Profile and leaderboard invalidations

On stale profile and leaderboard reads, `changes` counts each differing table
once, plus `epoch` for a cache generation change. A scoped user or preview
change uses the physical table name. Several fields can change on one miss,
so these counts can exceed the number of reads. The primary Lua probe
returns a compact difference mask in place of its stale marker. Only when
the primary version matches can the application compare the stored and live
secondary versions. Missing metadata can leave the reason unknown. Cold
leaderboard reads use the `cold` signal without retaining lookup history.

## On-demand profile misses

`profile.cold` and `profile.stale` include a `signals` breakdown. Each lookup
contributes to one signal and to its parent row. For example, two
`completedQueries` under `profile.cold.signals["shared.oneDayCurrent"]`
already count toward `profile.cold.completedQueries`. Sum one level at a time.
Fallbacks, hits and the separate contribution label batch keep their original
counters.

The prefix describes how the [cache](../packages/storage/src/cache/publicReadCache.ts)
actually selected the payload key. `shared` covers reviewed production keys
across builds, including the current v3 profile. `deployment` includes the
deployment ID or commit in the key. `instance` uses a module-local identity
when build metadata is missing and the key cannot be shared. A scoped miss
alone cannot prove that a different deployment had a usable copy.

| Signal | Evidence and limits |
| --- | --- |
| `oneDayCurrent` | On a cold shared seven-day lookup, the previous one-day key has a data field and matches both current revisions. This is evidence of the TTL key transition. The old data is never fetched, decoded, served or renewed. |
| `firstSeen` | A cold lookup was this module's first observation of this payload fingerprint among hits and misses. Earlier reads on other instances, eviction, and expiry before observation are indistinguishable. |
| `ttlElapsed` | The key was cold after a locally observed deadline. Redis may also have evicted, replaced or deleted it in the meantime. |
| `primaryChanged` | The stored primary revision differed. The probe stops there, so the secondary revision may also have changed. |
| `witnessChanged` | The primary revision matched and the stored secondary revision differed. Either revision mismatch invalidates the payload. It cannot identify a particular write. |
| `unknown` | No stronger signal, e.g. early disappearance, a repeat after no fill, history at capacity or missing witness metadata on a stale entry. |

The one-day comparison takes precedence over local history. Once that key
is gone, its past existence cannot be reconstructed. A missing payload
alone never establishes a first-ever request, expiry or invalidation.

Each production module keeps at most 512 SHA-256 fingerprints of complete
profile payload keys with optional deadlines in memory. New fingerprints
beyond that limit get no local history. Restarts clear the history. A
successful fill acknowledgement starts a deadline from the fixed TTL.
A hit uses the remaining Redis `PTTL` at the probe. Both estimates use the
local response time and can drift with network latency, concurrent reads
and clock changes. A miss consumes its previous deadline, even when the
loader fails or returns no data.

Metadata checks run inside the existing primary probe. Both witnesses still
gate hits. Diagnostics add no SQL, Redis round trips, stored Redis fields or
scheduled work. Logs omit fingerprints, keys, IDs, revisions and TTL values.

Run `pnpm --filter @gredice/storage test:node publicReadDiagnostics.node.spec.ts publicProfileDiagnostics.node.spec.ts`
with a disposable test database and local Redis binaries.
