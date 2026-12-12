# Autumn release · 12 December 2026

The [catalogue](https://www.gredice.com/blokovi) has **25 new individual decorations**. The first 24 retain their [original IDs and prices](receipt.json). The separately approved [chestnut cart](https://www.gredice.com/blokovi/kolica-s-pecenim-kestenima) is item **878**, priced at **110 sunflowers**. The [Croatian announcement](https://www.gredice.com/novosti/sto-je-novo/2026-12-12-25-novih-ukrasa-za-jesenski-vrt) describes these individual items.

The release owner chose to leave pack sales off and to limit purchase testing to isolated accounts. Pack access, offers, sale dates, event promotion and the private album remain off. The maple and other optional catalogue entries were excluded. The [first verification](README.md) records the physical phone and listening waiver, performance profile and original visual results.

## What was observed in production

1. API, Garden and WWW were ready on [the merged revision](https://github.com/gredice/gredice/commit/09168e1c0210ea83860c247eec0797671de9667f) before cart publication. All 11 [cart assets](../../chestnut-cart-2026/release-manifest.json) matched the reviewed hashes and totalled 325,192 bytes. The CMS draft and published row matched all 18 expected attributes.
2. The public block directory grew from 168 to 169 unique rows across four pages. All 25 IDs, prices and details matched. After the gallery refresh, all 25 cards showed the expected prices and links. Every detail page returned HTTP 200 with its label, description, cover metadata and canonical URL.
3. Chromium at 390 × 844 loaded the deployed Garden with a simulated account and the public directory. The five active groups showed 33 appearances of 25 distinct items at the correct prices. The night-only group remained hidden. No placement was submitted.
4. The [Kestenijada sample](https://vrt.gredice.com/kestenijada) showed five working catalogue links, made no private account or garden requests and offered no photo outside a configured window. The [weekly archive](https://www.gredice.com/novosti/sto-je-novo/tjedan/2026-12-07) linked to changelog entry 348. Its public API record, canonical page, 1920 × 1080 cover and four links matched.

The [follow-up receipt](follow-up.json) records the production readbacks and supersedes the first receipt's pack versions. The reviewed source fingerprint changed when the renderer and price inputs were updated. The pack contents and prices stayed the same. Adding the cart changed none of the other 168 rows and produced identical candidate bytes.

## Isolated purchase and ownership checks

The browser used a local production build of Garden, synthetic sign-in, a simulated clock and disposable PGlite. Intercepted requests ran the catalogue, purchase, inventory and placement handlers locally. This bypassed production authentication and transport. No live wallet, garden or inventory was changed.

| Disabled candidate | Contents at ordinary prices, one each | Total in sunflowers |
| --- | --- | ---: |
| Jesenski kutak | Grouped orange pumpkins, cream pumpkin, orchard crate, scarecrow | 230 |
| Šumski kutak | Mushrooms, medium stone, crescent leaf pile, fallen log | 125 |
| Topla večer | Blanket bench, tea table, enamel lamp, mauve asters | 275 |

- With sales off, all three purchase requests returned 503. With sales enabled only in the test process and the individual offers still disabled, each returned 409. Both cases preserved the balance.
- Only test copies were then made available. The browser checked each preview and its four lines, bought each pack twice, partially used it, reloaded and recovered a lost response. Six purchases took the test balance from 2,000 to 740. A simulated deadline blocked new purchases. The six receipts survived withdrawal, each with three units left after six total placements. Replaying all six placements preserved the result.
- After publication the service and storage checks used the 169-row directory. All twelve lines could be placed after withdrawal. Storage, retrieval, partial refunds and recycling passed. Buying the cart with the published row and retrying the same operation produced one debit, one placement and no crop operation.
- The pack storefront and inventory suites passed 29 browser checks. Repository tests covered owner changes, insufficient balance, stale prices, competing purchases, contention for the last unit and account and garden deletion. The individual purchase and refund suites passed all 16 cases against disposable databases.

## Optional features and recovery

The [maple](../../seasonal-maple-2026.md#12-december-2026-verification) stayed below the 150,000-triangle peak limit. Its highest observed peak was 147,848, down from 223,526. These are geometry counts. Device frame times and heat remain unmeasured.

All nine [Kestenijada](../../kestenijada-2026.md) browser cases passed with synthetic data. They covered day, dusk, night, mobile layout, missing offers, window expiry, local PNG download and cancellation, failure recovery and sharing the public permalink. No event dates were set.

If a listing is wrong, suspend new purchases for the affected entry, preserve its ID, assets, receipts and existing ownership, then refresh the directory, gallery and search. Check owner access and correct the announcement if availability changes. Keep the pack switches off. Any future sale requires a separate decision and fresh checks of the deployed versions, schema and ownership paths.
