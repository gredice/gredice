# Public structured data and indexing

[Issue #2580](https://github.com/gredice/gredice/issues/2580) · Checked 18 December 2026 against the public site and the local production build. [Service facts](public-service-facts.md) are the source for pricing, pickup and delivery.

| Route | Public inspection before release | Local production build |
| --- | --- | --- |
| `/` | Organization and SoftwareApplication | Adds WebSite and the partner-grown garden Service |
| `/cjenik`, `/podignuta-gredica`, `/sjetva` | Service and navigation coverage needed | Garden or sowing Service with visible breadcrumbs |
| `/dostava`, `/dostava-povrca-zagreb` | No JSON-LD | Delivery Service and breadcrumbs. The Zagreb page requires an indexable self-canonical published route |
| `/biljke` | ItemList | Preserves the list and adds a visible trail |
| `/biljke/rajcica` and variety pages | Existing Product and BreadcrumbList | Retains the shared planting price, stock and refund rules |
| `/kalendar-sjetve` | Existing trail | Redirects to the [Plants calendar](regional-sowing-calendar.md), which uses the archive trail and canonical |
| `/savjeti` | Advice hub | BreadcrumbList matching the visible trail |

The five priority pages (home, plant archive, tomato, prices and Zagreb delivery) returned their main heading and canonical in HTML. After release check each in Search Console for the most recent crawl, indexed status, Google-selected canonical and field experience.

## Decisions

- Use one public company ID, `https://www.gredice.com/#organization`. The website, application and services reference this company. A registered office or timed pickup location does not establish a public shop. Leave out LocalBusiness, public opening hours and invented grower addresses.
- The partner OPG grows the crops. Delivery covers Zagreb and eligible Croatian addresses up to 100 km by road from HQ. A geographic circle or a single shipping charge would misstate the rules. Only the delivery services describe delivery coverage.
- The visible trail and BreadcrumbList share the same labels and canonical www links. The current item has no link. The garden service has one ID across home, raised-bed and price pages.
- A priced planting uses EUR per `sadnja`. An unavailable planting retains its price with OutOfStock. Without a usable price it becomes WebPage/Thing. The [refund page](https://www.gredice.com/povrati-i-povrat-novca) explains the 30-day claim window. Physical return methods do not apply.
- The news templates expose a publication date and social image but lack a verified author in the public view. Preserve their current metadata. Add Article or BlogPosting only with a real byline, published and updated dates and a canonical public image. Do not label catalogue or calendar pages as articles.

## Validation

- Google’s live tomato test found three valid items. It also flagged `KeepProduct` as an invalid optional return method.
- The updated snippet retained three valid items and removed the enum error. Optional omissions include shipping details, a physical return method, reviews and aggregate ratings. No unsupported promises were added.
- [Schema.org validator](https://validator.schema.org/) accepted the proposed WebSite and four Service snippets with zero errors and zero warnings. The live homepage application graph also had zero errors and warnings.
- Repeat `pnpm --filter www test:seo`, `pnpm --filter www test:plant-catalogue` and `pnpm --filter www test:public-html --grep 'public schema'`. After deployment, rerun both external validators on public URLs and compare the rendered trails with the scripts. The pre-release snippet results only cover the tested markup.
