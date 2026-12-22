# Compact seasonal maple (#4967)

The decorative maple has a trunk that forks low into boughs and a crown of flat leaf pads. It occupies one tile with a 0.9 square hitbox and 1.81 height. It costs 85 sunflowers, cannot support another item or sit on water, and produces no crops. Croatian catalogue data lives in `packages/js/src/seasonalMaple`. The importer defaults to an offline plan and only creates unpublished drafts with an explicit database flag.

## Art and source

The first-party Tree cover informed the broad crown highlights, AutumnShrub the seasonal colours and DeadTreeTall the branching silhouette. The trunk widens into the ground by itself, with no ring of roots at its foot, and forks at about 0.6 into three boughs and a leader with twigs. The full crown is five flat leaf pads at different heights with five-point maple leaves round their rims. The thinning stage keeps five smaller pads and the sparse stage leaves three small tufts among the exposed branches. With the tree details flag the game grows its leaf bunches round each pad with five-point leaves. The maple uses original geometry and no textures.

`assets/scripts/generate-seasonal-maple.py` creates the initial editable `SeasonalMaple.blend`. The subsequent `assets/scripts/party-pass-autumn.py` pass, with the builders in `assets/scripts/redesign_round2.py`, defines the current shapes and colours. Export through `pnpm generate:game-assets`. The GLB contains Wood, three mutually exclusive Full/Thinning/Sparse meshes and a four-petal blossom. It has three satin materials and no lights or animations. The leaves use summer canopy green `#30712C` at roughness 0.55 and the wood carries its bark colours as vertex colours on a white base colour at roughness 0.6. In autumn the canopy passes the shared gold, amber, orange and red stops.

The GLB stores 3,731 triangles in 82,668 bytes. Wood and the selected foliage mesh use two base draws. Before blossom, the authored totals with the wood are 2,155 triangles for full foliage, 1,835 for thinning and 1,595 for sparse. Actual bounds are 0.815 × 0.845 × 1.660 (X/Z/Y), with the base on its support plane. Covers and top-down images include all four rotations.

### Overview geometry

Each maple pad grows folded leaves by default. Low and constrained profiles use wider leaves and fewer tips to cover the same crown. Orthographic views at zoom 120 or below also use these lighter clusters from the first shadow pass and draw the full tree's wood with 299 triangles. The 300-triangle smooth crown is available for comparison with tree details turned off. In spring, up to 14 flowers of 16 triangles each share the foliage mesh. Each flower sits on a retained leaf so it stays attached when the camera moves.

After an export, run `pnpm --filter @gredice/game exec tsx scripts/build-seasonal-maple-release.ts`. This bakes a second set of triangle indices into `seasonalMapleOverview.generated.ts` and refreshes the release manifest. The simplifier preserves all six bounding extremes per mesh and locks the lower trunk and root vertices below 0.45, under the fork. The new indices reuse the authored positions and normals. Each loaded mesh gets one cached variant, available for the first shadow pass and released with the source geometry.

## Shared seasonal contracts

`SeasonalMaple` consumes `useAutumnState`, `getAutumnCanopyStage`, `getAutumnPaletteSeed` and the shared crown-to-bottom `createAutumnFoliageGeometry` function. Spring regrowth starts green and follows the shared regrowth curve. The maple owns and disposes its tinted clones without altering the cached GLTF. Either weather switch restores the full summer canopy and removes the blossom, spring tint, autumn colour, snow caps, rain overlays and leaf source for that maple. The scene renders rain. Shadow invalidation includes the maple's retention stage.

One source registers with `AutumnSources` while mounted and enabled, and unregisters on disable/unmount. Its anchor is 0.5 above the support plane, matching the shared sampler. The existing scene-wide `AutumnLeaves` pool handles frustum filtering and the combined mixed-tree budget (24 leaves low, 160 high). No emitter, per-frame React state, light, actor or sound is added per tree. Crown sway is deliberately static.

