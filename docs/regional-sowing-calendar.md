# Plants calendar

[Plants](https://www.gredice.com/biljke?pregled=kalendar) owns the calendar for continental Croatia. The list and calendar share one catalogue, variety search and month filters. Each row links to the plant entry for varieties and availability. [Garden advice](https://www.gredice.com/savjeti) collects seasonal guides and planting plans.

## Data and interpretation

The published directory `plant.calendar` supplies the year chart, date labels, month counts and plant entries. The current month uses `Europe/Zagreb`. Each plant counts once per month even if multiple activities match. The chart keeps fractional month boundaries and splits winter windows at the year boundary. Bar titles and screen reader labels give the activity and approximate dates without a separate view. Missing or invalid ranges are omitted. An empty cell gives no timing recommendation.

The former [five-crop pilot](https://github.com/gredice/gredice/issues/4790) had no recorded grower reviews. The archive presents indicative dates. It makes no claim of grower approval or guaranteed availability. Correct ranges in the directory. Before expanding coverage, confirm the region, variety and protected or outdoor conditions with growers and record attributable evidence and review dates. Never infer approval from a generic verification flag or update timestamp.

## Links and filters

`/kalendar-sjetve` redirects permanently (308) to `/biljke?pregled=kalendar`. Both CMS editing and the public catch-all reserve the old slug. `/biljke` stays canonical and is the only archive URL in the sitemap. Plant and variety updates revalidate the archive.

| Old `radnja` | Archive `aktivnost` | Meaning |
| --- | --- | --- |
| `propagating` | `sjetva-unutra` | Sjetva u zaštićenom prostoru |
| `sowing` | `sjetva-vani` | Izravna sjetva, or sadnja češnjeva for garlic |
| `planting` | `presadivanje` | Presađivanje |
| `harvest` | `berba` | Berba |

A legacy `mjesec` from 1 to 12 with no activity maps to `aktivnost=sve`. A month chosen on the archive defaults to `sijanje`, combining direct and protected sowing. Without a month the default view shows every plant. Activity-specific links filter the whole year. The `#tablica` fragment still targets the calendar.

## Checks

Run `pnpm --filter www test:plant-catalogue`, `pnpm --filter www test:regional-calendar`, `pnpm --filter www test:canonical-urls`, `pnpm --filter www test:sitemap` and `pnpm typecheck --filter www`. After building the site with the test catalogue, run `pnpm --filter www exec playwright test tests/regional-calendar.spec.ts --project=chromium`. Verify keyboard scrolling, accessible date labels, filters without JavaScript and switching views with a variety search.
