# Organic acquisition and first plantings

[Tracking #4786](https://github.com/gredice/gredice/issues/4786)

Keep Search Console exports, search queries and commercial results in the private reporting workspace. Compare Croatia web results for the latest 90 complete days with the previous 90. Review property and device totals separately from exported landing pages. Use the query filters containing and excluding “gredice” as a brand proxy. The term also occurs in generic gardening searches. Leave suppressed and unmatched traffic unclassified. Compare matching seasonal windows when available.

## Repeat the report

1. In Search Console, select web results for Croatia and the completed Monday–Sunday week. Enable clicks, impressions, CTR and position. Export CSV in English. Verify the dates and country in `Filters.csv`. The report reads only `Pages.csv` and rejects exports at the 1,000-row cap. For the 90-day comparison use the same filters and the comparison option.
2. In Gredice Production on PostHog, export the following query to CSV. These are counts of handoffs, including multiple visits. No per-person matching between systems is needed.

```sql
SELECT toString(toMonday(toTimeZone(timestamp,'Europe/Zagreb'))) AS week,
    properties.page_group AS page_group, properties.channel AS channel,
    countIf(event='content_cta_clicked') AS cta_clicks,
    countIf(event='garden_app_started') AS app_starts
FROM events
WHERE event IN ('content_cta_clicked','garden_app_started')
  AND properties.deployment_environment='production'
  AND timestamp >= now() - INTERVAL 180 DAY
GROUP BY week,page_group,channel
ORDER BY week,page_group,channel LIMIT 2000
```

3. Run from the repository root with a read-only database environment. Use the first fully instrumented date for `--launch`. The command uses Zagreb week boundaries for the database and PostHog. Search Console dates stay in their reporting timezone. The Google figures are Croatia-only. The funnel covers all eligible traffic without collecting location. Avoid dividing the two populations.

```sh
# A comparison needs no database.
unzip -p "$COMPARISON_ZIP" Pages.csv | pnpm --dir packages/storage exec tsx --conditions=react-server scripts/weeklyAcquisition.ts --search -

# A single completed week. Omit missing input flags, including launch before release.
unzip -p "$WEEK_ZIP" Pages.csv | pnpm --dir packages/storage exec tsx --conditions=react-server scripts/weeklyAcquisition.ts --week "$MONDAY" --search - --posthog "$POSTHOG_CSV" --launch "$FIRST_FULL_DAY"
```

The [shared classifier](../packages/js/src/acquisition/index.ts) maps landing pages to services, plants, seasonal guides, plans, proof, games or other. Missing attribution has its own unknown row. Only the organic row receives Google metrics. Null means missing or immature.

### Counting rules

- A configured public site keeps the first approved content key and channel per tab for 30 minutes. Paid campaign markers win over a search referrer. Internal clicks do not create campaigns. The garden consumes and removes the allowlisted fragment while retaining action parameters. The separate news deployment lacks the public site's PostHog provider. Its pages are grouped for search only.
- Browser opt-out, DNT and GPC suppress handoff. No new cookie, raw URLs, queries, referrers, emails, addresses or garden names enter these event payloads. PostHog receives a fresh ID for each click/start with profiles and geolocation disabled. A start means the garden app mounted with a valid handoff. Refreshing the cleaned URL does not add another start.
- The API records the first source against a namespaced SHA-256 digest of the authenticated user ID. Registration requires verified email, guest promotion or new OAuth signup. A row lock serializes retries. An OAuth callback may precede the source by up to 30 minutes. Missing sources stay unknown. Keep these records inside storage.
- The [read-only report](../packages/storage/src/repositories/acquisitionRepo.ts) ranks all historical cart-linked EUR plantings per account before selecting the week. It requires a paid matching variety and positive recorded cents. Carts, sunflower purchases, inventory and free orders do not count. The earliest account member supplies attribution. A later account membership change may affect that association.
- The first planting reaches fulfillment on the first recorded sowing for that planting. Cancellation, removal or replacement ends the match. Count payment and fulfillment in their own weeks. The conversion rate uses the share of registrations whose first paid planting followed within 28 days. It stays empty until the entire signup week has matured.

## Release log and reviews

- 17 December 2026 · [Homepage and service facts](https://github.com/gredice/gredice/pull/6341), interactive cover retained. Price list snapshot 88979 verified with `sadnja`.
- 18 December 2026 · Public FAQ 817 revision 7, baseline exports and index checks. Acquisition code and schema changes await release.
- At launch record the date, deployment commits for API, garden and www, and any pricing or editorial changes. Check a consented test journey and the first receipt of both PostHog events. Verify opt-out independently.
- Day 28 · Check indexing, mobile CTR, handoff volume and unknown share. Investigate gaps before evaluating conversion.
- Day 56 · Review the first four fully matured signup weeks and compare the same seasonal crops and devices.
- Day 84 · Compare successive mature cohorts and fulfillment delays. Annotate availability, planting windows and promotions. Prefer a year-over-year seasonal comparison when available.
