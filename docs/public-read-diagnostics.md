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

Run `pnpm --filter @gredice/storage test:node publicReadDiagnostics.node.spec.ts`
with a disposable test database and local Redis binaries.
