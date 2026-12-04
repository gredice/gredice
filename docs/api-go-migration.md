# API Go migration tracker

## Production request ranking

The seven-day window was **26 November 2026 at 17:00 through 3 December 2026 at 17:00** in Europe/Zagreb (16:00 UTC). It covers production requests to `api.gredice.com/api/*` and omits `HEAD` and `OPTIONS`. Runtime labels use the live API at [`2000a217c`](https://github.com/gredice/gredice/commit/2000a217c534b48244b19a4add3a813606d11afe).

Vercel recorded **47,005 edge requests** and **43,917 function invocations**. Mapping observed request paths to current route templates assigned **46,786 requests** and **43,698 invocations**. The remaining 219 requests had no matching current method and path. This mapping includes traffic from the period when Vercel reported API requests under the Hono catch-all.

Rank is by edge requests, including cache hits. Function invocations are a separate measurement of backend executions. The same incoming request can generate multiple observability events. [Vercel project observability](https://vercel.com/gredice/api/observability) · [Vercel metric definitions](https://vercel.com/docs/observability)

| Rank | Production route | Edge requests | Function invocations | Runtime today |
| ---: | --- | ---: | ---: | --- |
| 1 | `GET /api/outlet/offers` | 7,755 | 7,755 | TypeScript only |
| 2 | `GET /api/data/statistics/plants` | 4,308 | 4,309 | TypeScript only |
| 3 | `GET /api/gardens/public/featured/summaries` | 4,174 | 4,174 | TypeScript only |
| 4 | `GET /api/gardens/{gardenId}/public` | 3,775 | 3,775 | Full native Go |
| 5 | `GET /api/data/weather/now` | 3,379 | 1,267 | TypeScript + Go |
| 6 | `GET /api/auth/current-claims` | 3,322 | 3,322 | TypeScript only |
| 7 | `GET /api/users/public/{publicId}/profile` | 2,426 | 2,426 | TypeScript only |
| 8 | `GET /api/directories/entities/{entityType}` | 1,764 | 907 | TypeScript only |
| 9 | `POST /api/mcp` | 1,757 | 1,757 | TypeScript only |
| 10 | `GET /api/gardens/{gardenId}/operations` | 1,300 | 1,300 | TypeScript only |
| 11 | `GET /api/gardens/{gardenId}` | 1,030 | 1,030 | TypeScript only |
| 12 | `GET /api/directories/pages/{...slug}` | 967 | 924 | TypeScript only |
| 13 | `GET /api/gardens/{gardenId}/raised-bed-notifications` | 961 | 961 | TypeScript only |
| 14 | `GET /api/gardens/{gardenId}/detailed-inspection-reports` | 921 | 921 | TypeScript only |
| 15 | `GET /api/auth/last-login` | 769 | 769 | TypeScript only |
| 16 | `GET /api/accounts/current/tutorial-checklist` | 748 | 748 | TypeScript only |
| 17 | `GET /api/accounts/current` | 631 | 631 | TypeScript only |
| 18 | `GET /api/accounts/current/sunflowers` | 631 | 631 | TypeScript only |
| 19 | `GET /api/users/current` | 577 | 577 | TypeScript only |
| 20 | `GET /api/occasions/advent/active` | 399 | 399 | TypeScript only |

## Next migrations

- [ ] `GET /api/outlet/offers` — Benchmark a native read with the same live availability, plant-sort metadata, and `includeSoldOut` behavior. Use a narrower TypeScript catalogue read as the baseline.
- [ ] `GET /api/data/statistics/plants` — Compare the three counts in both runtimes with warm and cold Redis. Preserve the existing key and 45-minute expiration.
- [ ] `GET /api/gardens/public/featured/summaries` — Reuse the Go Garden projection where applicable. Keep the current visibility check, featured order, and day and night preview URLs.
- [ ] `GET /api/data/weather/now` — Benchmark removing the TypeScript-to-Go forecast handoff. Preserve alert filtering, farm snow accumulation, and the fallback response.
- [ ] `GET /api/users/public/{publicId}/profile` — Benchmark a narrower public projection first. Check public IDs, garden visibility, achievement counts, and the absence of login names and email addresses.

Current claims and MCP are high-traffic routes with shared authentication or protocol contracts. Profile those dependencies before scheduling a port.

For each migration, link its PR here and record the full-request benchmark, CI, Vercel Preview parity, and production verification before checking it off. See the [API route conventions](../WORKSPACE.md#api-routes) and [existing Go benchmarks](../apps/api/benchmarks/go-routes/README.md).

### Plant statistics benchmark

The benchmark ran the current cached TypeScript route, a TypeScript control using the same single PostgreSQL statement as Go, and the native Go handler in one local production-mode Next.js build. The representative fixture used the live public count sizes of 49 plants, 122 sorts, and 866 placements, with 200,000 synthetic events. The larger fixture used 4,149 plants, 4,222 sorts, and 100,866 placements across 500,000 events.

The two runs per fixture had 360 and 480 warm rounds and 180 and 240 miss rounds. Each round alternated handler order and validated all three returned counts. Each miss deleted only the disposable Redis key before timing began. Both runtimes read and filled the same Redis envelope and verified the same 45-minute nominal expiration. These measurements include the HTTP response and local Redis and PostgreSQL calls. They exclude Vercel cold starts and the production database network path.

| Fixture | Redis | TypeScript p95 | One-query TypeScript p95 | Go p95 |
| --- | --- | ---: | ---: | ---: |
| Representative, run 1 | Hit | 11.81 ms | 12.10 ms | 9.16 ms |
| Representative, run 2 | Hit | 3.23 ms | 3.21 ms | 2.29 ms |
| Representative, run 1 | Miss | 23.16 ms | 17.40 ms | 14.84 ms |
| Representative, run 2 | Miss | 6.06 ms | 6.31 ms | 4.60 ms |
| Larger, run 1 | Hit | 5.48 ms | 5.20 ms | 4.03 ms |
| Larger, run 2 | Hit | 3.08 ms | 2.68 ms | 2.21 ms |
| Larger, run 1 | Miss | 12.56 ms | 14.75 ms | 12.42 ms |
| Larger, run 2 | Miss | 10.40 ms | 11.09 ms | 9.48 ms |

Go's warm-Redis p95 gains held in every run against both TypeScript implementations. All cold-Redis p95 estimates favored Go, with uncertainty overlapping a tie in both larger-fixture runs.

## Shipped native Go routes

- [x] `GET /api/data/weather` — [#6012](https://github.com/gredice/gredice/pull/6012)
- [x] `GET /api/data/weather/history/range` — [#6014](https://github.com/gredice/gredice/pull/6014)
- [x] `GET /api/internal/weather/forecast` — [#6007](https://github.com/gredice/gredice/pull/6007)
- [x] `GET /api/gardens/{gardenId}/public` — [#6021](https://github.com/gredice/gredice/pull/6021)
- [x] `GET /api/gardens/public` — [#6026](https://github.com/gredice/gredice/pull/6026)

## Refresh the ranking

Use `vercel.request.count` for traffic and `vercel.function_invocation.count` for backend executions. Query by the original `request_path` and `request_method` so pre-migration traffic can be matched to the same route templates as current traffic. Use nonoverlapping time windows and split any result that reaches the 500-group cap. Compare the summed counts with an ungrouped query for the full window before updating the table.

```bash
vercel metrics vercel.request.count --scope gredice --project api \
  --since 2026-12-03T04:00:00Z --until 2026-12-03T16:00:00Z \
  --filter "environment eq 'production' and request_hostname eq 'api.gredice.com' and startswith(request_path, '/api/') and request_method ne 'OPTIONS' and request_method ne 'HEAD'" \
  --group-by request_path --group-by request_method --limit 500 --format=json
```

Use the [API route conventions](../WORKSPACE.md#api-routes) to identify the current method and route templates.
