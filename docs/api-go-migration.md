# API Go migration tracker

## Production request ranking

The seven-day window was **26 November 2026 at 17:00 through 3 December 2026 at 17:00** in Europe/Zagreb (16:00 UTC). It covers production requests to `api.gredice.com/api/*` and omits `HEAD` and `OPTIONS`. Runtime labels use the live API at [`2000a217c`](https://github.com/gredice/gredice/commit/2000a217c534b48244b19a4add3a813606d11afe).

Vercel recorded **47,005 edge requests** and **43,917 function invocations**. Mapping observed request paths to current route templates assigned **46,786 requests** and **43,698 invocations**. The remaining 219 requests had no matching current method and path. This mapping includes traffic from the period when Vercel reported API requests under the Hono catch-all.

Rank is by edge requests, including cache hits. Function invocations are a separate measurement of backend executions. The same incoming request can generate multiple observability events. [Vercel project observability](https://vercel.com/gredice/api/observability) · [Vercel metric definitions](https://vercel.com/docs/observability)

| Rank | Production route | Edge requests | Function invocations | Runtime at snapshot |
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

- [ ] `GET /api/gardens/public/featured/summaries` — Reuse the Go Garden projection where applicable. Keep the current visibility check, featured order, and day and night preview URLs.
- [ ] `GET /api/data/weather/now` — Benchmark removing the TypeScript-to-Go forecast handoff. Preserve alert filtering, farm snow accumulation, and the fallback response.
- [ ] `GET /api/users/public/{publicId}/profile` — Benchmark a narrower public projection first. Check public IDs, garden visibility, achievement counts, and the absence of login names and email addresses.

Current claims and MCP are high-traffic routes with shared authentication or protocol contracts. Profile those dependencies before scheduling a port.

For each migration, link its PR here and record the full-request benchmark, CI, Vercel Preview parity, and production verification before checking it off. See the [API route conventions](../WORKSPACE.md#api-routes) and [existing Go benchmarks](../apps/api/benchmarks/go-routes/README.md).

## Benchmarks awaiting a release check

### `GET /api/gardens/public/featured/summaries`

In the repeated local full-request benchmark, the 141,155-event fixture took 362.73 ms at p95 in optimized TypeScript and 239.02 ms in native Go when rebuilding both Redis keys. The first run measured 360.97 and 229.16 ms, respectively. Warm and ranking-only p95 differences were inconclusive. The benchmark used the existing Redis formats and expiration, with live visibility, owner and preview checks in both runtimes. [Migration PR #6048](https://github.com/gredice/gredice/pull/6048) · [Benchmark](https://github.com/gredice/gredice/blob/342c02d3da8bec8c414415547ee08409daf3bf42/apps/api/benchmarks/featured-summaries/README.md)

Vercel's deployment-source policy blocked both Preview attempts for the migration commit. Release is pending a passing Preview on the API project. [GitHub CI](https://github.com/gredice/gredice/actions/runs/47623931933) · [CLI Preview attempt](https://vercel.com/gredice/api/3J8bb1pbVTRYBw4asYyo1BCKzw1N) · [Git-source Preview attempt](https://vercel.com/gredice/api/Dx11AD9q8isSVkJfB2QmFdmfPVzV)

## Benchmarked routes kept in TypeScript

### `GET /api/outlet/offers`

Two local full-request runs used 90 and 126 paired samples per fixture and Redis state. The seeded fixtures covered empty and stocked lists, sold-out offers, and checkout-protected reservations. Both runtimes returned matching responses and could read each other's Redis entries.

- Go saved less than 0.5 ms at p95 on empty and stocked Redis hits in both runs. Reservation-heavy Redis misses reversed direction. Optimized TypeScript and Go measured 54.23 and 58.09 ms at p95 in the first run, then 56.65 and 53.17 ms in the repeat. Both paired 95% intervals included zero.
- In the repeat, the narrower SQL brought uncached TypeScript p95 from 99.16 to 11.50 ms for stocked offers and from 287.53 to 52.25 ms for reservation-heavy offers. The SQL prototype still needs parity coverage for historical checkout events and generated CMS image URLs.
- The TypeScript Redis cache and publication invalidation shipped separately. The production smoke check passed for both `includeSoldOut` values, invalid input, and CORS preflight. The catalogue was empty during the check. [PR #6028](https://github.com/gredice/gredice/pull/6028) · [API deployment](https://vercel.com/gredice/api/F9BHmVRvqE9NVuygfgSrstKHzKF8)

## Shipped native Go routes

- [x] `GET /api/data/weather` — [#6012](https://github.com/gredice/gredice/pull/6012)
- [x] `GET /api/data/weather/history/range` — [#6014](https://github.com/gredice/gredice/pull/6014)
- [x] `GET /api/internal/weather/forecast` — [#6007](https://github.com/gredice/gredice/pull/6007)
- [x] `GET /api/gardens/{gardenId}/public` — [#6021](https://github.com/gredice/gredice/pull/6021)
- [x] `GET /api/gardens/public` — [#6026](https://github.com/gredice/gredice/pull/6026)
- [x] `GET /api/data/statistics/plants` — With the production-sized fixture, optimized TypeScript and Go measured 6.96 and 3.92 ms p95 on Redis hits and 14.73 and 11.45 ms on misses. The Preview and production checks verified native GET and HEAD, Redis hits, CORS preflight, and rejection of the internal route. [PR #6036](https://github.com/gredice/gredice/pull/6036) · [Benchmark](../apps/api/benchmarks/plant-statistics/README.md) · [CI](https://github.com/gredice/gredice/actions/runs/47328006676) · [Vercel Preview](https://vercel.com/gredice/api/8SeTG5SuCpSaB6YV2f1QXT58vLek) · [Production deployment](https://vercel.com/gredice/api/8fo7WiZRm2T1gffR77SR2V5pV92Z)

## Refresh the ranking

Use `vercel.request.count` for traffic and `vercel.function_invocation.count` for backend executions. Query by the original `request_path` and `request_method` so pre-migration traffic can be matched to the same route templates as current traffic. Use nonoverlapping time windows and split any result that reaches the 500-group cap. Compare the summed counts with an ungrouped query for the full window before updating the table.

```bash
vercel metrics vercel.request.count --scope gredice --project api \
  --since 2026-12-03T04:00:00Z --until 2026-12-03T16:00:00Z \
  --filter "environment eq 'production' and request_hostname eq 'api.gredice.com' and startswith(request_path, '/api/') and request_method ne 'OPTIONS' and request_method ne 'HEAD'" \
  --group-by request_path --group-by request_method --limit 500 --format=json
```

Use the [API route conventions](../WORKSPACE.md#api-routes) to identify the current method and route templates.
