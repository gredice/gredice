# News rendering and cache writes

Issue #5087 (epic #5089). Comparable production cost windows remain an acceptance step after activation; logical bytes below are not Vercel billed ISR units.

## Before-change attribution

Read-only snapshot at 2026-10-02 03:32 UTC, 202 published CMS news entries:

| Source | Logical UTF-8 JSON/body bytes | Refresh trigger |
| --- | ---: | --- |
| `news-published-source-pages-v2` | 317,138 | First read after 3,600 seconds; deployment |
| `news-published-source-pages-daily-v1` | 317,138 | First read after 86,400 seconds; deployment |
| Published CMS list in Silo | 292,715 | 300-second directory TTL; CMS cache bust |
| Public `/novosti` HTML | 271,132 | Every request (`force-dynamic`), observed `MISS` |
| Public `/novosti/sto-je-novo` HTML | 487,805 | Daily ISR, observed `HIT` |

The two Next data keys stored complete article sections/render settings even when only card/taxonomy summaries were needed. CMS actions called `revalidatePath` in App, which does not invalidate the separate News project's Next cache. No cross-project publication trigger existed; TTL/deployment provided the fallback.

The audit baseline recorded 2,868 index renders in 72 hours and 53,960 account-level billed ISR write units ($0.281) in three closed periods. Those billing units cannot be assigned wholly to these News keys: full-route HTML/RSC, image routes, and other projects also contribute. The new local production-mode index body is 269,748 bytes; its body size is largely unchanged. The main rendering win is reusing it rather than rerendering it on each anonymous read. The largest measured News response is the changelog archive. This PR preserves its rendering and daily cadence; avoid claiming a 67% reduction in total ISR billing from the smaller data payloads alone.

Run the aggregate audit without printing CMS bodies/secrets:

```sh
node --import ./packages/storage/node_modules/tsx/dist/loader.mjs \
  --conditions=react-server --env-file=apps/news/.env.production.local \
  apps/news/scripts/audit-news-cache.ts
```

Use a usable existing read-only build connection. Fresh Vercel pulls omit sensitive `POSTGRES_URL` values; do not mistake an empty exported value for a usable connection.

## Implementation

