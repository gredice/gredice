# Autumn starter-pack preparation (#4991)

[Autumn retirement](autumn-release-verification-2026.md#retired-promotions) excludes all three product IDs from offers and new purchases. The output is for historical review and regression tests only.

This is an offline development preparation tool, not a published catalogue. It produces three immutable **draft** snapshots with **sales disabled**, using a supplied read-only export of the published block directory. It never queries a directory, connects to storage, changes an environment variable, creates a migration, deploys assets or publishes products. Existing catalogue and rollout defaults remain empty/off.

| Product ID | Croatian name | Exact reviewed arrangement | Included quantities |
| --- | --- | --- | --- |
| `autumn-harvest` | Jesenski kutak | harvest-corner | One each: HarvestPumpkinGroupOrange, HarvestPumpkinSquatCream, HarvestCrateOrchard, GardenScarecrow |
| `autumn-woodland` | Šumski kutak | woodland-path | One each: WoodlandMushrooms, StoneMedium, AutumnLeafPileCrescent, FallenLog |
| `autumn-evening` | Topla večer | evening-seat | One each: AutumnBlanketBench, GardenTeaTable, EnamelGardenLamp, AutumnAsterPotMauve |

Each pack contains four pieces. Grass, trees, pine and stone walkway shown in the examples are scenery and are excluded from the purchase. All appearances are exact static model identities with `variant: null`; the appearance codec must accept that selection. Named colours are not numeric appearance overrides. Components remain individually purchasable through the existing storefront.

## Input and command

Supply a local UTF-8 JSON **array** from the published `/api/directories/entities/block` response (not sandbox/internal fallback data). Export retrieval and later deployment verification are separate, authorized read-only steps. No IDs or prices are supplied by a seed or recipe. The input must be a regular file up to 10 MB, with at most 10,000 rows. IDs must be positive directory integers; identities and model names must be unique. All twelve included rows must resolve as eligible decorative blocks, with positive integer sunflower prices, no raised-bed/recycler functions, no night-only or water placement, and exact non-stackable reviewed footprints (FallenLog and AutumnBlanketBench 2×1, other included pieces 1×1).

Run from the repository root, using a **new** output directory:

```bash
pnpm --filter api prepare:autumn-packs /absolute/published-blocks.json /absolute/new-review-output
```

Success creates `draft-catalogue.json` and `report.json`. A blocked directory writes only `report.json`, lists every missing model and exits nonzero. Invalid JSON or changed reviewed inputs abort before output. Existing output directories are refused. The generated catalogue is a review artifact; the tool never installs it into `GREDICE_GARDEN_PACK_CATALOGUE_JSON`.

`report.json` includes the export SHA256, preparation time, snapshot versions and pinned preview/model/runtime evidence. The preparation timestamp and unrelated export timestamps are outside the immutable version digest. `ready` describes directory/evidence preflight only; it does not prove deployed runtime assets, public sale readiness or live purchase acceptance.

## Price, ownership and version identity

Charge is the sum of current positive individual prices times exact quantity, with no discount. Every unit freezes its full individual paid allocation and the same recycling value, matching ordinary full-price recycling. Allocations must sum to the charge; overflow or malformed quantities fail validation. Refunds use unused paid allocations, season expiry retains owned units, garden deletion recycles placed units once, and account deletion detaches the owner while retaining audit. These are existing shared-contract policies, not new economic mechanics.

A stable product ID identifies the recipe. Its version ID is that ID plus a full SHA256 of canonical JSON containing the entire immutable snapshot (except its own version ID) and reviewed evidence. Object keys are sorted by code-point order, arrays retain authored order/unit ordinals. Changing an entity ID, model, fixed appearance, quantity, allocation/price, policy, text, preview, snapshot publication/window or reviewed model bytes yields a new version. Promotion from draft to published therefore requires a new version; offer-level sales flags/windows can change separately. Existing version registry guards still reject altered snapshots under a reused ID.

## Reviewed-input boundary

`@gredice/js/autumnArrangements` owns the renderer-free placement/quantity manifests; the game preserves its existing export and runtime-name compile check. API preparation never imports game renderers or the client package.

The tracked `apps/api/lib/garden/autumnStarterPackEvidence.reviewed.json` was pinned from reviewed capture input commit `c48974bd2e21316ae5c3034b9d305350aa479cd4` and final capture-record commit `deca1575e69ddc52eb2f3ff89ca3333b714239fd`. These commits are provenance, not runtime Git dependencies. CLI/tests run in shallow checkouts or source archives using local files only. The API group-layout change was freshly recaptured from clean source `a78a73d11910690d511da631bf69ab35eec7d0b7`: three desktop/high tests regenerated 36 scene images and the three public previews. All public previews and every capture record excluding source identity are byte-identical to the original review; 35 of 36 ancillary images are byte-identical. Astra xhigh approved the sole ancillary change: six sky/background pixels from two tiny star specks, with garden, props, canopy, moon, framing and lighting unchanged. The original JSON records are retained under `docs/autumn-starter-pack-review-2026/original-c48974bd`, and the exact source/tree, before/after image hashes and command are in `docs/autumn-starter-pack-review-2026/group-placement-parent-recapture.json`. Low/static mobile captures retain their original source and were not relabelled as fresh.

The manifest keeps the original approval commits and records a separate `recapture.source` plus previous capture/preview hashes. The reader checks that the fresh capture JSON's source exactly matches that declared recapture, alongside all existing byte pins. Recapture evidence changes the immutable prepared product version; it never mutates an existing purchased snapshot.

The subsequent group-layout UI wrappers were independently recaptured from clean checkpoint `61fd90f03d0f738917acdc6ba20f75582ca9e95f`. All 36 desktop/high images, all three public previews and every non-source capture record field are byte-identical to the API refresh. Three existing runtime wrapper pins were regenerated from those inputs, and their new transitive `EntityPreviewContext.ts` dependency is explicitly pinned in all proofs. `docs/autumn-starter-pack-review-2026/group-layout-ui-recapture.json` records the exact comparison and command; `api-parent-a78a73d11/reviewed-evidence.json` preserves the preceding API review manifest. The original archived records and API recapture report remain intact. Later preview/HUD-only camera changes are not claimed as this capture's source; their listed input bytes must be compared before combining the evidence.

The private activity/public trail stack was freshly captured on 2026-10-03 from clean evidence-support commit `6f7d5700a5426282d78b417908da9ce2ce6b0e00` (tree `b783e17be5439ee9ebe7dc10dccf87b7653a568d`), above trail source `9d2e437c12aee7bf84422b2ead4aeec860181c3b`. Three desktop/high cases regenerated 36 images and three public previews: all 39 PNGs and all non-source JSON fields are byte-identical to the preceding review. Original approvals remain unchanged. The previous current manifest and three capture records are archived in `docs/autumn-starter-pack-review-2026/pre-activity-stack/`; `activity-stack-recapture.json` records actual source/tree, comparisons and byte pins. The changed `GardenNightLight.tsx` pin was checked against these captures, with explicit selected lighting-provider/registry/camera-frame dependencies and direct fixture/state/arrangement inputs added. This remains a bounded selection, not a complete renderer dependency graph. Six offline preparation cases, three isolated purchase/placement pipelines, the proof loader and three mobile/keyboard storefront reviews pass; ordinary discovery reports 910 tests in 91 files. Mobile/static captures remain original. As with each earlier refresh, these new preparation identities cannot replace an already purchased immutable version.

The reader compares current PNG/capture JSON, included and scenery GLB/Blender sources, renderer bindings, asset registry, direct model configuration/colour aliases and selected shared render/capture helpers to pinned SHA256s. The builder checks exact included/scenery quantities and every placement's identity, coordinates, rotation, role and width/depth against captured layout. New coordinates, quantities, geometry, aliases or colour settings cannot reuse the old approved PNG. Updated evidence requires a separately reviewed capture; there is no automatic regeneration/acceptance option. These selected-input checks do not replace a full browser recapture, physical-device QA or deployed-asset verification.

## Observed publication blocker and validation limits

The retained-matrix profiling work (#5067) recaptured all three desktop/high
arrangements from clean `86b6f4c438d3970f00e4229f4b40a82dd64b60fe`.
All 36 scene images and three public previews are byte-identical and decoded
pixel-identical; all non-source capture JSON fields match. The public previews
were also visually inspected. The 36 mobile images were retained unchanged,
not recaptured. `matrix-profile-recapture.json` records the comparisons and
selected Scene/shadow helper pins; `pre-matrix-profiling/` preserves the previous
manifest and capture records. This refresh changes no image, layout, catalogue
entry or purchased immutable version.

Passive-frame probe validation repeated the three desktop/high captures from
clean `146945bda31d46393100e3d6a81fe284fcb28f6a`. All 39 regenerated images
and non-source JSON fields again match exactly, and the public previews were
visually inspected. `passive-frame-recapture.json` records the two changed
selected renderer inputs and the matching publication source-pin updates.
It pins the exact preceding records to immutable commit `ee7cc45b7` and their
SHA256s; the private task archive also retains their verified original bytes.

The operation model cleanup retired eight unused 3D snapshot props. A fresh
Chromium desktop/high capture from clean `2b1c22774` reproduced all 36 scene
PNGs and three public previews byte for byte. The capture records differ only
in source identity. The [recapture record](autumn-starter-pack-review-2026/operation-model-cleanup-recapture.json)
pins the previous evidence, the removed models, and the updated asset
registry and generated model inventory inputs. The original mobile/low-static
captures retain their original provenance.

The party-toy art restyle (#5874) changes every rendered pixel, so all six
cases were captured again on 2026-11-27 from clean
`3c86ede47de0ae181db0ce5e22c422078f6e8e44` (tree
`44e609d1588601d0d6b365517f0cd1464251c076`), in a fresh clone with no
Playwright component-test cache: 36 desktop/high images, the
three public previews and, this time, the 36 mobile/low-static images, since
the old ones no longer showed the current art. A second run after deleting the
cache again, and a separate verification clone, reproduced them byte for byte.
Object identities, mesh counts,
layout and camera are unchanged; the art, lighting and projected bounds differ.
**These images are awaiting the owner's visual review. No review or approval
has been recorded yet.** The [recapture record](autumn-starter-pack-review-2026/party-toy-restyle-recapture.json)
lists every before/after hash and the refreshed model, renderer and
publication pins, including the twelve family manifests, the three pumpkin
sources and the now-versioned StoneMedium URL. It also pins 16 renderer files
that the restyle added as direct imports of already pinned files.
`pre-party-toy-restyle/` keeps the previous manifests and all six capture
records. The new evidence changes every prepared product version; purchased
snapshots keep theirs.

**Shader order fixed.** `Scene.tsx` (sky rim) and `Environment.tsx` (surface
gradient and shade veil) each install a patch into three.js
`ShaderChunk.lights_fragment_end` when their module loads, and the two do not
commute. They used to be appended in module load order, so the party-toy images
depended on `apps/garden/playwright/.cache`: a cache that also held the regular
component-test suite evaluated `Scene.tsx` first and changed 0.4–3.3% of each
image's pixels. Both now go through `installLitSurfacePatch`
(`packages/game/src/scene/litSurfaceShaderChunks.ts`), which always rebuilds the
chunk with the surface gradient first and the sky rim after it, the order the
app already used. A clean recapture from `a1edff3c8` reproduced all 72 scene
images and the three public previews byte for byte, and a desktop/high capture
whose cache held the whole suite reproduced its 36 images and the previews byte
for byte too. The capture records differ only in source identity. The
[recapture record](autumn-starter-pack-review-2026/shader-order-recapture.json)
pins the two changed chunk files and the new `litSurfaceShaderChunks.ts`, a
direct import of both. The images are the ones awaiting the owner's review
above; this refresh records no review. The capture no longer needs an empty
cache.

The stone terrain blocks now share a 2×2 slab grid with bevelled block edges,
and the hay, coconut and wood mulches were redesigned. The three arrangements
use other models. A fresh offline recapture from clean `03072850a` reproduced
all 72 scene images and three public previews byte for byte. Only source
identity changed in the six capture records. The
[recapture record](autumn-starter-pack-review-2026/terrain-art-recapture.json)
lists the refreshed evidence and pilot selection pins. The images still await
the owner's visual review.

The coconut and hay mulches and the watering can were restyled on 2026-12-01;
the wood mulch is unchanged. The three arrangements place no mulch and no
watering can. A fresh offline recapture from clean `9c3a9776b` reproduced all
72 scene images and three public previews byte for byte. Only source identity
changed in the six capture records. The
[recapture record](autumn-starter-pack-review-2026/mulch-watering-can-recapture.json)
lists the refreshed evidence and pilot selection pins. The images are the ones
the owner approved on 2026-12-01; this refresh records no new review.

The sparse tree and bush foliage was re-exported on 2026-12-01: the tree's last
leaves are now one dome on top of its limbs. Each arrangement has one scenery
tree and no bush. A fresh offline recapture from clean `26aae9510` changed the
24 late-autumn scene images, in the tree only; the other 48 scene images and
the three public previews are byte for byte the same. The six capture records
changed in source identity and in the tree's late-autumn bounds. The
[recapture record](autumn-starter-pack-review-2026/sparse-foliage-recapture.json)
lists every before/after hash and the refreshed Tree model, Tree source,
generated registry and pilot selection pins. **The owner chose the new shapes
from Blender previews but has not reviewed these 24 images; they await the
owner's visual review.**

The model LOD change was recaptured from clean `09bd15c62`. The arrangement
fixture renders each prop at its authored detail. All 72 desktop and mobile
scene images and all three public previews matched the previous PNGs byte for
byte. The six capture records changed only in source identity. The
[recapture record](autumn-starter-pack-review-2026/model-lod-recapture.json)
lists the renderer inputs and verified hashes. Owner review of the 24
late-autumn images remains pending.

The party-style frost (#5983) changed three pinned renderer inputs on
2026-12-02: `seasonalRoles.ts` (the rime and light rime winter roles),
`WeatherLayers.tsx` (the frost sparkle clock) and `weatherSurfaceMaterial.ts`
(the frost shader). The arrangement captures supply no air temperature, so
they draw no frost. A fresh offline recapture from clean `42bd2b3c8` (the
frost branch with main, including the model LODs, merged in) reproduced all
72 scene images and the three public previews byte for byte. Only source
identity changed in the six capture records. The
[recapture record](autumn-starter-pack-review-2026/frost-recapture.json)
lists the refreshed evidence and pilot selection pins. It records no new
review; owner review of the 24 late-autumn images remains pending.

The magic snow block's local snowfall and snow cover (#5986) changed six
pinned renderer inputs on 2026-12-02: `EntityFactory.tsx` (the local snow
cover boundary round each entity), `Environment.tsx` and `WeatherLayers.tsx`
(the displayed stacks passed to the magic snowfall layer),
`WeatherFrameContext.tsx` (the frame the local snowfall reads),
`weatherSurfaceMaterial.ts` (local snow cover and light weather snow in the
ground material) and `SnowOverlay.tsx` (local snow cover in the overlay). No
arrangement holds a magic snow block and the captures supply no snow, so
they draw none. A fresh offline recapture from clean `2668c87dd` (the branch
with main, including the frost, merged in) reproduced all 72 scene images
and the three public previews byte for byte. Only source identity changed in
the six capture records. The
[recapture record](autumn-starter-pack-review-2026/magic-snow-cover-recapture.json)
lists the refreshed evidence and pilot selection pins. It records no new
review; owner review of the 24 late-autumn images remains pending.

The hedgehog redesign (#5923) and the lighter low-tier mulch (#5926) were
combined on one branch on 2026-12-02. The hedgehog bumps its model version
in `assets/game-assets.json` and the generated registry, adds the
authored-detail opt-out to `modelLod.ts` and corrects three comments in
`seasonalRoles.ts`, all pinned renderer inputs; the mulch change touches no
pinned input. The three arrangements place no hedgehog, no hedgehog shelter
and no raised bed or mulch, so the low-static captures draw no mulch either.
A fresh offline recapture from clean `1ea7ec605` (both changes with main,
including the magic snow cover, merged in) reproduced all 72 scene images
and the three public previews byte for byte. Only source identity changed in
the six capture records. The
[recapture record](autumn-starter-pack-review-2026/hedgehog-low-tier-mulch-recapture.json)
replaces the hedgehog branch's earlier record and lists the refreshed
evidence and pilot selection pins. It records no new review; owner review of
the 24 late-autumn images remains pending.

The rig gaps of #5922 (the frog's blink, the slug's joint rig, the bat's
folding wings and the cow's lower graze) and the cheaper grass verges and
rim lips of #5925 were combined on one branch on 2026-12-02. The frog, slug
and bat bump their model versions in `assets/game-assets.json` and the
generated registry, both pinned inputs; the cow pose, the slug rig and fade,
the per-vertex ground pattern of the verges and rim lips and the
fenced-frames profiler touch no pinned input. The three arrangements place
no animal, and their fixture draws no terrain rim lip or grass verge. A
fresh offline recapture from clean `de18c2a70` (both changes with main
merged in) reproduced all 72 scene images and the three public previews
byte for byte. Only source identity changed in the six capture records. The
[recapture record](autumn-starter-pack-review-2026/rig-gaps-verge-cost-recapture.json)
lists the refreshed evidence and pilot selection pins. It records no new
review; owner review of the 24 late-autumn images remains pending.

The snowed ground mesh merge (#6025) changed one pinned renderer input on
2026-12-03: `weatherSurfaceMaterial.ts` (an even weather snow depth with the
noise in the shading, and light weather snow drawn by the ground). The
captures supply no snow, so they draw none. Fresh offline captures from clean
`5ce35be65` (the branch) and from its base on main, `0821604ea`, were
byte-identical in all 72 scene images, the three public previews and every
capture record field except source identity, so this change does not alter
the captures. Both differ from the committed review images in 53 files,
including the evening-seat public preview. Main already renders the
arrangements differently through inputs that are not pinned: the 48 mid- and
late-autumn scenes show the thinner autumn wildflowers of #6015, and four
early-autumn night images and the evening-seat preview differ by 2 to 4
pixels for a reason not identified. Only the `weatherSurfaceMaterial.ts` pin
and the pilot selection pins are refreshed; the committed images, capture
records and previews are kept. The
[input check record](autumn-starter-pack-review-2026/snow-mesh-merge-input-check.json)
lists every hash. **Refreshing the review images to main's current renders
awaits the owner's visual review**, as does the review of the 24 late-autumn
images.

The animal polish (#5921) changed two pinned renderer inputs on 2026-12-03:
`assets/game-assets.json` and the generated registry, with new model
versions for the bat, small bird, cat, chicken, cow, dog, frog, goat,
hedgehog, horse, sheep, slug and squirrel. The farm animal scales and the
other animal changes touch no pinned input, and the three arrangements place
no animal. Fresh offline captures from clean `c7670564c` (the branch with
main merged in) and from main, `c63202233`, were byte-identical in all 72
scene images, the three public previews and every capture record field
except source identity, so this change does not alter the captures. Both
differ from the committed review images in the same 53 files that the
snowed ground check found. A capture of main with the grass wildflowers held
at full density in autumn reproduced all 75 committed images byte for byte,
so the thinner autumn wildflowers of #6015 cause every difference, the
early-autumn night images and the evening-seat preview included: the 22:30
night capture draws at a flower density of 0.97, the day and dusk captures
at 0.99 and 0.98. The final review then re-exported the cat, cow and horse
(the cat's iris crescent, the cow's and horse's glints), which changed the
same two inputs again; fresh captures from clean `758e565ce` and from
`c63202233` were again byte-identical to each other and to the first
captures in all 75 images. Only the model registry pins and the pilot
selection pins are refreshed; the committed images, capture records and
previews are kept.
The [input check record](autumn-starter-pack-review-2026/animal-polish-input-check.json)
lists every hash. **Refreshing the review images to main's current renders
awaits the owner's visual review**, as does the review of the 24 late-autumn
images.

The guest sign-in fix (#5927) changed two pinned renderer inputs on
2026-12-06: `Scene.tsx` gains an optional `gpuFramePacing` prop and
`sceneRootRuntime.ts` an optional GPU frame pacer. Both are off unless a
scene turns pacing on, and only the signed-out garden preview does, so the
arrangement captures should not change. Fresh offline captures from clean
`453e04292` (the branch) and from its base on main, `634292d46`, were
byte-identical in all 72 scene images, the three public previews and every
capture record field except source identity, so this change does not alter
the captures. Both differ from the committed review images in the same 53
files that the earlier input checks found. Only the `Scene.tsx` and
`sceneRootRuntime.ts` pins and the pilot selection pins are refreshed; the
committed images, capture records and previews are kept. The
[input check record](autumn-starter-pack-review-2026/guest-preview-pacing-input-check.json)
lists every hash. **Refreshing the review images to main's current renders
awaits the owner's visual review.**

The garden avatars (PR #6098) changed two pinned renderer inputs on
2026-12-08: `assets/game-assets.json` and `gameAssetModels.generated.ts`
add 28 avatar models and change the `FarmerAvatar` version, and nothing
else in either file changes. The arrangement fixture mounts no garden
avatar, so the captures should not change. Fresh offline captures from
clean `c0b53d009` (the branch) and from its base on main, `dbb7aec78`,
were byte-identical in all 72 scene images, the three public previews and
every capture record field except source identity, so this change does not
alter the captures. Main's capture also equals the previous input check's
main capture in all 75 images, and both differ from the committed review
images in the same 53 files. Only the two model pins and the pilot
selection pins are refreshed; the committed images, capture records and
previews are kept. The
[input check record](autumn-starter-pack-review-2026/garden-avatars-input-check.json)
lists every hash. **Refreshing the review images to main's current renders
awaits the owner's visual review.**

The terrain compiler and reveal work in PR #6130 changes four pinned
renderer inputs. Fresh desktop and mobile captures of the integrated PR
at `8a95bf16` and its main base at `6d74cafb` matched in all 72 scene
images, three storefront previews and six capture records apart from
source identity. The [input check record](autumn-starter-pack-review-2026/terrain-worker-input-check-2026-12-10.json)
records all hashes and the source-pin refresh. The existing reviewed images,
previews and capture records remain the approved visual evidence.

PR #6134 changed how entities subscribe to interaction data and when the
item picker preloads its images. The arrangement fixture draws entities with
controls disabled and omits the picker. Fresh captures from `19f2a5285`
matched its main base `ee6948fd2` byte for byte in all 72 scene images and
three storefront previews. All six capture records matched apart from Git
source identity. The [input check record](autumn-starter-pack-review-2026/trace-hotspots-input-check.json)
lists the image hashes, the refreshed renderer and picker pins, and the
preflight and storefront test results.

The night-light and terrain shader changes in `bd7d21488` matched
`42650a0cf` byte for byte in all 72 arrangement images and three storefront
previews. All six desktop and mobile capture records matched apart from the
Git revision. The three lighting source hashes were refreshed in each
recipe and in the pilot selection. The [capture comparison](autumn-starter-pack-review-2026/point-light-input-check-2026-12-10.json)
records the revisions, image hashes and source pins.

PR #6148 keeps WebGL 2 as the default after the Fiber and Drei upgrades.
Fresh default-renderer captures from `55dcbb02b` matched `b2cbde997`
byte for byte across 72 arrangement images and three storefront previews.
The six capture records matched apart from source identity. The
[input check](autumn-starter-pack-review-2026/webgpu-flag-input-check-2026-12-12.json)
records the refreshed source hashes. The approved images are unchanged.
This comparison covers WebGL 2 only.

After the adaptive rendering changes, WebGL 2 captures from `dd83b214f`
matched `4115a5b56` byte for byte across 72 arrangement images and three
storefront previews. All six records matched apart from source identity.
The [input check](autumn-starter-pack-review-2026/adaptive-rendering-input-check-2026-12-12.json)
records the updated hashes for `Scene.tsx` and `gameQuality.ts`. The
approved images and review decisions are unchanged.

The grouped frame updates and weather projection cache in `59a49d48f`
produced byte-identical WebGL 2 captures to `68fb9b25b` across 72
arrangement images and three storefront previews. All six records matched
apart from source identity. The [comparison](autumn-starter-pack-review-2026/frame-weather-input-check-2026-12-12.json)
records seven refreshed renderer hashes and adds the frame provider,
weather camera and projection modules to the tracked inputs. The approved
images and review decisions are unchanged.

The frame scheduling, opaque-cache, transform and animal batching changes
in `6d2d05446` preserved all 75 WebGL 2 images from `87223dd61` byte for
byte. All six capture records matched apart from source identity. The
[comparison](autumn-starter-pack-review-2026/runtime-optimizations-input-check-2026-12-12.json)
updates three tracked renderer inputs and adds `useSceneFrameJob.ts`.
The approved images and review decisions are unchanged.

The [timber recapture](autumn-starter-pack-review-2026/shared-timber-recapture.json)
for #5919 updates Harvest Corner (orchard crate and scarecrow) and Evening
Seat (enamel lamp). All 48 scenes and both previews changed from the
previous WebGL 2 capture. The refreshed records also reflect the seasonal
wildflower density from #6015. The layouts and included items stayed the
same. All 25 Woodland Path images matched the previous run, so its archived
images and records remain in place. This update records no new owner
approval and leaves the offers retired.

On 2026-12-13 the [arrangement capture](autumn-arrangements-2026.md#capture-matrix-and-reproduction)
from clean `309fda4d9` refreshed 72 images, three previews and six capture
records for the narrower tree canopies (#5920), retaining the timber palette
from #5919. The closest edges of the adjacent tree and pine bounds now have
a gap of 0.141 tile units. All placements stayed the same. Woodland Path
also reflects the earlier reduction in autumn wildflowers (#6015).
The original approvals remain on record. The new images await owner
review and the promotions remain retired.

The [camera and shadow comparison](autumn-starter-pack-review-2026/camera-shadow-input-check-2026-12-13.json)
verified the four updated renderer inputs. All 72 scene images and three
public previews matched byte for byte. All six capture records matched
apart from Git provenance. The existing review status is unchanged.

The [model detail comparison](autumn-starter-pack-review-2026/adaptive-lod-input-check-2026-12-13.json)
checked the new scheduler and four changed renderer inputs. All 75 images
matched the archived files and all six capture records matched apart from
Git provenance. The original approvals and publication status are unchanged.

The [camera and weather comparison](autumn-starter-pack-review-2026/camera-weather-input-check-2026-12-13.json)
checked three updated inputs and added the camera snapshot and cloud drift
modules to the tracked inputs. All 75 images were byte-identical to the
archive. The six records differed only in Git provenance. Review and
publication status remain unchanged.

The [raised-bed camera comparison](autumn-starter-pack-review-2026/retained-bed-input-check-2026-12-13.json)
covered the mesh worker, retained garden objects, plant detail and shadow
timing. It verified six changed inputs and added three plant renderer inputs.
All 75 images matched the archive byte for byte. Only Git provenance changed
in the six capture records. Review and publication status remain unchanged.

The [sunflower model comparison](autumn-starter-pack-review-2026/sunflower-input-check-2026-12-14.json)
verified the asset manifest and generated model registry after the sunflower
was simplified. All 75 images were byte-identical. Only Git provenance
changed in the six capture records. Review and publication status are unchanged.

The [terrain comparison](autumn-starter-pack-review-2026/terrain-input-check-2026-12-14.json)
checked the game state and scene timing changes for the debug HUD. All 72
scene images and three public previews matched the archive byte for byte.
Only Git provenance changed in the six capture records. Review and
publication status are unchanged.

The [winter model comparison](autumn-starter-pack-review-2026/winter-model-review-input-check-2026-12-14.json)
verified the asset manifest, generated model registry and snow presets after
the winter models were rebuilt. Only winter entries and new winter presets
changed. All 75 images were byte-identical to the archive. Only Git provenance
changed in the six capture records. Review and publication status are unchanged.

The [winter corrections comparison](autumn-starter-pack-review-2026/winter-corrections-input-check-2026-12-14.json)
verified the block editing state, entity factory, walkway heights, seasonal
roles, asset manifest and generated model registry after the winter
corrections round. Each change applies only to winter models or roaming winter
animals. All 75 images were byte-identical to the archive. Only Git provenance
changed in the six capture records. Review and publication status are unchanged.

The [winter open-items comparison](autumn-starter-pack-review-2026/winter-open-items-input-check-2026-12-14.json)
verified the asset manifest, generated model registry, snow overlay, snow
presets and picker after the winter open-items round. The snow changes are
opt-in for snow terrain tiles and the winter sled track, and the picker change
applies only to winter items. All 75 images were byte-identical to the
archive. Only Git provenance changed in the six capture records. Review and
publication status are unchanged.

The [chunky crops comparison](autumn-starter-pack-review-2026/chunky-crops-input-check-2026-12-15.json)
verified the raised-bed plant batches and game state after the chunky crop
prototype. Both changes stay inactive unless the `enableGardenChunkyPlants`
flag or its Debug HUD override is on. All 75 images were byte-identical to the
archive. Only Git provenance changed in the six capture records. Review and
publication status are unchanged.

The [garden foliage comparison](autumn-starter-pack-review-2026/garden-foliage-input-check-2026-12-15.json)
checked 13 updated renderer inputs with the tree and plant flags off.
All 72 desktop and mobile images and three public previews matched the
archive byte for byte. Only Git provenance differed in the six capture
records. The original captures and publication settings remain unchanged.

The [winter remaining-items comparison](autumn-starter-pack-review-2026/winter-remaining-items-input-check-2026-12-15.json)
verified the scene and weather surface material after the winter
remaining-items round. The scene shares one block face index with
individually drawn snow tiles, and the material's new snow mode is opt-in for
the winter sled track. All 75 images were byte-identical to the archive.
Only Git provenance changed in the six capture records. Review and
publication status are unchanged.

The [winter last-items comparison](autumn-starter-pack-review-2026/winter-last-items-input-check-2026-12-15.json)
verified the weathered prop part and the snow overlay after the winter
last-items round. The part's new snow cutoff is set only by winter ground
pieces, and the overlay change is a comment. All 75 images were
byte-identical to the archive. Only Git provenance changed in the six capture
records. Review and publication status are unchanged.

The [winter snow comparison](autumn-starter-pack-review-2026/winter-snow-round-input-check-2026-12-15.json)
covers the new snow on props. No snow lies in the arrangements, and all 75
images are byte-identical to the archive. `AutumnAsterPot.tsx`,
`WeatheredEntityPart.tsx`, `SnowOverlay.tsx` and `snowPresets.ts` changed, so
their hashes were updated in the evidence and the pilot selection.

The [snow rim comparison](autumn-starter-pack-review-2026/winter-rim-line-input-check-2026-12-15.json)
covers the ground snow on tile rims. The arrangements have no lying snow, and
all 75 images are byte-identical to the archive. `weatherSurfaceMaterial.ts`
changed, so its hash was updated in the evidence and the pilot selection.

The [block rotation comparison](autumn-starter-pack-review-2026/block-rotation-input-check-2026-12-15.json)
verified that the new rotation animation preserves the final orientation of
the arranged blocks. All 72 scene images and three public previews matched
the archive byte for byte. Only Git provenance changed in the six capture
records. The evidence and pilot selection now reference the updated source
hashes. The original captures, approvals and publication settings are unchanged.

The [winter release comparison](autumn-starter-pack-review-2026/winter-release-input-check-2026-12-15.json)
covers the winter collection leaving the local sandbox. All 75 images are
byte-identical to the archive. `localSandboxBlockData.ts`, `Environment.tsx`
and `useGameState.ts` changed, so their hashes were updated in the evidence and
the pilot selection. The item picker (`ItemsHud.tsx`) is pinned in the pilot
selection only; its own tests cover the new place of the autumn group in winter.

The [mobile foliage comparison](autumn-starter-pack-review-2026/mobile-foliage-input-check-2026-12-16.json)
verified the changes to canopy LOD selection and pine detail. All 72 scene
images and three public previews matched the archive byte for byte. Only
Git provenance differed in the six capture records. The evidence and pilot
selection now track the new hashes for `ModelLodProvider.tsx` and `modelLod.ts`.

The [autumn prop recapture](autumn-starter-pack-review-2026/autumn-props-recapture-2026-12-16.json)
covers the redesigned autumn garden props. Woodland Path includes the crescent
leaf pile, so its 24 scenes, public preview and two capture records were
refreshed from clean `be254ba7f`; the leaf pile is the only object that differs
in the records. Harvest Corner and Evening Seat include none of the redesigned
props, and their 50 images matched the archive byte for byte, so their files
stay in place. The layouts are unchanged. The new images await owner review and
the promotions remain retired.

The [base removal comparison](autumn-starter-pack-review-2026/base-removal-input-check-2026-12-16.json)
covers the eleven autumn and winter props that lost their bases. No arrangement
includes them, and all 75 images matched the archive byte for byte. The asset
list and the generated model versions changed, so the evidence and the pilot
selection track their new hashes.

The December 2026 garden model review changes two included models. EnamelGardenLamp
lost its limestone foot, and StoneMedium is a faceted stone instead of a smooth blob.
Their covers and top-down images were rendered again, and the evidence and the pilot
selection track the new hashes. The reviewed arrangements are captured again once the
remaining review models that appear in them are final; until then the archived images
show the earlier lamp.

The [model review recapture](autumn-starter-pack-review-2026/model-review-recapture-2026-12-16.json)
captures the three arrangements again with the final models of the December
2026 garden model review, from clean `0d3e57d71`. Harvest Corner shows the new
scarecrow and orchard crate, Woodland Path the new fallen log, mushrooms and
faceted stone, and Evening Seat the lamp without its foot. All 72 scenes, the
three public previews and the six capture records were refreshed, and the
evidence and pilot selection track the new hashes. The layouts are unchanged.
The new images await owner review and the promotions remain retired.

The [pine camera comparison](autumn-starter-pack-review-2026/pine-camera-input-check-2026-12-16.json)
checked the changes to pine detail during camera movement and snow on the
Advent pine. All 72 scene images and three public previews matched the archive
byte for byte. Only Git provenance differed in the six capture records. The
original captures and approvals are unchanged.

The [leafy pine recapture](autumn-starter-pack-review-2026/leafy-pine-recapture-2026-12-18.json)
captures the three arrangements again from clean `8afaa5e0a`, now that a pine
is always drawn with leaf sprays. Each arrangement stands a pine in its
scenery, and the captures run without the tree details setting, so the
archive showed the smooth pine. In the six capture records only the bounds of
the pine and the Git source changed. All 72 scenes, the three public previews
and the six records were refreshed, and the evidence, the recipe previews and
the pilot selection track the new hashes, with the new hash of
`ModelLodProvider.tsx`. The layouts are unchanged. The new images await owner
review and the promotions remain retired.

The [garden motion follow-ups comparison](autumn-starter-pack-review-2026/garden-motion-followups-input-check-2026-12-20.json)
covers the motion added to the item picker and the rest of the garden HUD. All
72 scene images and three public previews matched the archive byte for byte,
and only Git provenance differed in the six capture records. The item picker
(`ItemsHud.tsx`) is pinned in the pilot selection only, so only its hash there
was updated; its own tests cover the new motion. The captures, approvals and
publication settings are unchanged.

The [snow block edge comparison](autumn-starter-pack-review-2026/snow-block-edges-input-check-2026-12-21.json)
verified that the new snow depth on ramps and corners leaves the autumn
arrangements unchanged. All 72 scenes and three public previews matched the
archive byte for byte. Only Git provenance differed in the six capture records.
The evidence and pilot selection now track the updated source hashes for
`SnowOverlay.tsx`, `snowPresets.ts` and `weatherSurfaceMaterial.ts`.

The [spring blossom comparison](autumn-starter-pack-review-2026/spring-blossom-input-check-2026-12-21.json)
verified that the autumn arrangements still match the archive after the
deciduous canopies gained spring flowers. All 72 scenes and three public
previews matched byte for byte. Only Git provenance changed in the six
capture records. The evidence and pilot selection track the updated inputs.

The [night grade recapture](autumn-starter-pack-review-2026/night-grade-recapture-2026-12-21.json)
captures the three arrangements again from clean `5c84d0829`, with the retuned
night grade and day shadow hue (#5918). By day and at dusk, cast shadows on the
lawn and the path are bluer. At night the lawn, the path and the props take a
cool grade. The 54 day, dusk and night scenes and the three public previews
changed. The 18 overcast scenes matched the archive byte for byte, and in the
six capture records only the Git source changed. The evidence, the recipe
previews and the pilot selection track the new hashes, with the new hashes of
`gameArtStyle.ts` and `surfaceGradientShaderChunk.ts`. The layouts are
unchanged. The new images await owner review and the promotions remain retired.

The [deciduous tree recapture](autumn-starter-pack-review-2026/deciduous-leaves-recapture-2026-12-22.json)
covers all three arrangements with leaves enabled by default on desktop
and mobile. The scenery tree changed in all 72 scenes and the three public
previews. The six capture records keep the same layouts, quantities and
camera settings. The evidence, recipe previews and pilot selection track
the refreshed hashes. The images await owner review and all three
promotions remain retired.

The [engine pass comparison](autumn-starter-pack-review-2026/engine-pass-input-check-2026-12-23.json)
covers the lawn pattern, which the ground now reads from a texture, and the
changes to shader links, animals, water and the static cache made with it. In
all 72 scenes and the three public previews some lawn pixels round to the next
colour level: by at most 2 of 255, in at most 0.6 % of a picture. Nothing else
differs, and only Git provenance changed in the six capture records. The
archived images, approvals and publication settings are unchanged. Until the
archive is captured again, compare a later change with a fresh capture of its
base instead of expecting the archived bytes.

The [garden return comparison](autumn-starter-pack-review-2026/garden-return-input-check-2026-12-24.json)
covers `useGameState.ts`, which connects the sound and the animals again when
a player comes back to the garden. Fresh captures of the change and of its
base matched byte for byte in all 72 scenes and the three public previews.
Only Git provenance changed in the six capture records. The evidence and
pilot selection track the new hash.

The [dead plant comparison](autumn-starter-pack-review-2026/dead-plants-input-check-2026-12-28.json)
covers `RaisedBedGeneratedPlantFieldBatches.tsx`, which now draws a crop that
failed as a dead plant. The arrangements have no raised beds or planted crops.
Fresh captures of the change and of its base matched byte for byte in all 72
scenes and the three public previews. Only Git provenance changed in the six
capture records. The evidence and pilot selection track the new hash.

The [dead plant detail comparison](autumn-starter-pack-review-2026/dead-plant-detail-input-check-2026-12-28.json)
covers the same file after a dead crop keeps the level of detail it had alive
and its last living stage. Fresh captures of the change and of its base again
matched byte for byte in all 72 scenes and the three public previews. Only Git
provenance changed in the six capture records. The evidence and pilot
selection track the new hash.

The [single plant style comparison](autumn-starter-pack-review-2026/single-plant-style-input-check-2026-12-28.json)
covers the same file and `packages/game/src/useGameState.ts` after the flat
crop look and the switch between the two looks are removed. A fresh capture of
the change matched the base and the candidate of the last check byte for byte
in all 72 scenes and the three public previews. Only Git provenance changed in
the six capture records. The evidence and pilot selection track the new
hashes.

The [firework box comparison](autumn-starter-pack-review-2026/firework-boxes-input-check-2026-12-31.json)
covers the generated model list, `entityNameMap.ts`, `snowPresets.ts` and
`packages/js/src/sandboxBlocks/index.ts`, which each gain the seven firework
boxes and change nothing else. A fresh capture of the change matched the last
check byte for byte in all 72 scenes and the three public previews. Only Git
provenance changed in the six capture records. The evidence and pilot
selection track the new hashes.

The [Three.js r188 comparison](autumn-starter-pack-review-2026/three-r188-input-check-2026-12-31.json)
checks the sky rim after Three.js added reflections from ambient and hemisphere
lights. The garden keeps its diffuse fill and custom rim. Fresh renders of the
base and the upgrade matched byte for byte in all 72 scenes and three public
previews. Only Git provenance changed in the six capture records. The evidence
and pilot selection track the new shader hash.

The read-only public export observed **2026-10-02T18:28:09Z**, SHA256 `8c4fff1ebe0a5ac9f90f9ba52436d263c70b16f9cb5a85f1cc018b4674c88cde`, contained 144 rows. It was a CDN-cached public response (`X-Vercel-Cache: HIT`, `Age: 108`, `Cache-Control: public, max-age=3600`), not a direct database audit. Among the twelve included models, only StoneMedium (140, 5 sunflowers) and EnamelGardenLamp (758, 80 sunflowers) were present. Preparation is blocked for all three products by the other ten missing models. These observations are dated evidence, not configured production prices or IDs.

Tests use an explicitly synthetic directory and published fixture versions solely inside isolated PGlite service/repository tests and browser mocks. They cover all three derived products: four-unit grants, partial exact placement, readback, independent repeat purchases, placement after catalogue withdrawal without extra charge and original-value idempotent refund. Three actual storefront card reviews cover mobile/keyboard input, precise pieces, excluded scenery, individual prices without invented savings and no automatic purchase/placement.

Live publication/deployed line resolution and purchase/partial placement/reload/repeat/season-end acceptance remain outstanding under #4991. This preparation must not close that issue.
