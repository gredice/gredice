# Current weather benchmark

The runner sends full HTTP requests to `GET /api/data/weather/now` in one
production Next.js build. It compares current TypeScript, optimized
TypeScript with the existing Go forecast transport, optimized TypeScript
fetching the DHMZ forecast directly, and native Go. Both optimized
TypeScript arms reuse calendar-hour conversions and select only the farm
fields required for the response. Go uses the same farm query and reads
the forecast and CAP feeds directly.

The loopback fixture serves a synthetic eight-day forecast and replays
three captured DHMZ CAP feeds with 90 alert info records. The test replays
their original timestamps and checks all three cached alert payloads
against TypeScript, even when a warning falls outside the response region
or time window. Synthetic cases check farm selection, language fallback,
expired and far-future alerts, forecast recovery, a failed alert feed,
HEAD, CORS and the shared Redis values. The timed requests alternate
runtime order. Cache evictions happen before timing.

## Reproduce

Run from the root with Node.js 26, the repo-pinned pnpm, Go and Docker.
Start a fresh disposable PostgreSQL database for each run.

```bash
export GREDICE_STORAGE_TEST_ENV_FILE=/tmp/gredice-weather-now-test.env
(cd packages/storage && bash tests/startTestDb.sh)
bash packages/storage/tests/migrateTestDb.sh
TEST_ENV=1 CI=1 pnpm --filter api exec next build
```

In another terminal, start a dedicated local Redis instance.

```bash
redis-server --bind 127.0.0.1 --port 56385 --save '' --appendonly no
```

For the captured-feed comparison, save the DHMZ feeds under the names
shown below. The runner uses synthetic CAP feeds when
`GREDICE_WEATHER_NOW_CAP_DIR` is unset.

```bash
mkdir -p /tmp/gredice-cap
for day in today tomorrow day_after_tomorrow; do
  curl -fsS "https://meteo.hr/upozorenja/cap_hr_${day}.xml" -o "/tmp/gredice-cap/cap-${day}.xml"
done

GREDICE_WEATHER_NOW_CAP_DIR=/tmp/gredice-cap \
GREDICE_WEATHER_NOW_SAMPLES=180 \
GREDICE_WEATHER_NOW_OUTPUT=/tmp/gredice-weather-now-results.json \
  pnpm --filter api exec node --import tsx --conditions=react-server \
  --env-file=/tmp/gredice-weather-now-test.env ./benchmarks/weather-now/compare.mts
```

Run `bash packages/storage/tests/stopTestDb.sh` with that environment file
and stop the dedicated Redis instance after the run.

## Results

Full-response p95 in milliseconds from the 180-round captured-feed repeat.

| Redis state | Current TypeScript | Optimized TS with Go transport | Optimized TS with direct fetch | Native Go |
| --- | ---: | ---: | ---: | ---: |
| Warm | 6.80 | 5.87 | 6.00 | 4.63 |
| Forecast miss | 18.01 | 19.60 | 28.78 | 12.30 |
| Forecast and alert miss | 20.08 | 19.02 | 35.38 | 14.83 |

Relative to optimized TypeScript with the Go transport, the repeat reduced
p95 by 21% warm, 37% on forecast misses and 22% on full misses. The
paired 95% intervals for Go minus that comparator were −1.84 to −0.52 ms
warm, −9.48 to −3.79 ms on forecast misses and −6.62 to −1.30 ms on full
misses. Both miss tiers also had lower Go p95 in the first captured-feed
run. Its warm p95 interval included zero. Synthetic warm results were
inconclusive. These measurements exclude external provider network
latency, CDN hits and Vercel cold starts.