## Review and validation

`packages/game/tests/SeasonalMapleFixture.tsx` uses the existing shared seasonal review dates. The 4×4 garden has ground/table maples, a per-item disabled maple, an existing bush, a real crop bed and a connected approach. Browser checks exercise four day/night rotations, summer, early/late autumn, winter, three spring stages, rain, snow, global disable and return, low quality, real geometry picking, crop UI access and immutable cached assets. A separate 64-tree mixed grove checks the shared leaf cap and records draw/triangle counts on low/high quality. Source/GLB, bounds, support stacking, pricing and release hashes are unit checked.

Reproduce browser captures with `GREDICE_GARDEN_CT_PORT=3197 pnpm --dir apps/garden exec playwright test --config playwright.seasonal-maple.config.ts`. Add `--update-snapshots` only when intentionally reviewing new visual baselines. Review images are in `docs/seasonal-maple-2026/`. The release manifest records the model, source, overview index table and public image hashes.

## 22 December 2026 verification with leafy crowns

The dense mixed grove uses the default folded leaf clusters on both quality tiers. Each combination of season and quality ran twice in local headless Chromium with SwiftShader on macOS arm64. Each run recorded 20 frames at device scale 1, including the first shadow pass. Both runs stayed below 155,000 triangles and 400 draws per frame.

| Season | Quality and canvas | Peak triangles | Peak draws |
| --- | --- | ---: | ---: |
| Full spring | High, 680 × 520 at zoom 90 | 140,311 | 201 |
| Full spring | Low, 390 × 440 at zoom 57 | 69,017–70,689 | 90–91 |
| Autumn | High, 680 × 520 at zoom 90 | 110,297–112,009 | 218 |
| Autumn | Low, 390 × 440 at zoom 57 | 57,701–59,557 | 96 |

The leaf counter tracks falling leaves. It reached 160 on High and 24 on Low in autumn and stayed at zero during spring bloom. The render counts include the leaves attached to each crown. Device frame times remain unmeasured.

All 38 maple and shrub review images were captured with Chromium and SwiftShader in the Playwright 1.62.1 Ubuntu 26.04 image.

## 12 December 2026 verification

The dense fixture adds 32 maples and 32 existing trees to three review maples and a bush. One maple has weather disabled, leaving 67 active leaf sources. Before this change the high-quality peak reached 223,526 triangles, including 132,832 in the first shadow pass. The 35 maples alone contributed 73,920 shadow triangles. The overview geometry lowers that contribution to 17,080 and also reduces the visible pass.

Each quality level ran four times in local headless Chromium with Metal at device scale 1. Each mount recorded 20 frames including the initial shadow work. The existing limits of fewer than 400 draws and 150,000 triangles apply to the peak over all 20 frames. The last five frames are shown separately because the time at which other models switch detail levels varies.

| Quality and canvas | Previous peak triangles | New peak triangles | Last five frames, triangles | Peak draws | Leaves |
| --- | ---: | ---: | ---: | ---: | ---: |
| High, 680 × 520 at zoom 90 | 223,526 | 147,586–147,848 | 71,536–71,856 | 258 | 160 |
| Low, 390 × 440 at zoom 57 | 118,252 | 95,492 | 52,148–95,492 | 113 | 24 |

These are render counts for the frozen fixture. Device frame times and thermal performance remain unmeasured. All 22 WebGL cases and four picker cases passed locally. The spring cases now verify that the individually disabled maple retains its original summer green while its neighbours regrow. The review images include all day and night rotations, the exposed branches, rain, snow and the small viewport.

## Publication gate

The maple remains outside the [25 published decorations](autumn-release-2026/2026-12-12-qa/follow-up.md). Its price is a proposal. A separate publication requires approval, a deployed Garden and WWW revision with the reviewed asset bytes, a matching CMS draft and verification of the published ID, price and placement flow.
