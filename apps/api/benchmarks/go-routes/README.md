# Gredice API Go route experiment

This app pairs an ordinary Next.js Node.js Route Handler with an experimental
`route.go` handler. It runs as a separate loopback-only benchmark app.
The Node benchmark calls the existing Gredice functions. The Go benchmark
implements the corresponding processing for the fixtures. Production handlers
continue to own request handling and side effects.

| Workload         | Processing under test                                                         | Work outside the benchmark                                                   |
| ---------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `weather-now`    | Parse the DHMZ XML, build the Bjelovar forecast, and select the nearest entry | CDN and Redis hits, DHMZ download, farm lookup, alerts                       |
| `farm-weather`   | Same parse and selection with the cron's 90-minute cutoff                     | DHMZ download, backup cache, farm updates, alerts                            |
| `wallpaper`      | AES-GCM decryption of four 5 MiB frames and encryption of a 4 MiB output      | Blob transfers, PNG validation, and HEIC encoding in Sandbox                 |
| `garden-preview` | Three revision hashes over a fixture with 1,600 stacks and 64 raised beds     | Database reads, WebP upload, and leases                                      |
| `garden-stacks`  | Validate spanning block moves on a dense garden snapshot                      | JSON Patch orchestration, sequential updates, and persistence                |
| `achievements`   | Garden achievement progress reducer with 6,000 cycles across 80 accounts      | PostgreSQL, event-to-command mapping, other award families, and award writes |

The Go weather parser validates the XML stream and only materializes the
matching city. The Go preview encoder targets the fixture's JSON structure and
ASCII keys. The Go achievements reducer uses Go's timezone conversion to
compute Zagreb growing seasons.

## Run locally

From the repository root, with the pinned Node.js and pnpm versions, Go 1.26 or
newer, and k6 on your path

```sh
pnpm install --frozen-lockfile

gredice_forecast_dir="$(mktemp -d)"
export GREDICE_BENCH_FORECAST="$gredice_forecast_dir/forecast.xml"
curl -fsSL https://meteo.hr/7d_graf_i_simboli.xml -o "$GREDICE_BENCH_FORECAST"
export GREDICE_BENCH_FORECAST_CLOCK="$(date -u '+%Y-%m-%dT%H:%M:%SZ')"
export GREDICE_BENCH_GO=1

pnpm --filter api exec next build benchmarks/go-routes
pnpm --filter api exec next start benchmarks/go-routes --hostname 127.0.0.1 --port 38962
```

Use a forecast clock close to the feed's issue time when replaying an older
fixture. In a separate shell from the repository root

```sh
go -C apps/api/benchmarks/go-routes test ./...
node apps/api/benchmarks/go-routes/compare.mjs
```

The runner compares response JSON for every pair, including the complete
forecast, before k6 starts. k6 runs each workload and runtime separately with
one and four virtual users by default. It records HTTP latency, throughput,
and the processing duration from `Server-Timing`. Use `BENCH_DURATION` to
change each run's duration, `BENCH_VUS_COUNTS` to select concurrency levels, or
`--parity-only` to skip load generation. Pass a workload name such as
`garden-stacks` to run a single workload.

## Local results

Apple M4 Pro, Node.js 26.13.1, Go 1.27.4, Next.js 16.5.0, k6 2.3.0.
Each cell reports Node.js → Go from one four-second run per runtime and
workload on a warmed production build. The weather fixture was a 6,623,890-byte
DHMZ feed captured on December 2, 2026. All response checks passed.

| Workload         | 1 VU p95 (ms) | 4 VUs p95 (ms) | 4 VUs requests/s |
| ---------------- | ------------: | -------------: | ---------------: |
| `weather-now`    |  341.8 → 88.5 | 1974.6 → 116.0 |       3.5 → 39.5 |
| `farm-weather`   |  284.4 → 88.6 | 1801.4 → 108.5 |       3.5 → 41.1 |
| `wallpaper`      |     7.4 → 5.1 |     22.5 → 6.5 |    200.6 → 782.0 |
| `garden-preview` |     6.7 → 3.7 |     41.2 → 4.4 |   160.1 → 1083.9 |
| `achievements`   |   288.6 → 5.7 |   1500.6 → 7.6 |      4.2 → 671.7 |

The slower Node.js runs finished 14–20 requests each, so their p95s are
directional. The weather figures exercise forecast parsing on every request.
Production cache hits can skip that work.

In a separate CPU-only control on the same achievement fixture, reusing one
`Intl.DateTimeFormat` reduced median Node.js reducer CPU from 240.7 ms to
37.2 ms across seven runs, with identical progress output. The k6 baseline
uses the current formatter behavior. Weather also includes an algorithm
change, since Go materializes only Bjelovar while the current parser builds
the full feed's object tree.

## Garden stack placement

Each request checks 48 independent multi-tile moves against a single
2,315-stack snapshot. The indexed implementations build the occupancy map
once, then recalculate the source stack for each check so blocks above the
moving block are evaluated at the correct height. All three implementations
returned identical decisions and rejection reasons.

HTTP p95 from eight-second k6 runs on the same local setup

