# Anchor prices and downloadable service price lists

Two regulations took effect on 17 November 2026.
[NN 132/2026-1583, art. 3](https://narodne-novine.nn.hr/clanci/sluzbeni/full/2026_11_132_1583.html)
defines the service base price. [NN 132/2026-1584, arts. 3–6](https://narodne-novine.nn.hr/clanci/sluzbeni/full/2026_11_132_1584.html)
covers the downloadable price list, including publication by 11:00 on the
day of a change and access to an old list for 15 days after replacement.

## Scope and reference evidence

The export treats cultivation per [ordered planting](public-service-facts.md) (`sadnja`), garden operations, delivery
per kilometre and prepaid sunflower packages as standard [Gredice offers](https://www.gredice.com/cjenik).
These are public rates offered directly by Gredice. A varying quantity or
distance still has a comparable unit rate. The catalog excludes individual
checkout adjustments. This classification does not cover a future
separate retail offering of harvested food, which must explicitly use
`foodAnchorDate` and include the required retail product metadata.

`getEntityAnchorPrices` reconstructs prices from CMS attribute revisions and
publication-state history. The reference instant is the end of the reference
day in Europe/Zagreb. It supports both statutory reference dates and is
independent of the rolling 30-day minimum. A current attribute can establish
an unchanged reference only when its creation and last update both predate
the reference cutoff. Drafts, newly introduced offerings, deleted values,
ambiguous multiple values and missing evidence do not receive a fabricated
historical price. No baseline is backfilled into production by this change.
Legacy entities without `publishedAt` can establish publication through a
dated unchanged entity state or a state-bearing revision. An undated current
`published` state alone is insufficient.

For the CSV, `getServiceBasePrices` uses the regular price on 10 September
2026. For later launches it uses the price at the first recorded transition
from draft to published, dated in Europe/Zagreb. A later save can reset
`publishedAt`, so this timestamp alone cannot establish first offer.
Missing evidence leaves the amount and date blank. The fixed-date
`anchorPrice` in the JSON API and the UI is unchanged.

The directory records regular prices and outlet reductions happen at
checkout. For a discounted reference price, art. 3(4–5) calls for the
previously applied retail price. If a promotion is ever written directly
into directory prices, its history will need separate evidence of that
previous price. The export skips entries without a public name or numeric
price. A sort can use its own name without a parent link.
The public delivery calculator has a separate fixed rate. Its
€0.20/km baseline is recorded independently from the current rate, with the
source Git commit beside the constant.

## Display

`AnchorPrice` is shared by WWW and Garden. It compares EUR amounts as formatted
to cents and renders a dated reference amount only when it differs from the
current amount by default. The public `/cjenik` page opts into `showUnchanged`
so every known anchor amount and date remains visible, including unchanged
prices across sunflower packages, plants, sorts, operations and delivery.
Unknown history still renders no anchor note. A matching
reference price also suppresses an older 30-day minimum. For changed or unknown
references, the public price list retains a separate 30-day minimum only when
it differs from the current amount.

Price-change information is displayed only on the public `/cjenik` page and for
unpaid, non-inventory items in the Garden shopping cart, including checkout.
Plant, sort and operation cards, delivery pricing, sunflower offers and other
Garden selection or scheduling surfaces omit it. Paid history and inventory
redemptions are also excluded. The public `GET /api/pricing` feed and
`GET /api/docs/pricing` contract expose only published catalog entries;
`anchorPrice: null` means evidence is unavailable.

### Reusing public history across deployments

`/cjenik` stays dynamic. The page submits the ordered published package,
plant, sort, paid operation and delivery rates to `getPublicCatalogPriceHistory`.
Only those five price paths with canonical keys and unique IDs qualify.
Production deployments share `cjenik:history:v1` for the 30-day window,
service anchor date, UTC day and SHA-256 of the ordered requests, including
the current amounts. Generic requests and raw revision and publication
evidence stay outside the shared projection.

Each item stores the opening summary and the instants at which it changes.
The page selects the last summary due at request time. A revision enters at
its timestamp and leaves one millisecond after its 30-day anniversary.
The reference date takes effect at Zagreb midnight. Equal timestamps retain
descending revision ID order. Both Redis witnesses check entity, entity type,
attribute definition, attribute value and entity revision writes. A missing
witness or a pending write forces a live read. Invalid or incomplete entries
also fall back to storage. The cache accepts at most 4,096 items, 64 candidate
instants per item and 8,192 in total. Larger reads still return current prices.

WWW shares up to 128 active, published package descriptions and rates under
`cjenik:active-packages:v1` with the directory dependencies. Stripe identifiers
and account eligibility are excluded. Bump the relevant key and its
[allowlist entry](../packages/storage/src/cache/publicReadProjections.ts)
together for incompatible visibility, ordering, calculation or shape changes.
The latest CSV, immutable downloads and archive keep their separate reads.

## CSV publication and retention

- `/cjenik/cjenik.csv`: latest published CSV, with no browser/CDN caching.
- `/cjenik/preuzimanje` lists the current version, all versions published in the
  last 30 days and any earlier version replaced in the last 15 days. A gap in
  publication does not shorten the replacement window.
- `/cjenik/preuzimanje/{id}`: immutable CSV download. Older links continue to work.
- `/api/internal/cron/publish-price-list` on API: authenticated with the existing
  `CRON_SECRET`, scheduled at 05:00 UTC daily (06:00/07:00 Zagreb).

Published versions are immutable `pricing.catalog.published` events. A short
transaction and advisory lock deduplicate equal same-day exports and reject
an older observation arriving after a newer publisher. Version 1 retains its
original CSV and UTC filename. Version 2 uses the [company OIB](https://www.gredice.com/legalno/tvrtka),
existing web channel, address and outlet code, `USLUGE`, event ID and Zagreb
publication time (`YYYYMMDD_HHmm`). The UTF-8 semicolon CSV starts with service
name, retail price, special-sale flag and base price. Supplemental columns
preserve the key, unit, currency, sale name, base date and availability.
Equal base prices are included. Names are CSV-escaped and spreadsheet formulas
are neutralized. The stable URL switches to the new format on the next
successful publication.

Admin directory saves/imports/publication/deletion use the existing public
revalidation hook to publish changes to these catalog types, including HQ
locations. Failed publication is logged; the committed directory save remains
successful, the previous CSV stays available and the daily publisher retries.
Scripts writing directly to storage must call `publishPublicPriceList()` after
completing a public price change. New retail product lines, external adverts,
and provider-hosted checkout copy need their own coverage when introduced.

The first CSV becomes available after the first successful scheduled or
authenticated publication. Until then the latest-download route returns 503
and the archive explains that no version has been published. Deployment does
not establish that the first scheduled run succeeded or that all historical
prices are available; inspect publication logs and the CSV after rollout.

### Historical CSV storage

The [Azure resources](../infra/azure/prices.tf) isolate published prices in the
private `grediceprices/published-price-lists` container. Configure production
`PRICE_LIST_AZURE_TENANT_ID` and `PRICE_LIST_AZURE_CLIENT_ID` with the tenant
and client IDs of each project's `gredice-price-{www,api,app}` identity. Each
trusts only its own production Vercel subject with the team issuer. WWW can
read. API and Admin can create and read. No shared key is needed.

After commit, publication attempts a create-only upload and readback, including
on a same-day retry. The event remains authoritative. A historical download
accepts only a positive decimal int32 ID and reads `{id}.csv` directly before
any Redis or database lookup. It checks the ID, size (up to 8 MiB), UTC
timestamp, format version and SHA-256 over metadata and original UTF-8 bytes.
The filename is derived locally. Missing, invalid or unavailable blobs fall
back to the existing publication lookup. Latest and the archive index retain
their publication-aware reads. To disable Azure reads, remove the WWW client
ID and redeploy WWW. Removing the writer IDs stops future uploads after redeploy.

For initial copy or repair, send an authenticated `POST` to the API's
`/api/internal/cron/publish-price-list` with the existing cron bearer token.
Use an empty body. Only `GET` publishes a new price list. Each POST verifies
up to eight public-service publications in descending ID order. Pass the
returned `next` as `?before={next}` until null. Retry a failed page with
the same cursor. A mismatch fails the page without replacing the blob.
Replay from the start to verify the IDs and zero new creations on an unchanged
archive. Compare public download bytes, attachment names and cache headers,
and confirm the WWW log entry `Served published price list from Azure` on an
uncached request. A successful response alone may reflect fallback.

## Validation

```sh
pnpm --filter @gredice/js exec node --import tsx --test src/pricing/anchorPrice.unit.ts
pnpm --filter @gredice/storage test:node tests/entityPriceHistoryRepo.node.spec.ts tests/entityAnchorPrice.node.spec.ts tests/priceListCsv.node.spec.ts tests/publishedPriceListsRepo.node.spec.ts
# Requires local redis-server and redis-cli for the cross-deployment test.
pnpm --filter @gredice/storage test:node publicCatalogPriceHistory.node.spec.ts publishedPriceListCache.node.spec.ts priceListBlob.node.spec.ts
pnpm --filter www test:pricing
pnpm typecheck --filter www --filter garden --filter @gredice/game --filter @gredice/ui
pnpm --filter api exec next typegen
pnpm --filter api exec tsc --noEmit --pretty false
```
