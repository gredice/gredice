# Autumn pilot QA · 12 December 2026

**[Final check](follow-up.md)** — The release grew to 25 individual decorations when the chestnut cart was approved separately. The [updated receipt](follow-up.json) records the cart, the published announcement and the three replacement candidate versions. Pack sales remain off. The first-batch results below preserve the original measurements.

The [pilot](../pilot-selection.json) covers 24 decorations from twelve families and three four-piece packs. The packs use ten new decorations plus StoneMedium and EnamelGardenLamp. The maple, bird feeder, pumpkin lanterns, ghost, web, hedgehog, chestnut cart and optional campaigns have separate acceptance criteria.

## First publication

The [catalogue](https://www.gredice.com/blokovi) now lists all 24 individual decorations at their reviewed prices. The [receipt](receipt.json) gives each ID, price, gallery link, model hash and the corresponding pack versions. The release owner approved the prices and waived physical-device and listening tests. No pack offers were installed, no campaign was activated and no real account was charged.

The [full workflow](https://github.com/gredice/gredice/actions/runs/48993296450) passed on `44e93a373` with 50 successful jobs and the API consumer types job skipped. The [fixture and reference changes](https://github.com/gredice/gredice/commit/baf376bf5a37ecd3171fe034fa26a943142e30fa) were tested separately. The API and WWW were on `6d5863b8a` and Garden was on `d965dcbe4` when the batch started. Later changes included raised-bed plant rendering, delivery, infrastructure and administration. None of the 421 reviewed pilot inputs differed from the tested revision.

1. A fresh CMS export produced the identical publication plan. The publisher verified all 283 deployed files (3,276,900 bytes) against the reviewed hashes and committed IDs 851–874 together. Refresh completed. A new read-only plan returned 24 no-ops.
2. The public block directory grew from 144 to 168 unique rows. Four pages of 50 or fewer rows and all 24 individual endpoints matched. The gallery initially served its older list. After invalidation of the two gallery path tags, all 24 labels, links and prices appeared. All detail pages returned HTTP 200 with matching titles, covers, descriptions and canonical links.
3. Chromium loaded the deployed Garden with a simulated account and real public directory requests. The ordinary decoration and pumpkin pickers exposed all 24. A 390 × 844 viewport showed all four active autumn collections with the correct placement prices. The two optional groups stayed hidden. No placement was submitted.
4. The public rows passed purchase, placement and retry checks against disposable PGlite accounts. A retry returned the same block with one debit. The three pack versions were derived from the published rows with no dates and sales off. Each passed disabled-offer rejection, two simulated purchases, partial use, reload, placement after withdrawal, replay, storage, retrieval, refund and recycling. These checks used private copies of the offers and a simulated clock.

| Prepared pack | Contents at ordinary prices | Sunflowers |
| --- | --- | ---: |
| Jesenski kutak | Orange pumpkin group, cream pumpkin, orchard crate, scarecrow | 230 |
| Šumski kutak | Mushrooms, medium stone, crescent leaf pile, fallen log | 125 |
| Topla večer | Blanket bench, tea table, enamel lamp, mauve asters | 275 |

The offline preflight confirmed the source, catalogue and recipes. It always leaves six external reviews open and exits with status 1. See [the preflight contract](../../autumn-release-preflight.md). The physical-device requirement was waived for this release. Live account acceptance and any pack launch remain separate work in [#4991](https://github.com/gredice/gredice/issues/4991) and [#5000](https://github.com/gredice/gredice/issues/5000). If a problem surfaces, suspend new purchases for the affected entries while preserving their IDs, assets, receipts and existing ownership. Refresh the directory, search and gallery, then check access for owners. Keep pack sales off.

### Original 24-item draft

U izborniku **Jesen** u [vrtu](https://vrt.gredice.com/) pronaći ćete 24 nova ukrasa. Odaberite bundeve za jesensku berbu, složite šumski kutak s gljivama i lišćem ili postavite klupu s dekom uz stolić za čaj. Svaki se ukras kupuje zasebno za 25 do 120 suncokreta. Kupljene ukrase možete koristiti i nakon jeseni. Sve ukrase i njihove cijene možete pogledati u [katalogu blokova](https://www.gredice.com/blokovi).

## What was measured

| Area | Evidence | Limits |
| --- | --- | --- |
| [Production profile](#production-profile) | All 18 scenarios passed the existing budgets, scene census, screenshot witness and comparability checks. | Local production build with a normal camera. Some items are outside its view. |
| 2D overview | The built Garden route decoded all 26 top-down assets at each of four rotations. The wheelbarrow, log and bench each spanned the correct two cells. The HUD, pan and rotate test also passed. | Chromium with a mock account, pilot fixture and sandbox block data. |
| Seasonal behavior | 127 of 128 targeted Chromium cases passed on Metal. The partial-snow image differed by 1,577 pixels there and passed on the standard SwiftShader backend with the existing reference and threshold. | Includes early through late autumn, winter, part surfaces, overlapping foliage, lids, multi-cell rotation, picking, photo cleanup and reduced motion. |
| Audio | The automated suite exercised wind, rain, leaf rustle and footsteps, including mute, visibility and resource cleanup. | The release owner waived physical phone and listening checks. Touch comfort, heat and speaker and headphone quality remain unmeasured. |
| Purchase and placement | The local purchase service debited once and placed one exact decoration after a retry for each of the 24 draft identities. Disposable storage tests covered receipt replay, concurrent last-item placement, expiry, partial use, reload, repeat purchase and refund. | Isolated test accounts and balances. These checks do not certify live customer transactions. |
| Pilot visuals | All 172 checks passed on replay with Chromium SwiftShader, covering 36 harvest views and 136 checks for the other eight families. There are 140 still-image comparisons and 14 additional weather captures for review. | The reference images are local component captures. Storefront previews, reviewed fingerprints and catalogue covers are separate inputs. |

## Production profile

Both the served build and harness were clean at [44e93a373](https://github.com/gredice/gredice/commit/44e93a373b4a57ce11b6cd3ae509a0add60579a1). The [full CI run](https://github.com/gredice/gredice/actions/runs/48993296450) targets this same Garden and WWW revision. The API deployment at review was [8f5a03ebb](https://github.com/gredice/gredice/commit/8f5a03ebb4a91702f2aa92019eec96588e04ac61). The subsequent change in Garden was plant rendering. The source fingerprint for catalogue publication was unchanged.

All three production projects subsequently moved to [3d295f7c0](https://github.com/gredice/gredice/commit/3d295f7c0dcdbb1e84aba1cf9069001b7253c0c4). The intervening changes affected administration, storage queries for accounts, notifications, analytics and raised-bed diaries, CI and a palette test. The pilot renderer, assets, publication scripts, recipes and purchase code were unchanged.

[Reproduce the 18 cases](../../autumn-launch-profiling.md) using Node 26.13.1 and Chromium 151.0.7922.34 on macOS arm64, Apple M4 Pro, ANGLE Metal. The run started on a local build with external data disabled. Each case used five seconds of warm-up and five seconds of sampling. Low and constrained cases emulate mobile conditions.

| Scenario | Effective DPR | Frame p95 (ms) | Max frame (ms) | Long tasks | Draws/frame | Triangles/frame |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| small early sun low | 1 | 20.8 | 40.7 | 0 | 41.4 | 17183 |
| small early sun constrained | 1 | 26.1 | 27 | 0 | 35.4 | 16318 |
| small early sun high | 2 | 26.1 | 160.5 | 2 | 64.9 | 32364 |
| medium mid cloud low | 1 | 25.6 | 41 | 0 | 27.3 | 19418 |
| medium mid cloud constrained | 1 | 26.2 | 26.3 | 0 | 27 | 21696 |
| medium mid cloud high | 2 | 26.2 | 33.3 | 0 | 65 | 40368 |
| dense late wind low | 1 | 26.1 | 50.1 | 0 | 28.4 | 19811 |
| dense late wind constrained | 1 | 26.1 | 48.3 | 0 | 31 | 25325 |
| dense late wind high | 2 | 26.1 | 52.7 | 0 | 71.4 | 53250 |
| medium mid rain low | 1 | 25.4 | 30.5 | 0 | 43.7 | 20104 |
| medium mid rain constrained | 1 | 26.1 | 76.4 | 0 | 47.7 | 24826 |
| medium mid rain high | 2 | 26.2 | 36.9 | 0 | 71.2 | 43069 |
| dense winter snow low | 1 | 26.1 | 26.3 | 0 | 43.9 | 39451 |
| dense winter snow constrained | 1 | 26.2 | 26.3 | 0 | 44.1 | 39543 |
| dense winter snow high | 2 | 26.1 | 26.3 | 0 | 96.6 | 88379 |
| small mid night low | 1 | 26.1 | 31 | 0 | 43.2 | 15044 |
| small mid night high | 2 | 26.1 | 34 | 0 | 94.8 | 34463 |
| dense late wind constrained reduced motion | 1 | 26.9 | 43.5 | 0 | 30.7 | 25103 |

Five cases logged WebGL program warnings with no page errors. In a separate diagnostic, two of ten normal runs produced 36 warnings. Delaying disposal of unused programs until compilation completed produced none in ten runs. The timing points to shader disposal during loading. That experimental change was confined to the diagnostic browser. No renderer lifetime or performance budget was changed.

## Reproducing the image comparisons

Run the individual `apps/garden/playwright.<family>.config.ts` configurations. For example, `pnpm --filter garden exec playwright test --config=playwright.harvest-pumpkins.config.ts --project=chromium-webgl --update-snapshots=none` uses the reviewed screenshot directory for that family. Use the same backend when comparing pixels. An independent remount test in `stars-depth.spec.tsx` checks that the same seed reproduces the sky and another seed changes it.

The fixture fixes only the star field. Ordinary gardens still choose a random pattern. The tests inspect geometry, supports and picking separately from images. They compare model counts with each family’s release manifest, verify scene-level rain and check for duplicate wet overlays. Moving precipitation and bat shots go to the test output during comparisons. Explicit snapshot updates also store these for visual review.

## Separate work

The optional Chromium SwiftShader replay passed 118 of 119 cases. It used the same updated fixtures and image comparison rules as the pilot. Optional catalogue entries remain outside the publication plan.

| Family | Checks passed | Scope |
| --- | ---: | --- |
| Bird feeder | 17/17 | Side by side with BirdHouse, supports, weather and picking |
| Pumpkin lanterns | 20/20 | Both faces, shared light caps and ownership after expiry |
| Ghost and web | 18/18 | Opaque geometry, picking and post-event use |
| Hedgehog | 25/25 | 17 shelter checks, five lifecycle checks and three animation close-ups |
| Chestnut cart | 17/17 | Cart geometry, visibility, supports and picking |
| Maple | 21/22 | All seasonal views and the low-quality grove passed. The high-quality grove failed. |

The high-quality maple grove reached 223,526 triangles during the initial shadow pass against the 150,000 limit. The final five frames each used 90,956 triangles on Metal and 90,636 on SwiftShader. See [the subsequent grove measurements](../../seasonal-maple-2026.md#12-december-2026-verification) for the fix in [#4967](https://github.com/gredice/gredice/issues/4967).

The [Kestenijada page](https://vrt.gredice.com/kestenijada) went from one to four working offers out of five. The chestnut cart is outside the 24-item plan. The album requires separate rewards and dates. Pack sales and the album remain disabled.
