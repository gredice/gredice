# Public Garden scene benchmark

The runner compares three implementations of the same public Garden URL in one
production Next.js build. The baseline uses the existing TypeScript hydrator.
Narrow TypeScript and native Go both use the compact raised-bed SQL. The Go
handler reads PostgreSQL, assembles the entire scene, and writes the HTTP
response directly. A Next.js rewrite selects it without invoking a TypeScript
route handler.

Run with the workspace Node.js and pnpm versions, the Go toolchain from the
API module, and Docker or a local PostgreSQL server.

```sh
TEST_ENV=1 pnpm --filter api build
bash apps/api/benchmarks/garden-raised-bed-reads/run.sh \
    --samples=60 --concurrent-rounds=8 --cold-restarts=3 \
    --output=/tmp/gredice-native-garden-results.json
```

The runner uses disposable PostgreSQL data and per-process probe credentials.
It exercises response parity, ordered histories, operation corrections, the
queued-task limit, day and night previews, visibility, and member privacy.
The existing Go operation-summary relay is disabled for both TypeScript arms.
The 60 measured rounds use all six request orderings after six warm-up rounds.
The cold series starts a fresh local Next.js process after database setup.

## Local results

Apple M4 Pro, Node.js 26.13.1, Go 1.27.4, Next.js 16.5.0 and PostgreSQL 16.

| Fixture | Fields / field events | Current TypeScript p95 | Narrow TypeScript p95 | Native Go p95 |
| --- | ---: | ---: | ---: | ---: |
| Ordinary | 36 / 613 | 42.56 ms | 40.83 ms | 16.78 ms |
| Event-heavy stress case | 306 / 21,640 | 256.74 ms | 182.62 ms | 111.73 ms |

With four simultaneous requests, full-route p95 was 32.45 ms in narrow
TypeScript and 22.72 ms in Go on the ordinary scene. The event-heavy results
were 518.29 ms and 294.19 ms respectively. The three fresh-process event-heavy
requests had median latencies of 917.43 ms in narrow TypeScript and 572.02 ms
in Go. These are local results with a preseeded database.

## Hosting

`GREDICE_PUBLIC_GARDEN_NATIVE=1` selects Go at build and runtime. In Vercel
Preview, the scoped `GREDICE_GARDEN_BEDS_BENCHMARK_SECRET` enables a same-commit
comparison using the benchmark headers and the same public URL. A request
without the headers uses narrow TypeScript until the native route is enabled.