- Unfiltered `/novosti` uses hourly ISR. Config query rewrites route `category`, `type`, and `tag` requests to an internal dynamic archive; direct internal URLs redirect to the public root. Unrelated tracking parameters retain the cached root. Original category normalization, type/tag redirects, timeline composition, canonical metadata, and eager cover rules remain.
- The archive sends server-rendered category views with the page. Category links update browser history locally, so filtering and history traversal do not open a second React Server Components stream. This avoids Chromium reporting `net::ERR_ABORTED` after reading a complete category response. Direct category visits still use the query rewrite and omit the weekly timeline. Returning to all posts uses the cached overview.
- `news-published-summaries-v4` (hourly) and `news-published-summaries-daily-v3` (daily) contain only card/taxonomy fields: 105,082 logical bytes each on the same snapshot, 66.9% smaller than the old keys. React request caching coalesces simultaneous blog/changelog reads. Summary construction avoids parsing article sections that it will discard.
- Article pages, metadata and Open Graph images use the tagged daily `news-published-article-v2` data cache. Detail pages are prerendered and images enter ISR on first request. The per-article key uses the same bounded digest as tag invalidation. React coalesces metadata and render reads.
- The hourly and daily lists share `cms:news-list:v2` in the [versioned public read cache](infrastructure-cost-verification.md#reusing-a-projection-across-deployments). The query has no 100-row cap and only selects body text for legacy excerpts missing a description. Future-dated rows are withheld and the next due timestamp forces a live list on the next storage read after that boundary. Next still refreshes on publication invalidation or normal ISR.
- `cms:news-article:v1:<cms-slug>` shares published, nondeleted article fields for canonical blog and changelog paths up to 200 characters. Longer valid slugs use live queries on Next refill. On a cold detail lookup, News checks the published card index when Azure is enabled. Without Azure it uses the bounded published slug index and falls back to an exact query on overflow. Missing articles never fill Redis. Both projections depend only on `cms_pages` and require both independent Redis witnesses. A missing witness falls back to PostgreSQL. There are no additional database reads in the article renderer or image handler.
- The 202 individual article JSON payloads total 314,511 bytes. If all are materialized, the two summary caches plus article data total 524,675 logical bytes versus 634,276 bytes for the old two full-source keys, a 17.3% reduction before provider overhead. Article keys avoid rewriting unrelated bodies on publication. A cold article with Azure enabled also reads the compact card index. Runtime traffic, key overhead and build writes still need provider measurement.
- Build page concurrency is bounded to reduce direct-read connection bursts. Compatible production builds reuse valid projections for up to 24 hours. Measure cold fills together with runtime reads.
- Published create/update/autosave/publish/unpublish/revision-restore actions call the authenticated News endpoint once for deduplicated old/new normalized slugs. Draft-only changes do not trigger it. An unpublished or deleted page cannot be returned by the durable source.
- News invalidation expires the shared summary tag and affected per-article tags immediately (`expire: 0`, no stale-while-revalidate) and the affected article/image paths. Next paths omit the `/novosti` basePath; production-mode tests verify article and archive `HIT → MISS → HIT`, detecting wrong-path invalidation.

## Private Azure cache for published News

News uses the [private published-news container](../infra/azure/news.tf) on
`grediceprices`. Only a confirmed Redis miss can consult Azure. The first
eligible read loads the public projection from PostgreSQL and attempts a
create-only PUT. Existing articles enter through the same path during normal
builds and requests. No scheduled task or bulk backfill is required.

- The archive key hashes the database identity and both live `cms_pages`
  revisions, including their common activation epoch. The probe in
  [publishedNewsBlob.ts](../packages/storage/src/helpers/publishedNewsBlob.ts)
  must track the primary-only control hash protocol in `publicReadCache.ts`.
  Pending writes, paused or lost witnesses and changed revisions prevent reuse.
- Each card carries an internal SHA-256 of the CMS row. Only a card in the
  current list can select an article blob. Its key includes the database,
  slug and digest. An unrelated edit invalidates the archive but keeps
  unchanged articles reusable. The digest stays out of the public response.
  Reads recheck the witnesses after Azure I/O. Old blobs can expire privately
  after a rename, unpublish or deletion.
- Only public blog and changelog fields are stored. Both article image handlers
  use the same title, tags, cover URL and point of interest as the detail page.
  Next still renders the PNG. Neither future articles nor lists with a pending
  publication go to Azure. Redis retains the publication deadline. Once due,
  storage reads live until the list refreshes.
- One 2.5-second Azure budget covers identity exchange, archive and detail
  requests. The existing Redis timeouts are separate. Missing configuration,
  invalid or oversized data and storage failures leave the database path
  available. Each blob is limited to 2 MiB and archives to 4,096 cards.
  Never truncate a list to fit. Reads check the length, SHA-256 bound to the
  key, schema, canonical route and publication date.
- Keys rotate every 28 days. Azure lifecycle cleanup targets only block blobs
  under `published-news/v1/` older than 30 days. The account has one management
  policy, so preserve existing rules when adding another. The News identity
  can read and add blobs in its own container only.

### Enable and verify

1. Review the Azure plan for the private container, identity, production
   federation, role, assignment and retention rule before applying it using
   the [infrastructure workflow](../infra/README.md). Leave price access unchanged.
2. Set `NEWS_AZURE_TENANT_ID` and the `gredice-news-publisher` client ID
   (`NEWS_AZURE_CLIENT_ID`) only on Vercel News production. Deploy with
   Vercel OIDC and both Redis witnesses available. To disable Azure, remove
   the two IDs and redeploy. No data migration is needed.
3. Check build or runtime logs for `Created published News blob`,
   `Verified published News blob` and `Published News blob unavailable`.
   Warm Next or Redis hits skip Azure entirely. Check both public archives
   and their article previews. Do not clear production caches to force a miss.
4. Run `pnpm --filter @gredice/storage test:node publishedNewsBlob.node.spec.ts cmsNewsCache.node.spec.ts`
   with local Redis binaries. The disposable database test expires every
   payload while retaining both control hashes, changes the build, verifies
   zero prepared SQL queries with simulated Azure responses and exercises
   overlapping mutations and outages.

## Durable failed-invalidation retries

A failed request after a real public-content mutation stores only bounded old/new invalidation targets and random generation tokens in the existing durable, `noeviction` Silo database. Dedicated key: `cms-news:production:revalidation:v1`. No content, account identifiers, raw requests, or secrets are stored. No new paid resource is provisioned.

| Project | Route | Cadence (UTC) | Empty run |
| --- | --- | --- | --- |
| News | `/novosti/api/revalidate` (authenticated GET) | `13 * * * *` | One bounded Redis EVAL/read, no PG reads and no invalidation |

The hash is deduplicated and bounded to 512 targets (each at most 200 characters). Valid CMS slugs longer than 200 characters use a 47-character hashed article-tag target, so publish/unpublish/rename still invalidates archives and the corresponding article/image cache without a large request or path. The CMS slug contract is preserved. Admission is atomic and fails when full. Pending entries have no expiry. The worker invalidates first and acknowledges only matching generation tokens, so a concurrent failure cannot be erased by an older retry. Outages/failures retain pending work. Invalidation and retry admission failures are logged without remote response bodies/credentials; an already saved CMS mutation remains successful. If both immediate delivery and durable admission fail, visibility recovery falls back to the next hourly root or daily article, image and archive refresh. This limit must remain explicit operationally.

The hourly retry adds 72 function calls/Redis reads per 72 hours, versus the baseline 2,868 dynamic index renders; it does not wake the database when idle. Publication failures add bounded enqueue/internal Redis commands. Actual command cost depends on the existing plan and replication; include it in the comparable-window calculation.

## Configuration and rollout

Configure only server-side production variables, using existing Silo capacity and the existing API `CRON_SECRET` value:

| Variable | App | News |
| --- | --- | --- |
| `GREDICE_SILO_KV_REST_API_URL` / `_TOKEN` and `PLANTS_SILO_KV_REST_API_URL` / `_TOKEN` | Public cache witnesses | Same two independent public cache stores for builds and runtime |
| `GREDICE_NEWS_REVALIDATE_SECRET` | Same secret | Same secret |
| `GREDICE_NEWS_REVALIDATE_REST_API_URL` / `_TOKEN` | Existing Silo | Same existing Silo |
| `CRON_SECRET` | Existing value | Existing value for retry auth |
| `GREDICE_NEWS_REVALIDATE_URL` | Optional origin override, production defaults to `https://novosti.gredice.com` | — |
| `GREDICE_NEWS_REVALIDATE_KEY` | Production default above | Same; explicit isolated key required outside production |

Keep previews isolated; production-only default origin prevents ordinary preview mutations from targeting production. After CI and merge, deploy both App and News at the merge SHA with these variables. Verify unauthenticated rejection, authenticated empty retry, canonical/filter redirects, public metadata/images, cold/warm cache reuse, and authenticated expiration of an existing public article/archive. Do not publish disposable test content to production. Publication state transitions are tested against a disposable database; production invalidation probes use existing public content without modifying it.

Observe a comparable 72-hour production window after activation. Compare News root render frequency/CPU, PG reads/build queries, logical cache payloads, Vercel ISR write units/bytes, and Redis/provider cost. The issue's net-cost acceptance stays open until this evidence exists.

## Validation

- News lint, typecheck, unit/static-data tests and production build.
- Production-mode HTTP test: archive/article cache reuse and immediate expiration, category/type/tag/internal-route redirects, unchanged canonical/Open Graph/Twitter metadata and distinct 1200×630 PNG previews.
- Disposable CMS source tests: published→draft→deleted visibility, archive completeness beyond 100 rows.
- Redis integration: no TTL, failed read recovery, deduplication, concurrent token-safe acknowledgement, atomic capacity bound.
- App helper tests: successful request performs no retry write; failures queue deduplicated slugs; retry outage preserves save success.
