# Public Garden directory benchmark

The three arms exercise `GET /api/gardens/public` in one production Next.js
build. The baseline uses the existing TypeScript read. Narrow TypeScript and
direct Go use the same set-based field-history and directory metadata queries.
Each runtime uses its existing plant-cycle rules to count active fields.

The benchmark runs against a disposable PostgreSQL database and a dedicated
local Redis instance behind a small Upstash REST adapter. All arms use the
same Redis key. Each timed cache miss deletes that key before the HTTP request.
Warm reads use the stored value from any of the three arms. The runner compares
the JSON with the original TypeScript route for every request. It also checks
public-only garden visibility, member privacy and deduplication, achievements,
preview images, and likes.

## Run locally

Start a local PostgreSQL server and a disposable Redis server. Use the root
storage test scripts to provision and migrate a fresh database. The benchmark
requires the test database marker and never uses a deployed API or cache.

```bash
export GREDICE_STORAGE_TEST_DB_ADMIN_URL=postgres://postgres@127.0.0.1:55439/postgres
export GREDICE_STORAGE_TEST_ENV_FILE=/tmp/gredice-directory-test.env
(cd packages/storage && bash tests/startTestDb.sh)
bash packages/storage/tests/migrateTestDb.sh

redis-server --bind 127.0.0.1 --port 56379 --save '' --appendonly no
```

In a second terminal in the repo root, with the same test environment file:

```bash
TEST_ENV=1 CI=1 pnpm --filter api exec next build
GREDICE_DIRECTORY_BENCHMARK_OUTPUT=/tmp/gredice-directory-results.json \
  pnpm --filter api exec node --import tsx --conditions=react-server \
  --env-file=/tmp/gredice-directory-test.env ./benchmarks/garden-directory/compare.mts
```

The default is 60 paired rounds per fixture and cache tier. Set
`GREDICE_DIRECTORY_BENCHMARK_SAMPLES` to override. Create a fresh test database
before rerunning because the benchmark seeds both fixtures. Stop the disposable
Redis instance and run the storage test teardown when finished.

## Local results

Full-request p95 in milliseconds from a warm Next.js process. Each fixture has
216 public gardens. Use `GREDICE_DIRECTORY_BENCHMARK_ORDINARY_ONLY=1` for the
smaller fixture by itself.

| Fixture                     | Redis | Current TypeScript | Narrow TypeScript | Direct Go |
| --------------------------- | ----- | -----------------: | ----------------: | --------: |
| Ordinary, 11,404 events     | Hit   |               54.8 |              25.8 |      22.6 |
| Ordinary, 11,404 events     | Miss  |              189.5 |              89.2 |      92.7 |
| Event-heavy, 137,625 events | Hit   |               49.4 |              19.6 |      25.1 |
| Event-heavy, 137,625 events | Miss  |             1496.4 |             736.6 |     626.4 |

A paired bootstrap gave a p95 difference of −110.2 ms for Go on event-heavy
misses, with a 95% interval from −181.2 to −32.1 ms. A separate 96-round
ordinary run measured cold-cache p95 of 101.0 ms in narrow TypeScript and
97.4 ms in Go, with a 95% interval of −21.6 to +16.1 ms for the difference.
Hosted network latency and cold function starts were outside the experiment.
