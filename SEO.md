# SEO Guide

Use this guide for public pages, metadata, structured data, canonical URLs, and sitemap behavior.

## Scope

SEO work primarily applies to:

- `apps/www`: public marketing, commerce, plant, block, recipe, legal, FAQ, contact, and content pages.
- `apps/status`: public status page metadata.

SEO usually does not apply to authenticated `garden`, `farm`, `app`, or API routes except for basic metadata and share previews where those apps already define them.

## Metadata

- Use Next.js `metadata` or `generateMetadata` in route files.
- Keep `metadataBase` aligned with the production domain already used by the app.
- Each indexable public page should have a specific title and description.
- Dynamic pages should derive metadata from the same data source used to render the page.
- Missing dynamic content should return the established not-found behavior instead of generic metadata.
- Public profiles (`/korisnici/[publicId]`) take their title, description and canonical URL from the profile the page renders. They stay out of the sitemap (`not-published`) and declare no `robots` rule of their own.
- Keep Open Graph and Twitter metadata consistent with page intent.

## Canonical URLs and routing

- Preserve canonical path handling in `apps/www/proxy.ts`.
- `apps/app` sets `metadataBase` to `https://app.gredice.com` in its root layout. Declare `alternates.canonical` per route (for example `/admin` on the admin dashboard page) rather than in a layout, so child routes never inherit a parent's canonical.
- Do not create duplicate public routes for the same content without a canonical strategy.
- Use stable slugs and aliases already present in directory/API data.
- Redirect outdated paths rather than rendering duplicate content when the app already has redirect/proxy conventions.

## llms.txt and llms-full.txt

- Keep `llms.txt` and `llms-full.txt` on the same canonical public domain as other SEO metadata (`https://www.gredice.com`).
- If `/.well-known/llms.txt` is provided for discovery, redirect it to the canonical `/llms.txt` path.
- Include only public, canonical, indexable resources; exclude private app routes, staging domains, and internal documentation.
- See `docs/llms-txt-policy.md` for ownership and inclusion decisions (GRE-335).

## Markdown page URLs

- Request a public content URL with `Accept: text/markdown` to read Markdown. Anonymous GET and HEAD use the same format preferences. HTML remains the default. If neither format is acceptable, the server returns 406.
- The homepage is also available at `/index.md`. Append `.md` to other public content paths, for example `/docs/api-versioning.md`. Keep these explicit URLs out of the sitemap and mark them `noindex`. The ordinary page URL stays canonical.
- Both forms use anonymous published content, including CMS pages and news. Keep the rendering fetch free of credentials and query parameters. Negotiated Markdown uses `Vary: Accept` and `Cache-Control: no-store`. Next.js manages HTML and Flight cache headers.
- API endpoints, private pages, draft previews, static assets and downloads keep their own behavior. See `apps/www/src/publicMarkdownPath.ts` for the public content policy.

### Count successful Markdown requests by crawler

Run this query in PostHog SQL to compare requests on ordinary page URLs (`negotiated`) with requests for Markdown URLs (`explicit`). Add `attributes['url.path']` to the selection and grouping for a page breakdown.

```sql
SELECT attributes['crawler.name'] AS crawler,
       attributes['page.delivery'] AS delivery,
       count() AS requests
FROM logs
WHERE service_name = 'gredice-www'
  AND timestamp >= now() - INTERVAL 7 DAY
  AND attributes['server.address'] = 'www.gredice.com'
  AND attributes['posthog.log_type'] = 'page_format'
  AND attributes['page.stage'] = 'response'
  AND attributes['page.format'] = 'text/markdown'
  AND attributes['http.method'] = 'GET'
  AND attributes['http.response.status_code'] = '200'
GROUP BY crawler, delivery
ORDER BY requests DESC
```

Crawler names come from user agents and can be imitated. `Other bot` groups unrecognized bot names and `Other` includes clients without a recognized crawler identity. Counts measure requests, including repeat visits. The format logs omit raw user agents, query strings, cookies and referrers. They exclude the renderer's own HTML fetch. HTML selections for crawlers and clients mentioning Markdown have `page.stage = selection` because the proxy cannot observe the final HTML status.

## Structured data

- Use structured data only when it accurately represents rendered page content.
- Existing product, operation, plant, sort, merchant return policy, and list pages should keep their schema.org data accurate.
- Inject JSON-LD through the existing structured data component pattern.
- Do not invent price, availability, review, or legal data for schema.
- Every `Product` must have a non-empty name and at least one valid `offers`, `review`, or `aggregateRating` property. Use `WebPage`/`Thing` for informational entities and `Service` for garden operations instead of creating incomplete Products.
- Keep unrelated catalogue entries as generic `ItemList` items. Google Product rich results are intended for pages focused on one product or its variants.
- Render public breadcrumb navigation with `PublicBreadcrumbs` so the visible trail and its Google `BreadcrumbList` JSON-LD always share the same labels and links. Breadcrumb trails must contain at least two items, use sequential positions, and give every non-final item an absolute canonical URL.
- `StructuredDataScript` validates every JSON-LD payload before rendering. Invalid payloads fail in development and CI; production omits and logs the invalid script instead of publishing it.
- Run `pnpm --filter www test:seo` for the fast structured-data contract tests. The sitemap-driven public metadata suite parses rendered JSON-LD on every generated public route.

## Sitemaps and tests

- `apps/www` serves the sitemap from `app/sitemap.ts` and robots rules from `app/robots.ts`. There is no generator and no file in `public/`.
- Nothing discovers routes automatically: a new public page must be added to the sitemap source model, or excluded by policy, or `pnpm --filter www test:sitemap` fails.
- Sitemap inclusion, exclusion and `lastmod` rules live in `apps/www/lib/sitemap/`; see `docs/sitemap-policy.md` for the policy and the page-level reasons (GRE-930).
- `lastModified` must come from content timestamps. Omit it when no reliable timestamp exists; never report build time.
- Removing a URL from the sitemap does not deindex it. Keep the page crawlable and declare `robots: { index: false, follow: true }` in its metadata instead.
- Run `pnpm --filter www test:sitemap` for the sitemap source and policy tests, and `pnpm --filter www sitemap:inventory` for the route-family inventory.
- Sitemap-driven test cases are populated by `apps/www/tests/populate-test-cases.ts`.
- Public route changes may require checking:

```bash
pnpm build --filter www
pnpm run test --filter www
```

- If a page should not be indexed, make that explicit through the app's metadata or sitemap config.

## Content quality

- Public copy should be useful, concrete, and consistent with nearby Croatian content.
- Headings should describe the page content, not internal implementation concepts.
- Images should represent the actual plant, block, product, recipe, operation, or Gredice concept when available.
- Images that can render in the first viewport (hero art, the homepage "Kako funkcionira" step images, FAQ category nav icons and the first FAQ category sections) use `loading="eager"` or `preload`; keep lazy loading for images below the fold.
- Avoid thin public pages that only wrap a component without meaningful metadata or content.
