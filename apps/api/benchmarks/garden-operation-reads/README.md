# Garden operation summary benchmark

Run from the repository root with the workspace dependencies installed, Go on
`PATH`, and Docker or a local PostgreSQL test server available.

```sh
bash apps/api/benchmarks/garden-operation-reads/run.sh 30
```

The runner creates and migrates a disposable PostgreSQL database through the
storage test harness. It seeds a 48-operation garden and an event-heavy
1,800-operation garden with rescheduling, repeated completion, timestamp ties,
nullable field targets, and deleted operations. It compares ordered, wire-format
summaries with the TypeScript repository on every run. The fixtures also verify
account scope and the fallback for admin corrections and legacy schedule dates.

Each percentile covers warm sequential reads in an alternating order. Direct
Go and TypeScript times include SQL and projection. The local pipe time also
includes the Go benchmark adapter's JSON transfer. Pass `--explain` to print
PostgreSQL's analyzed plan once for the event-heavy Go read.

To include the real Next.js HTTP handoff, first build the API from the same
checkout and then add `--http`. The benchmark starts the built app on loopback
with a generated worker secret and verifies that the worker rejects unsigned
calls and that the TypeScript adapter falls back when required.

```sh
TEST_ENV=1 pnpm --filter api build
bash apps/api/benchmarks/garden-operation-reads/run.sh 30 --http
bash apps/api/benchmarks/garden-operation-reads/run.sh 30 --http --worker-delay=150
bash apps/api/benchmarks/garden-operation-reads/run.sh 30 --http --worker-delay=1100
```

`--worker-delay` injects latency into the worker request while the TypeScript
reader uses the same local database. Use 150 ms to exercise late Go replies and
1,100 ms to exercise cold startup beyond the worker deadline. The benchmark
reports p50, p95, and which reader won. Both modes compare the returned payload
with the TypeScript baseline. These are controlled delays on loopback.

## Local results

On an Apple M4 Pro with Node.js 26.13.1, Go 1.27.4, and disposable Docker
PostgreSQL 16, all 30 ordered comparisons per fixture matched. The Go HTTP
column includes the production TypeScript adapter, JSON decoding and validation,
and the loopback request to the built Next.js handler.

| Fixture          | Input events | Returned summaries | TypeScript p50 / p95 | Go through Next HTTP p50 / p95 |
| ---------------- | -----------: | -----------------: | -------------------: | -----------------------------: |
| 48 operations    |          431 |                 42 |      8.61 / 26.92 ms |                6.24 / 10.07 ms |
| 1,800 operations |       16,175 |              1,564 |     56.90 / 75.71 ms |               15.85 / 16.82 ms |

These measurements cover the operation summary read. They do not measure the
full garden scene response, Vercel cold starts, or cross-region traffic.

A separate control ran the identical compact SQL in-process in Node PostgreSQL.
Across 30 paired fixture reads, ordinary-scene p95 was 21.29 ms for the existing
TypeScript reader, 4.27 ms for the compact SQL in Node, and 7.56 ms through the
Go route. Event-heavy p95 was 73.14 ms, 13.66 ms, and 16.84 ms respectively. The
control attributes most of the improvement to the query. It did not include
the production TypeScript fallback or transport diagnostics.

## Hosted operation

The public garden scene route uses the worker when the API deployment has
`GREDICE_GARDEN_OPERATIONS_GO_SECRET` set. That secret stays on the server and
has a distinct value in Preview and Production. Private scene, preview-write,
and diary requests use their existing TypeScript read paths. The public route
starts the TypeScript reader immediately on unsupported history or a worker
failure, or after a 100 ms head start if the worker is still pending. The first
valid result wins. A TypeScript result cancels any in-flight worker request,
and the worker still has a 200 ms deadline.

Check the public scene's `garden-operations` Server-Timing metric to confirm
which reader served it. Remove the worker secret from the affected environment
and redeploy the API to disable the native reader.
