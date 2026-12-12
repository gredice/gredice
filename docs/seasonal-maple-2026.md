# Compact seasonal maple (#4967)

The decorative maple has a narrow forked trunk and a rounded, lobed crown. It occupies one tile with a 0.9 square hitbox and 1.81 height. It costs 85 sunflowers, cannot support another item or sit on water, and produces no crops. Croatian catalogue data lives in `packages/js/src/seasonalMaple`. The importer defaults to an offline plan and only creates unpublished drafts with an explicit database flag.

## Art and source

The first-party Tree cover informed the broad crown highlights, AutumnShrub the seasonal colours and DeadTreeTall the branching silhouette. Five branches rise from a tapered trunk. The thinning crown separates into two masses and the sparse stage leaves a single small clump among the exposed branches. The maple uses original geometry and no textures.

`assets/scripts/generate-seasonal-maple.py` creates the initial editable `SeasonalMaple.blend`. The subsequent `assets/scripts/party-pass-autumn.py` pass defines the current shapes and colours. Export through `pnpm generate:game-assets`. The GLB contains Wood and three mutually exclusive Full/Thinning/Sparse meshes with two opaque satin materials and no lights or animations. The leaves use summer canopy green `#30712C` at roughness 0.55 and the wood uses trunk brown `#6E442D` at 0.6. In autumn the canopy passes the shared gold, amber, orange and red stops.

The GLB stores 3,364 triangles in 64,476 bytes. Wood and the selected foliage mesh use two base draws. The authored totals are 2,112 triangles for full foliage, 1,368 for thinning and 1,084 for sparse. Actual bounds are 0.828 × 0.830 × 1.741 (X/Z/Y), with the base on its support plane. Covers and top-down images include all four rotations.

### Overview geometry

At orthographic zoom 120 or below, the crown spans about 100 CSS pixels or less. A full maple then uses 300 crown and 188 wood triangles in both visible and shadow passes. Close views, perspective cameras and stages with exposed branches keep the original model as input to the usual detail selection. The maple still casts and receives shadows. The GLB, public previews and other trees are unchanged.

After an export, run `pnpm --filter @gredice/game exec tsx scripts/build-seasonal-maple-release.ts`. This bakes a second set of triangle indices into `seasonalMapleOverview.generated.ts` and refreshes the release manifest. The simplifier preserves all six bounding extremes per mesh and locks the lower trunk and root vertices below 0.75. The new indices reuse the authored positions and normals. Each loaded mesh gets one cached variant, available for the first shadow pass and released with the source geometry.

## Shared seasonal contracts

`SeasonalMaple` consumes `useAutumnState`, `getAutumnCanopyStage`, `getAutumnPaletteSeed` and the shared crown-to-bottom `createAutumnFoliageGeometry` function. Spring regrowth starts green and follows the shared regrowth curve. The maple owns and disposes its tinted clones without altering the cached GLTF. Either weather switch restores the full summer canopy and removes the spring tint, autumn colour, snow caps, rain overlays and leaf source for that maple. The scene renders rain. Shadow invalidation includes the maple's retention stage.

One source registers with `AutumnSources` while mounted and enabled, and unregisters on disable/unmount. Its anchor is 0.5 above the support plane, matching the shared sampler. The existing scene-wide `AutumnLeaves` pool handles frustum filtering and the combined mixed-tree budget (24 leaves low, 160 high). No emitter, per-frame React state, light, actor or sound is added per tree. Crown sway is deliberately static.

## Review and validation

`packages/game/tests/SeasonalMapleFixture.tsx` uses the existing shared seasonal review dates. The 4×4 garden has ground/table maples, a per-item disabled maple, an existing bush, a real crop bed and a connected approach. Browser checks exercise four day/night rotations, summer, early/late autumn, winter, three spring stages, rain, snow, global disable and return, low quality, real geometry picking, crop UI access and immutable cached assets. A separate 64-tree mixed grove checks the shared leaf cap and records draw/triangle counts on low/high quality. Source/GLB, bounds, support stacking, pricing and release hashes are unit checked.

Reproduce browser captures with `GREDICE_GARDEN_CT_PORT=3197 pnpm --dir apps/garden exec playwright test --config playwright.seasonal-maple.config.ts`. Add `--update-snapshots` only when intentionally reviewing new visual baselines. Review images are in `docs/seasonal-maple-2026/`. The release manifest records the model, source, overview index table and public image hashes.

## 12 December 2026 verification

The dense fixture adds 32 maples and 32 existing trees to three review maples and a bush. One maple has weather disabled, leaving 67 active leaf sources. Before this change the high-quality peak reached 223,526 triangles, including 132,832 in the first shadow pass. The 35 maples alone contributed 73,920 shadow triangles. The overview geometry lowers that contribution to 17,080 and also reduces the visible pass.

Each quality level ran four times in local headless Chromium with Metal at device scale 1. Each mount recorded 20 frames including the initial shadow work. The existing limits of fewer than 400 draws and 150,000 triangles apply to the peak over all 20 frames. The last five frames are shown separately because the time at which other models switch detail levels varies.

| Quality and canvas | Previous peak triangles | New peak triangles | Last five frames, triangles | Peak draws | Leaves |
| --- | ---: | ---: | ---: | ---: | ---: |
| High, 680 × 520 at zoom 90 | 223,526 | 147,586–147,848 | 71,536–71,856 | 258 | 160 |
| Low, 390 × 440 at zoom 57 | 118,252 | 95,492 | 52,148–95,492 | 113 | 24 |

These are render counts for the frozen fixture. Device frame times and thermal performance remain unmeasured. All 22 WebGL cases and four picker cases passed locally. The spring cases now verify that the individually disabled maple retains its original summer green while its neighbours regrow. The review images include all day and night rotations, the exposed branches, rain, snow and the small viewport.

## Publication gate

Publication remains in #5000. No database writes, catalogue publishing, purchase or production deployment are claimed. Before publishing, verify the reviewed/merged commit is READY in Garden and WWW, read back exact model/image bytes and price, create/read back a draft, publish through CMS, record the catalogue ID and validate an authenticated purchase/place/rotate/reload flow. Owned items are available all year.
