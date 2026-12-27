# Plants calendar

[Plants](https://www.gredice.com/biljke?pregled=kalendar) owns the calendar for continental Croatia. The list and calendar share one catalogue, variety search and month filters. Each row links to the plant entry for varieties and availability. [Garden advice](https://www.gredice.com/savjeti) collects seasonal guides and planting plans.

## Data and interpretation

The published directory `plant.calendar` supplies the year chart, date labels, month counts and plant entries. The current month uses `Europe/Zagreb`. Each plant counts once per month even if multiple activities match. The chart keeps fractional month boundaries and splits winter windows at the year boundary. Bar titles and screen reader labels give the activity and approximate dates without a separate view. Missing or invalid ranges are omitted. An empty cell gives no timing recommendation.

The [grower review](https://github.com/gredice/gredice/issues/4784) covers tomato, lettuce, spinach, lamb’s lettuce and garlic. The dates are indicative. The public plant and variety views use the same annual ranges, labels and accessible descriptions as the archive. A variety inherits the crop’s dates. The garlic sowing interval represents planting cloves. Availability is checked separately.

The harvest card shows the months from `calendar.harvest`. If no valid dates exist, omit the card. The growth chart models successive phases starting today. The directory describes `harvestWindowMin/Max` only as days. Never turn these values into a countdown to the first harvest. Confirm the start event, variety and harvest stage with the grower before adding such an estimate.

## Publishing evidence

1. Record the grower, role, review date, region, sources, growing method and cultivar exceptions in [#4784](https://github.com/gredice/gredice/issues/4784). Check the [field estimates and physical spacing](public-service-facts.md#directory-and-grower-review) separately. Make approved corrections as directory revisions and keep the original records.
2. For a full calendar review, verify all four activities, including missing intervals. Add one current entry per crop to `calendarReviews` in [plantEvidence.ts](../apps/www/lib/plants/plantEvidence.ts). Use the stable plant ID, public HTTPS source, scope, actual `reviewedOn` and the next `reviewBefore` date. Dates use YYYY-MM-DD in Zagreb. Calculate `calendarDigest(plant.calendar)` from the approved directory revision. A changed, invalid, empty or expired calendar has no review attribution. Review before each growing season.
3. Keep field observations independent of calendar approval. Add authorized public text to `observations` with the plant ID, observation date, location, author, reviewer, role and review date. Include only explicitly authorized photos, with a static import, descriptive alternative text and credit. Keep drafts, private source material and consent records out of the web bundle. The page omits the entire section when there are no eligible records.
4. Verify the archive and crop after deployment, including the review date and source. A plant review does not certify individual varieties. Revalidate plant pages after a directory change, review expiry or guide withdrawal. No generic verification flag or edit timestamp confers calendar approval.

## Links and filters

`/kalendar-sjetve` redirects permanently (308) to `/biljke?pregled=kalendar`. Both CMS editing and the public catch-all reserve the old slug. `/biljke` stays canonical and is the only archive URL in the sitemap. Plant and variety updates revalidate the archive.

| Old `radnja` | Archive `aktivnost` | Meaning |
| --- | --- | --- |
| `propagating` | `sjetva-unutra` | Sjetva u zaštićenom prostoru |
| `sowing` | `sjetva-vani` | Izravna sjetva, or sadnja češnjeva for garlic |
| `planting` | `presadivanje` | Presađivanje |
| `harvest` | `berba` | Berba |

A legacy `mjesec` from 1 to 12 with no activity maps to `aktivnost=sve`. A month chosen on the archive defaults to `sijanje`, combining direct and protected sowing. Without a month the default view shows every plant. Activity-specific links filter the whole year. The `#tablica` fragment still targets the calendar.

The calendar and pilot pages use the same `getPublishedAdviceGuides` selection as the advice hub. The calendar links seasonal guides and the published planting plan. Each pilot links the plan and its matching symptom guide. Only published, canonical, indexable entries with the matching advice topic qualify. Check links after publication under #4791, #4792 and #4798. Keep unpublished destinations out of navigation.

## Checks

Run `pnpm --filter www test:plant-catalogue`, `pnpm --filter www test:regional-calendar`, `pnpm --filter www test:canonical-urls`, `pnpm --filter www test:sitemap` and `pnpm typecheck --filter www`. After building the site with the test catalogue, run `pnpm --filter www exec playwright test tests/regional-calendar.spec.ts --project=chromium`. Verify keyboard scrolling, accessible date labels, filters without JavaScript and switching views with a variety search.
