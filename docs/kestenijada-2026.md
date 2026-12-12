# Kestenijada public garden example (#4997)

[Kestenijada](https://vrt.gredice.com/kestenijada) is an evergreen example
linked from the [autumn announcement](https://www.gredice.com/novosti/sto-je-novo/2026-12-12-25-novih-ukrasa-za-jesenski-vrt)
and the [pumpkin trail](https://vrt.gredice.com/staza-bundeva). It shows a
chestnut cart and four other decorations. Visitors can change the lighting,
follow individual catalogue links or share the public example. The Garden
homepage has no promotion for this page. Event scheduling and photo capture
have been retired.

## Scene

`@gredice/js/kestenijada` defines a 4×4 grass surface with four StoneWalkway
pieces in column x2. The five individual decorations occupy seven cells.

| Decoration | Origin x/z | Rotation | Occupied cells |
| --- | --- | --- | --- |
| ChestnutRoastingCart | 0/3 | 0 | 0/3, 1/3 |
| GardenTeaTable | 0/1 | 0 | 0/1 |
| AutumnBlanketBench | 3/1 | 1 | 3/1, 3/2 |
| HarvestCrateOrchard | 3/3 | 0 | 3/3 |
| WoodenHandLantern | 1/1 | 0 | 1/1 |

The grass and path are scenery. Cells 0/2 and 1/2 leave a clear approach to
the cart. The scene uses translation (-2, 0, -2) and grass support height 0.4.
Entity components apply each footprint offset once, including +0.5X for the
cart and +0.5Z for the rotated bench. Model metadata supplies the spans. Static
variant decoding rejects any model that requires an unspecified appearance.

**Dan** is the default view. **Sumrak** and **Noć** change the lighting.
Sound and weather stay off. Mobile uses low quality and zoom 53. Desktop
uses zoom 80 with a maximum 780 × 600 viewport. The viewer keeps display
metadata with negative IDs and zero prices in its own cache so the scene
can render independently of catalogue availability.

## Individual offers

The five scene items and the separate **Kolekcija Kestenijada** list use the
published block directory. The collection appears only when the cart is
eligible. Each link requires a unique positive ID, a unique model name, a
positive price and an unambiguous WWW alias. The alias uses the stored slug
or a slugified label. Eligibility also checks decoration type, functional
flags and the displayed item's footprint.

Night-only availability follows the server time at the default garden
location. The viewer checks it at minute boundaries independently of the
selected lighting. Unavailable items say “Trenutačno nije u ponudi”. If the
directory request fails, the page hides offer links and shows **Pokušaj ponovno**.

## Sharing and privacy

**Podijeli primjer** opens native sharing or copies the canonical URL
`https://vrt.gredice.com/kestenijada` to the clipboard. Sharing requires
an explicit click and excludes query parameters, fragments and visitor data.
Viewing the scene creates no garden, account, purchase or placement.

The public provider branch preserves Nuqs and theme providers while omitting
authentication, temporary login and private notifications. The pathname
boundary uses Suspense for Next.js prerendering. `PublicGardenViewer`
receives authored stacks without customer garden metadata or presence.
Scene assets resolve relative to the app origin, including preview deployments.
**Otvori vrt** opens the normal Garden sign-in or guest experience.

## Validation

Run the focused checks from the repository root.

```sh
pnpm --filter @gredice/js exec tsx --test src/kestenijada/kestenijada.unit.ts
pnpm --filter @gredice/game unit src/kestenijada/kestenijadaScene.unit.ts src/hud/blockAvailability.unit.ts src/gardenOverview2DBundleBoundary.unit.ts
pnpm --filter @gredice/game --filter garden --filter www typecheck
pnpm --filter garden exec playwright test --config playwright.kestenijada.config.ts
pnpm --filter garden build
pnpm --filter garden exec playwright test --config playwright.kestenijada-route.config.ts
```

The WebGL tests check day, dusk, night, mobile rendering, missing items,
directory retry, lighting-independent availability and public sharing. The
four scene captures require a clean source checkout for their provenance.

The dedicated `kestenijada route` CI job starts the built app on loopback
port 5486 by default. `GREDICE_KESTENIJADA_TEST_ORIGIN` can select another
local HTTP origin. The browser supplies a synthetic catalogue and auth
responses. Tests check direct public navigation, same-origin models, the
absence of private reads and homepage promotion, guest sign-in and browser
Back to the sample. Unexpected server-side block directory reads fail the test.

## Historical evidence

The [December release receipt](autumn-release-2026/2026-12-12-qa/follow-up.md)
verified all five public links. Its isolated event and photo checks describe
the implementation before retirement. No promotion window was set.

The [archived captures and source hashes](kestenijada-2026/evidence.json)
record the original day, dusk, night and mobile views. The measurements
cover decoration geometry and screen bounds. Renderer counters from these
captures do not measure physical device performance. The checkpoints below
refer to the code, tests and fixture settings at their recorded revisions.

### Integration provenance

The original checkpoint `d0fee5e13a2230d160c723a4ea65e52d1c285d83` and its
nine capture/evidence files are archived without changing bytes in
`docs/kestenijada-2026/original-d0fee5e13/`. Fresh six-case browser captures on
the #4992 renderer parent `f97ddf38b6009103819902f9494a0fd5e2f28286` produced
byte-identical day/dusk/night/mobile PNGs, identical decoration world/screen
bounds and identical viewport sizes. This carries Astra's pixel review forward
without claiming a new, different visual approval. The recorder also pins the
extracted `orthographicCameraFit.ts` and `EntityPreviewContext.ts` inputs.

Final UI parent `9b9df59b18d98c4d2e98642d77f5d84504bc04d4` adds only two
test repairs to that verified renderer source. The typed private photo account
fixture now matches the actual current-account/balance response (including
sunflower history); all five existing photo/WebP regressions pass. Its initial
failure reproduced on exact parent f97 before any capture began, so the fix is
in the UI parent rather than an event workaround. No waits or privacy assertions
were relaxed. Final consumer typechecks and the selected-input readback verify
the restacked event. The evidence JSON distinguishes capture commits, final
integration parent and current byte bindings.

### Original route CI registration

The original Garden CI job used a simulated event and local directory API
to verify discovery, direct navigation, same-document transitions, model
origins and privacy. The recorder pinned those fixture and registration
changes separately and retained the original capture commits and geometry.

### Activity and trail stack recapture (2026-10-03)

Four fresh day/dusk/night/mobile-low captures were produced from clean
`6f7d5700a5426282d78b417908da9ce2ce6b0e00` (tree
`b783e17be5439ee9ebe7dc10dccf87b7653a568d`), above activity/trail source
`9d2e437c12aee7bf84422b2ead4aeec860181c3b`. Their JSON records now contain
that actual source/tree and empty scoped capture-input status. All four PNGs
are byte-identical to the previous and original authored captures; all other
JSON fields are also unchanged. Existing visual approval is retained without
claiming another image review.

`pre-activity-stack/` preserves the previous current evidence and all four
JSON/PNG pairs. Current `evidence.json` records the fresh capture separately
from those historical capture/rebase commits, with a hash link to the archived
record. `activity-stack-recapture.json` records comparisons, commands and local
log hashes. Selected pins now include the changed shared night-light wrapper,
its helper/provider and pumpkin override context. These are bounded source
identity checks, not a complete renderer graph or performance proof.

The six component cases pass, including the public private-request fence,
mobile directory recovery and local-photo cancellation/retry. The built Garden
app and dedicated actual-route/privacy case pass. Root navigation generated
remote block-thumbnail 404 diagnostics, while the captured scene models/assets
were local and all privacy assertions passed. No live data, campaign config,
model/Blender/GLB sources or renderer behavior changed in this evidence work.
Physical devices, deployed asset/catalogue verification and publication remain
separate release gates.

### Functional CI lifetime correction (2026-10-04)

The ordinary WebGL project inherited a ten-second test lifetime, while the
existing dedicated Kestenijada suite allowed 120 seconds. A local run on clean
`22e48526d2b5f7e03386cb6540733386296c92db` reproduced the last photo regression
failing after 10.6 seconds: the third fresh capture still showed “Pripremamo
fotografiju…” when the test deadline aborted its wait for the PNG link. The
injected encoding failure and held-encoder cancellation had already completed.
The 60-second expectation timeout could not extend the shorter test lifetime.

Clean source `6d27794cc6f5c50a95e74916d6c9b5ff5959eff3` (tree
`be3c21454a61edc2659fb1c6fae0882eb513d266`) sets the spec's functional lifetime
to the existing 120-second dedicated value. Every scene, privacy, photo and
late-result assertion remains unchanged, as do snapshots and performance
budgets. All six cases pass in the ordinary project in 29.2 seconds, with the
last photo case taking 10.7 seconds. A separate dedicated run passes all six
cases in 29.0 seconds and produces four fresh captures stamped with that actual
clean source identity. Both runs use one worker and zero retries.

All four fresh PNGs, world/screen bounds and viewports match the previously
approved packet exactly. `pre-functional-ci-lifetime/` preserves its nine files
byte-for-byte; the existing activity-stack report and older archives retain
their original provenance. Current `evidence.json` links the archived packet
and records the fresh functional-CI capture. The existing recorder regenerated
all 68 selected pins; only the test and four capture JSON source stamps changed.
[Before/after and parity record](kestenijada-2026/functional-ci-recapture.json)
contains actual source identities, durations and local log checksums. No new
visual review is claimed for unchanged images.

The separate ignore correction declares Vercel 62.2.0's literal `.env*` pattern
and preserves `.env.example`, preventing environment pulling from changing the
tracked Garden ignore file before the strict capture-source check. The CI log
recorded that rewrite followed by four immediate capture failures, but job
cancellation prevented an exact error summary or Garden report artifact. The
local before/after result above establishes the last photo deadline failure;
it does not establish a fresh Ubuntu CI pass. This follow-up performs no new
route, live, deployed-asset, purchase or physical-device acceptance.

The strict existing repository reader independently verifies 68 unique current
path/hash/size pins, four matching clean source records and the archived-proof
hash link. Scoped Biome and diff checks pass. Garden’s normal incremental
typecheck retained the parent’s stale typed-route diagnostic;
`pnpm --filter garden exec tsc --noEmit --incremental false` passes without
source changes. Both logs are retained in the before/after record.
