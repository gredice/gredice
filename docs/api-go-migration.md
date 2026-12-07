# API runtime and performance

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

## TypeScript production routes

The API and Delivery apps use TypeScript on Vercel. The Go trial revealed a sustained provisioned-memory charge in the API project. The TypeScript implementations keep the public response formats and the Redis keys used during the trial.

- **Weather:** The forecast parser reads the DHMZ XML stream and keeps only the Bjelovar forecast and issue timestamp. Current weather selects the required farm fields and reuses Zagreb hour timestamps. History bounds come from one PostgreSQL query. The farm-weather cron keeps its verified backup forecast.
- **Public gardens:** Directory and featured rankings share a narrow event read for active-plant counts. Public scenes use the projected raised-bed reader and read operation summaries, queued tasks and likes in parallel. Visibility and member data are checked on each request.
- **Delivery:** The search runs in the TypeScript process and calculates deadline bounds once per route graph. [Local benchmark](../apps/delivery/scripts/benchmark-route-graph.md)

[Go trial benchmarks and deployment history](https://github.com/gredice/gredice/blob/fa834841d308a16f30bc63ea824a8220b04a195e/docs/api-go-migration.md)

## Refresh the ranking

Use `vercel.request.count` for traffic and `vercel.function_invocation.count` for backend executions. Query by the original `request_path` and `request_method` so pre-migration traffic can be matched to the same route templates as current traffic. Use nonoverlapping time windows and split any result that reaches the 500-group cap. Compare the summed counts with an ungrouped query for the full window before updating the table.

```bash
vercel metrics vercel.request.count --scope gredice --project api \
  --since 2026-12-03T04:00:00Z --until 2026-12-03T16:00:00Z \
  --filter "environment eq 'production' and request_hostname eq 'api.gredice.com' and startswith(request_path, '/api/') and request_method ne 'OPTIONS' and request_method ne 'HEAD'" \
  --group-by request_path --group-by request_method --limit 500 --format=json
```

Use the [API route conventions](../WORKSPACE.md#api-routes) to identify the current method and route templates.
