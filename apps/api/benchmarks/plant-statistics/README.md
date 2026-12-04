# Public plant statistics benchmark

The runner sends full HTTP requests to `GET /api/data/statistics/plants`
through one production Next.js build. The current TypeScript control runs
three parallel counts. Optimized TypeScript and native Go both run the same
single PostgreSQL statement. The Go handler receives the HTTP request directly
through a Next.js rewrite.

All arms use `publicPlantStatistics:v1` in a dedicated Redis prefix with the
existing 45-minute TTL and jitter. A cache miss deletes that one key before
starting the timer. The runner alternates handler order. It checks full JSON
parity, the shared Redis envelope, TTL, and cross-runtime reads. It covers
zero counts, draft and deleted CMS entities, unrelated events, cache
invalidation, CORS, HEAD, and a database failure.

The smaller fixture uses 49 plants, 122 plant sorts, and 866 placement events,
matching the public counts measured on 4 December 2026. The larger fixture
has 25,000 placement events. Both use additional synthetic CMS entities and
other event types. Results include full response latency with warm workers,
local PostgreSQL 16, and Redis through an Upstash REST adapter. Network
latency and cold function starts on Vercel are outside the comparison.

## Reproduce

Run from the repo root with Node.js 26, the repo-pinned pnpm, Go, and Docker.
Start a fresh disposable database for every run. When Docker is unavailable,
the storage test scripts can use a separate local PostgreSQL instance.

```bash
export GREDICE_STORAGE_TEST_ENV_FILE=/tmp/gredice-plant-statistics-test.env
(cd packages/storage && bash tests/startTestDb.sh)
bash packages/storage/tests/migrateTestDb.sh
TEST_ENV=1 CI=1 pnpm --filter api exec next build
```

In another terminal, start a dedicated local Redis instance.

```bash
redis-server --bind 127.0.0.1 --port 56382 --save '' --appendonly no
```

Run the comparison using the test environment.

```bash
GREDICE_PLANT_STATISTICS_SAMPLES=300 \
GREDICE_PLANT_STATISTICS_OUTPUT=/tmp/gredice-plant-statistics-results.json \
  pnpm --filter api exec node --import tsx --conditions=react-server \
  --env-file=/tmp/gredice-plant-statistics-test.env ./benchmarks/plant-statistics/compare.mts
```

When finished, run `bash packages/storage/tests/stopTestDb.sh` with the matching
environment file and stop the dedicated Redis instance.

## Local results

Full-response p50 and p95 in milliseconds from the 300-round repeat.

| Placement events | Redis | Current TypeScript p50 / p95 | Optimized TypeScript p50 / p95 | Native Go p50 / p95 |
| ---: | --- | ---: | ---: | ---: |
| 866 | Hit | 1.88 / 6.50 | 1.87 / 6.96 | 1.36 / 3.92 |
| 866 | Miss | 5.08 / 16.77 | 4.72 / 14.73 | 3.86 / 11.45 |
| 25,000 | Hit | 4.91 / 14.77 | 4.55 / 16.36 | 3.26 / 13.06 |
| 25,000 | Miss | 9.14 / 19.49 | 8.35 / 19.50 | 6.95 / 14.87 |

Go had a lower median in all eight comparisons across the 180- and 300-round
runs. For the production-sized fixture in the repeat, the paired 95% p95
interval for Go minus optimized TypeScript was −4.52 to −1.49 ms on hits and
−7.76 to −0.46 ms on misses. The smaller run's miss p95 interval included
zero. The 25,000-placement hit p95 intervals also included zero in both runs.