| Implementation                      | 1 VU p95 (ms) | 4 VUs p95 (ms) | 4 VUs requests/s |
| ----------------------------------- | ------------: | -------------: | ---------------: |
| Current Node.js validator           |         15.47 |          89.87 |               68 |
| Node.js with shared occupancy index |          0.72 |           3.56 |            1,748 |
| Go with shared occupancy index      |         0.285 |          0.476 |           11,657 |

## Authenticated garden stack PATCH benchmark

The actual `PATCH /api/gardens/:gardenId/stacks` route uses TypeScript. It
keeps an occupancy index across sequential moves and updates only the source
and destination stacks. Single-move patches use the direct validator.

Against the native candidate on local PostgreSQL, the indexed TypeScript
implementation had lower end-to-end p95 in every measured case. Each request
committed a new cart position in a 2,304-stack garden. These results include
authentication, transaction locks, validation, and writes.

| Sequential moves | Virtual users | Indexed TypeScript p95 (ms) | Go candidate p95 (ms) |
| ---------------: | ------------: | --------------------------: | --------------------: |
|                2 |             1 |                       17.70 |                 26.15 |
|                2 |             4 |                       60.05 |                 79.15 |
|               48 |             1 |                       17.87 |                 26.68 |
|               48 |             4 |                       53.29 |                 86.73 |

The Go candidate remains available in the isolated workload benchmark. To
recheck the actual TypeScript route, start an isolated local PostgreSQL cluster
on port 38970 and create an empty `gredice_stack_bench` database. From the
repository root, set the same environment in the API and benchmark shells.

```sh
export TEST_ENV=1
export POSTGRES_URL=postgresql://gredice@127.0.0.1:38970/gredice_stack_bench
export GREDICE_JWT_SIGN_SECRET="$(openssl rand -base64 32)"
export BENCH_AUTH_FILE="$(mktemp -d)/auth.json"

pnpm --filter @gredice/storage exec node --conditions=react-server --import tsx --input-type=module -e 'const { migrate, closeStorage } = await import("./src/storage.ts"); await migrate(); await closeStorage()'
pnpm --filter api exec node --conditions=react-server --import tsx benchmarks/go-routes/seed-garden-patch.mjs "$BENCH_AUTH_FILE"
pnpm --filter api exec next build
pnpm --filter api exec next start --hostname 127.0.0.1 --port 38971
```

With the same environment in a separate shell, run

```sh
pnpm --filter api exec node benchmarks/go-routes/compare-garden-patch.mjs
```

The runner uses signed sessions and separate gardens per virtual user. Before
timing, it verifies ownership, sequential writes, rejection precedence, and
atomic rollback. PostgreSQL readback checks the committed cart position after
each run.

## Route selection

`GET /api/data/weather` is a native Next.js Go route. It validates the DHMZ XML,
applies forecast freshness rules, reads and writes the shared Redis forecast
cache, and returns the existing JSON and CDN cache headers. The protected
transport comparison is served by `/api/internal/weather/verify`. The weather
history range is also a Go route, using the existing PostgreSQL history table.

`GET /api/data/weather/now` and the farm-weather schedule use TypeScript to
resolve farm and alert data. For forecast cache misses they can call the
opt-in Go worker, which extracts the Bjelovar XML and the issue timestamp.
The TypeScript caller applies the forecast and freshness rules for that path.

Build API with Turbopack and Go 1.26 or newer. The runtime can use either
transport from the same build. Set `GREDICE_WEATHER_GO=1` at runtime,
`GREDICE_WEATHER_GO_ORIGIN` to the trusted origin serving the private Go route,
and the same `GREDICE_WEATHER_GO_SECRET` of at least 32 characters on both
sides. HTTPS is supported for a hosted origin and HTTP is limited to loopback.
The Go attempt has a three-second sub-deadline inside the five-second
forecast budget, which reserves time for the TypeScript fallback.

Hosted builds need a deployment adapter that packages Next.js native Go
routes. Exercise the private worker and its TypeScript caller in a preview
before enabling the runtime flag in production.

The final public forecast run moved from 280.11 ms to 93.29 ms p95 over 24
paired requests against a local recording of a 6.6 MB, gzip-compressed DHMZ
feed. An earlier run measured 351.07 ms and 96.22 ms respectively. Forecast
output and cache headers matched. The Go path also beat a selective Node SAX
parser in the separate HTTP comparison, 97.8 ms versus 175.9 ms p95.

Delivery also has an opt-in Go route graph search for qualifying preflight
and reroute workloads. See the [Delivery setup and results](../../../delivery/scripts/benchmark-route-graph.md).

The following scoped comparisons include the data and response crossing for
Go. Each tested workload retained its TypeScript implementation.

| Workload                                                                    | TypeScript p95 (ms) | Go candidate p95 (ms) |
| --------------------------------------------------------------------------- | ------------------: | --------------------: |
| Achievements reducer, 6,000 cycles, optimized timezone selection            |                4.63 |                 19.36 |
| Garden preview, three revisions at 1,600 stacks, canonical bytes sent to Go |                9.09 |                 10.92 |
| Wallpaper crypto, four 5 MiB frames plus the encrypted output               |                4.40 |                 21.13 |
| Catalogue reference expansion and serialization, 5,000 targets              |                8.31 |                 21.57 |

Farmer PDF generation and public Open Graph image rendering remain TypeScript.
They already use native or WebAssembly components for key stages and have no
qualified Go comparison that preserves their rendered output.
