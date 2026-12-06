# Featured public Garden summaries benchmark

The runner sends full HTTP requests to
`GET /api/gardens/public/featured/summaries` in one production Next.js build.
It alternates the current TypeScript handler, optimized TypeScript, and a
direct native Go handler. The optimized arms use the same PostgreSQL queries
for ranking, current metadata and ordered field events. TypeScript uses the
canonical field reducer, and Go reuses the event projection from the public
garden directory.

The cache tiers cover a warm ranking, a ranking miss with plant counts cached,
and a full miss with both keys evicted before timing. The benchmark uses
dedicated Redis keys with the production formats and 45-minute expiration
with jitter. It checks full response parity, ranking order, shared cache
reads, current owner and previews, privacy after unpublishing a garden, HEAD,
CORS, trace handling and the database failure response. The final response
uses `Cache-Control: no-store`.

The fixture has 216 public gardens. Production returned 219 public gardens on
6 December 2026. Field and event histories are synthetic. The measurements
use warm local workers, PostgreSQL 16, and Redis through an Upstash REST
adapter. Vercel latency and cold starts are outside this comparison.

## Reproduce

Provision a fresh disposable PostgreSQL database for each run. Run from the
repo root with Node.js 26, the repo-pinned pnpm, Go and Docker.

```bash
export GREDICE_STORAGE_TEST_ENV_FILE=/tmp/gredice-featured-test.env
(cd packages/storage && bash tests/startTestDb.sh)
bash packages/storage/tests/migrateTestDb.sh
TEST_ENV=1 CI=1 pnpm --filter api exec next build
```

In another terminal, start a dedicated local Redis instance.

```bash
redis-server --bind 127.0.0.1 --port 56384 --save '' --appendonly no
```

Run the comparison using the test environment.

```bash
GREDICE_FEATURED_WARM_SAMPLES=144 \
GREDICE_FEATURED_RANKING_SAMPLES=72 \
GREDICE_FEATURED_COLD_SAMPLES=36 \
GREDICE_FEATURED_OUTPUT=/tmp/gredice-featured-results.json \
  pnpm --filter api exec node --import tsx --conditions=react-server \
  --env-file=/tmp/gredice-featured-test.env ./benchmarks/featured-summaries/compare.mts
```

When finished, run `bash packages/storage/tests/stopTestDb.sh` with that
environment file and stop the dedicated Redis instance.

## Results

Full-response p95 in milliseconds from the repeat run.

| Fixture | Redis | Current TypeScript | Optimized TypeScript | Native Go |
| --- | --- | ---: | ---: | ---: |
| Ordinary, 14,934 events | Warm | 3.97 | 3.51 | 3.27 |
| Ordinary, 14,934 events | Ranking miss | 26.84 | 9.77 | 9.80 |
| Ordinary, 14,934 events | Full miss | 98.22 | 47.30 | 41.69 |
| Event-heavy, 141,155 events | Warm | 4.50 | 3.68 | 3.88 |
| Event-heavy, 141,155 events | Ranking miss | 25.59 | 10.98 | 10.83 |
| Event-heavy, 141,155 events | Full miss | 833.38 | 362.73 | 239.02 |

The event-heavy full rebuild p95 fell by 34% in the repeat and 37% in the
first run. For Go minus optimized TypeScript, the paired 95% intervals were
−146.87 to −71.29 ms in the repeat and −198.92 to −122.91 ms in the first
run. The ordinary full rebuild median also fell in both runs. Warm and
ranking-only p95 intervals included zero.
