# Woodland arrangements

Implementation for [#4965](https://github.com/gredice/gredice/issues/4965), release C / woodland expansion. Three composed decorations reserve observation anchors without adding activities. #5000 owns publication.

![Acorns, conkers and a mushroom basket in a compact woodland corner](woodland-arrangements-2026/day-0.png)

## Art and source

Inspected first-party references: [WoodlandMushrooms](../apps/www/public/assets/blocks/WoodlandMushrooms.webp) for broad caps, [ChestnutRoastingCart](../apps/www/public/assets/blocks/ChestnutRoastingCart.webp) for stylized nuts and [AutumnLeafPileMound](../apps/www/public/assets/blocks/AutumnLeafPileMound.webp) for bounded warm ground arrangements. Each model is original: three oversized capped acorns with two oak leaves, four round conkers with pale marks (one still in its open husk, the other half beside it) and two chestnut leaves, or a low woven basket with a twisted border and a hoop handle, filled to the rim with a bed of autumn leaves and six picked mushrooms lying in a heap, some showing their gills (redesigned in December 2026, `assets/scripts/redesign_round2.py`). The acorns, conkers and leaves lie on the ground itself, without a leaf-bed disc. Broad shapes and a hollow basket handle keep the objects readable at garden zoom. There is no unbounded scatter or real-species identification.

Each asset has one editable Blender source, a joined mesh and an `Observation` empty. One shared material role `Material.Woodland.Arrangement` uses satin roughness 0.55 and baked corner colours in the seasonal roles of [GAME_ART.md](../GAME_ART.md). The leaves are autumn gold `#f0c832` and amber `#f09a38`, the acorns nut caramel `#dc9a4c` with darker conker and acorn-cap caps and trunk-brown `#b56a3c` stems, the conkers conker `#c4683a` with a cream `#f2e4c6` mark and yellow-green husks, and the basket wicker between hay `#f2cb5a` and nut caramel, darker stakes, a leaf bed between autumn amber and leaf-pile tones, and conker, caramel and cream mushroom caps on cream stems. The runtime reuses immutable cached geometry/materials and adds shared outdoor snow/rain overlays with global/per-entity disablement. All three stay static and retain their intended appearance year round.

| Asset | Bounds (width × depth × height) | Hitbox height | GLB triangles | GLB bytes | Price |
| --- | --- | --- | --- | --- | --- |
| WoodlandAcorns | 0.704 × 0.666 × 0.342 | 0.35 | 1,392 | 45,804 | 25 sunflowers |
| WoodlandConkers | 0.773 × 0.730 × 0.212 | 0.25 | 1,548 | 73,512 | 25 sunflowers |
| WoodlandMushroomBasket | 0.705 × 0.743 × 0.617 | 0.65 | 3,348 | 88,632 | 45 sunflowers |

Each uses one mesh/material/primitive and one base-pass draw, with no textures, animations, particles, lights, sounds or dedicated render leases. These are structural costs, not device frame-rate measurements. Footprints are 1×1 with 0.9×0.9 horizontal hitboxes; compatible ground/path/display supports are allowed, water and stacking on these props are not.

## Catalogue and observation boundary

Croatian labels are **Šumski ukras – žirevi**, **Šumski ukras – divlji kesteni**, and **Šumski ukras – košarica s gljivama**. Shared metadata drives the picker, sandbox and offline draft importer. Copy explicitly states that these are decorations, not edible-species guidance or advice for gathering, and grant no nuts, mushrooms or other resources. Missing catalogue rows remain hidden.

Source empties match shared Y-up observation origins and runtime groups `WoodlandArrangement:observation:<id>`:

- Acorns: `[0,0.34,-0.13]`.
- Conkers: `[-0.02,0.235,-0.13]`.
- Basket: `[0,0.49,-0.13]`.

These distinct anchors inherit placement height and rotation. They register no action, reward or inventory mutation. Separate stable geometry-selection points target the standing acorn (`[-0.105,0.11,-0.131]`), the largest conker (`[-0.2,0.098,-0.14]`) or the basket handle (`[0,0.62,0]`), so future observation UI does not determine picking.

## Review and reproduction

The 4×4 fixture contains all three arrangements beside existing mushrooms, stone and tree in a 2×3 corner. A connected approach to a real crop bed remains available. Four day/night rotations, cloudy/dusk/rain/snow, small low-quality view and four raised rotations test exact exported geometry, material sharing, support height, ray selection and crop-button access. Camera `[-100,100,-100]`, zoom 90, 680×520/DPR 1; small 390×440/zoom 57. September 23, 2026 Europe/Zagreb at noon/22:30 or shared dusk 0.8, fixed animation time 12 seconds. Snapshots allow 250 differing pixels, for the HUD label; precipitation receives visual review. Catalogue previews use October 22 noon.

```bash
/Applications/Blender.app/Contents/MacOS/Blender --background --python-exit-code 1 --python assets/scripts/generate-woodland-arrangements.py
/Applications/Blender.app/Contents/MacOS/Blender --background --python-exit-code 1 --python assets/scripts/party-pass-harvest.py -- --asset WoodlandAcorns --asset WoodlandConkers --asset WoodlandMushroomBasket
pnpm generate:game-assets
pnpm --dir apps/garden exec playwright test --config playwright.woodland-arrangements.config.ts
pnpm --filter @gredice/game test
pnpm --filter @gredice/storage exec tsx scripts/upsertWoodlandArrangementsDraft.ts
```

Set versions from the first twelve model SHA-256 characters, restore unrelated full-export rewrites before final generated types, render each name from shared metadata with `BLOCK_SNAPSHOT_FREEZE_TIME=2026-10-22T12:00:00+02:00`, copy top-down `_1.webp` to the unnumbered preview and run `packages/game/scripts/build-woodland-arrangements-release.ts` using game-package `tsx`.

The [release manifest](woodland-arrangements-2026/release-manifest.json) records source/model/image hashes, versioned URLs, costs and unpublished metadata. The importer defaults offline; explicit writes only prepare drafts. #5000 requires matching-SHA Garden/WWW deployments, asset byte/price readback, draft creation/readback, publication, catalogue IDs and real purchase/place/rotate/reload acceptance. No live writes occurred.

## Validation

Source audits, full generation, 24 preview renders, thirty-image transparency and release hashes pass. All 1,953 game unit tests and 23 browser cases pass; three representative scene checks also pass after correcting Blender observation coordinates. All 13 scene captures and the cover/top-down previews were visually reviewed. Game/JS/app-file lint, game/Garden/WWW and scoped importer types pass. Garden production build passes; WWW compiles/types but page-data collection requires unavailable `POSTGRES_URL`, so its full build remains unverified. Offline draft plan and diff checks pass. No live writes, deployment or authenticated purchase occurred.
