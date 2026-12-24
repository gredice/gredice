# Game scene performance analysis

See [Shared garden spatial queries](./game-spatial-queries.md) for indexed picking,
shared camera frames, diagnostics, and validation of spatial consumers.

See the [2026-09-26 engine migration investigation](./game-engine-migration-investigation.md)
for an isolated Three WebGL/WebGPU comparison, render-bundle and Wasm experiments,
and migration effort estimates. Those POC results are separate from full-game
production profiling and physical-device acceptance.

The [WebGPU static-packet culling replay](../packages/game/experiments/webgpu-culling/README.md)
uses Garden's retained dense scene to compare CPU culling with GPU-selected
indirect draws and verify shadow depth and CPU picking parity. The same kernel
also drives the opt-in static-packet preview on the Garden profile route.

The [opaque Garden renderer benchmark](../packages/game/experiments/webgpu-culling/opaque-benchmark.md)
compares the two Three.js renderers on a shared dry, fixed-time terrain and prop
scene. The profile keeps the live Garden scene for controls and CPU picking.

### Native WebGPU testing

The 3D Garden uses WebGL 2 by default. The [Garden flag override](../WORKSPACE.md#testing-the-garden-webgpu-renderer)
requests native WebGPU for one browser. A missing WebGPU API, renderer setup
failure, non-native backend or device loss selects the existing WebGL 2 canvas.
The profile route keeps its explicit renderer selection for reproducible runs.
Use `/debug/profile/game?renderer=webgpu-native` for the whole native scene
and remove the renderer parameter for the WebGL 2 control.

Only a browser that asks for native WebGPU downloads Three's WebGPU build and
the garden's node materials. `Scene` loads them with `loadNativeGarden()`
(`scene/webgpu/nativeGarden.ts`) before it mounts anything under the native
canvas. Code that has checked `isWebGpuRenderer` then reaches them through
`nativeGarden()`. Export a new native material from `nativeGardenModules.ts`,
and import drei from `@react-three/drei/legacy`, since drei's root entry
brings the WebGPU build too. `nativeGardenBundleBoundary.unit.ts` fails when
code that WebGL visitors load imports either one.

Run these from the repository root with a local WebGPU adapter. The route
tests use a production build, synthetic account data and an encrypted flag
override. The component tests compare isolated visual effects and check
outlines and capture.

```bash
VERCEL_ENV=preview pnpm --filter garden build
GREDICE_TEST_NATIVE_WEBGPU=1 pnpm --filter garden exec playwright test --project=chromium tests/landing.spec.ts -g 'loads the signed-in garden'
pnpm --filter garden exec playwright test -c playwright.webgpu.config.ts
```

The native path bypasses the WebGL opaque cache and frame pacer. Steam,
breath, meteors and eclipse dimming sample a copy of the framebuffer for
display-space blending. Before changing the default, measure those costs,
shader warmup, GPU execution and peak memory in paired full-scene runs on
desktop and mobile. Verify live edits, garden switches, picking and recovery
from device loss on physical devices.

Date: 2026-04-29

Static inventory refreshed: 2026-08-30

Profiling comparison contract refreshed: 2026-09-02

## Auto quality and frame pacing

On standard devices, Auto limits extra sampling to the area of a 1920 × 1080
buffer. The cap follows the canvas container, between 1 and 1.5 device pixels
per CSS pixel on each axis. Larger canvases keep at least CSS resolution and
can exceed that area. Explicit quality settings and constrained Auto keep
their own caps.

After the interactive Garden reveals, standard Auto can raise an existing
30 FPS ambient request to 60 FPS. A second at 28 FPS or better starts the
trial. A second below 54 FPS at the higher target restores 30 FPS and delays
the next trial by 30 seconds. Camera interaction pauses sampling. A frame that
[waits for the GPU](./game-layered-static-cache.md#browsers-without-timer-queries)
does not count, and neither does the next one. This adds no wakeups to an idle
scene and leaves fixed simulation steps alone. Hidden scenes lose the boost.
Reduced motion, fixed-time captures, embedded scenes and the sign-in preview
keep the original cadence.

To exercise both policies use the dense profile with `quality=auto`,
`controls=1` and `deferDetails=1` on a high-density display. Record the
drawing buffer, `runtimeFrameLoop.targetFramesPerSecond`, rendered FPS and
script time per second after reveal and while panning. A higher stationary
frame rate can cost more CPU per second even as each frame gets cheaper.
Use explicit Medium for comparisons at a fixed cap and ambient target.

Both WebGL 2 and native WebGPU use the Auto policies. WebGL 2 draws live
during camera interaction and defers material, lighting and transform checks
until the view can be reused. The opaque cache rechecks layer eligibility
and waits for a stable view before capturing again. Native WebGPU bypasses
this cache.

The GLSL and WGSL ground shaders skip noise where the mask must be zero.
On WebGL each animal is one skinned draw (see
[One draw per animal](./game-fauna-world.md#one-draw-per-animal)). On native
WebGPU rigid bird and butterfly parts share draws under their own pivots.
Run `rigid-fauna-batches` with both `playwright.webgl-ci.config.ts` and
`playwright.webgpu.config.ts` to compare articulated poses, draws, triangles
and contact shadows. The native comparison holds the existing bee and
ladybug batches constant to isolate the bird and butterfly batches.

## Garden startup

The Garden scene hints the versioned grass, soil, and sand models present in
the selected garden's manifest before mounting their canvas consumers. The
signed-in Garden loads visible ground-cover sprites under the loading screen.
The HUD loads its chat, charts and settings when opened, and audio
activation skips Web Audio setup for disabled or muted playback.

A program that is linked at its first draw stops the main thread until the
driver is done. On an M4 Pro that took 10 to 45 ms per program on a first
visit and about 8 ms on later ones. On renderers with parallel shader
compilation, Garden keeps links out of the draws in five ways:

- While the loading cover is up, `createCoveredShaderGate`
  (`scene/coveredShaderGate.ts`) starts every link the scene needs together,
  depth programs of shadow casters included, and leaves an object out of the
  draw until its programs are ready. The reveal waits for these objects and
  for the GPU to finish their first draws. A driver that needs longer than
  four seconds gets the ordinary draw. These frames have holes, so a garden
  switch hides the canvas at once while the surface around it fades out
  (`GameScene.tsx`).
- A scene without a cover, such as a preview opened after the reveal, stages
  new opaque materials after its first frame in small batches
  (`scene/gardenStartupShaderPrewarm.ts`).
- `RendererProgramRetention` (`scene/rendererPrograms.ts`) holds one
  reference per program, up to 256. Three deletes a program with the last
  material that uses it, so every detail fade and bed close-up used to link
  the same source again.
- Model detail fades, close-up plants, the hover outline and open ladybug
  wings link before they are first drawn (`scene/modelLod/modelLodFadeLinks.ts`,
  `scene/useSettledGardenEffect.ts`).
- The static cache links its own three passes after the reveal and draws live
  until they are ready. They are raw shaders, because Three adds the number of
  lights to the key of any other program.

A linked program still costs time at its first draw: Three then asks the
driver about it, and the answer waits for every draw before it. So
`isMaterialLinked`, `readMaterialsOnceLinked` and `readObjectPrograms`
(`scene/rendererPrograms.ts`) ask as soon as the program is ready. Firefox has
no parallel compilation, and its next paint waits for every link under way.
Close-up plants link one program at a time there.

A new effect that appears after the reveal should link ahead in the same way.
Start with `linkMeshesAhead`, and check with a fresh browser profile: the
browser keeps linked programs on disk, so a second visit hides most of the
cost.

Terrain chunks keep their instanced fallback while merged geometry commits
in frame-budgeted groups. The block picker uses the logical terrain data
throughout both stages.

The signed-in Garden keeps its loading indicator over the canvas while the
displayed garden's required models decode and its visible details settle.
These include terrain geometry and edge textures, ground cover, raised-bed
overlays, the crop detail selected for the opening view, and animals visible
at startup. The renderer submits a full live frame with current shadows
before the loader and input lock clear together. Each displayed garden has
its own reveal on the same renderer. Slow assets keep the cover up. A
terminal asset error allows a degraded frame once the remaining work settles.

The indicator estimates progress across runtime startup, the garden data
query, model decoding and scene preparation. Decoded models advance the
current garden's part of the estimate. The bar eases between updates and
reserves completion for the reveal frame. An interrupted garden switch
starts a fresh estimate for the newly displayed garden.

Exercise the interactive startup path on the production profile route with
`controls=1&cameraProfile=1&deferDetails=1`. Measure both when the loader
clears and when the first complete frame is visible. The canvas's
`data-garden-initial-reveal` attribute reports `ready` or `degraded` after
the renderer submits the reveal frame.

For startup comparisons, run the medium-quality 625-stack, 661-block fixture
from a production build. Record the first canvas draw, picker readiness, the
worst early frame interval, and time to full detail separately. Replay the
same clicks from picker readiness and again after startup settles. Include
both fresh browser contexts and reloads with the HTTP cache populated.

## Summary

The [fauna GPU investigation ledger](./game-fauna-gpu-investigation.md) retains
the inconclusive 2026-09-13 diagnostics and records the repaired #4777
integration's 2026-09-15 acceptance. The new subject passes the unchanged strict
contract-v6 comparison (344/344 comparisons, 42/42 invariants) and all 23
standalone acceptance runs. This satisfies the former #4802 release blocker
without claiming a native-driver explanation for the historical measurements.

The 2026-04-29 analysis did not find the scene asset-bound. Game models are now
split into one runtime GLB per asset under `apps/garden/public/assets/models`,
generated from one Blender source file per asset under `assets/game-assets`.
At that refresh the runtime inventory contained 146 GLBs totaling 14,648,032
compressed bytes (13.97 MiB), while the generated manifest exposed 145 asset
names. The extra file was the obsolete `BlockStoneStairsHalf` compatibility
asset, which the runtime manifest excluded; it has since been removed, so the
inventory now matches the manifest. Mesh, primitive, vertex, material,
texture, and animation totals have not been remeasured against this expanded
asset set, so the static refresh alone does not reconfirm the earlier
asset-bound conclusion.

The optimization already made since the first pass is meaningful: the scene no
longer mounts the old one-second game-time manager. Environment, sun/moon, plant,
and suggestion code now read `useSnapshotTime()`, which removes recurring React
state churn from normal unfrozen time. That should help idle stability and avoid
unrelated scene re-renders.

The earlier analysis attributed the remaining cost to render policy and
auxiliary systems rather than raw model complexity: continuous frame loops,
high-resolution shadows, many shadow casters/receivers, per-instance snow
overlays, CPU-updated weather particles (since moved to the vertex shader),
per-sprite billboard callbacks, and
detailed plant/decoration layers. The cross-tier matrix below exercises one
deterministic garden, not the full asset catalog; current before/after profiles
must establish which of these costs still dominate.

The latest implementation pass added explicit game quality tiers, canvas DPR
caps, tiered shadow maps, low-tier shadow disabling, tiered rain/snow particle
counts, detail-layer gates, and profiling metadata. Mobile low quality now
renders at a 1x canvas backing store, disables dynamic shadows, cuts weather
particles, disables ground decorations, and only mounts snow overlays once the
coverage threshold is high enough to matter. The default profile command now
builds the production app and starts it with `pnpm start` so future reports are
not accidentally based on `next dev`.

## What changed since the first analysis

- `packages/game/src/hooks/useGameTimeManager.ts` is gone.
- `packages/game/src/hooks/useSnapshotTime.ts` returns `freezeTime` or one
  mount-time snapshot, so normal time no longer advances through React state.
- `packages/game/src/GameScene.tsx` no longer calls a time manager hook.
- `Environment`, `SunMoon`, `RaisedBedPlantField`, and
  `RaisedBedFieldSuggestions` use `useSnapshotTime()`.
- The latest pass added explicit quality tiers, DPR caps, smaller tiered shadow
  maps, low-tier shadow disabling, weather particle caps, profiling metadata,
  app-level `deferDetails` on the main garden page, snow-overlay coverage gates,
  ground-decoration density gates, and static sprite billboard rendering.
- Game assets are split by model unit. The main scene loads only the GLBs in
  its garden's scene manifest: current-scene assets first, then the garden
  being switched to, then idle fauna and optional states. Decoded GLTFs are
  refcounted and evicted under a byte budget. See
  [game-scene-resources.md](./game-scene-resources.md).
- The latest instancing pass moved base rendering for additional repeated block
  types into instanced meshes, including water blocks, raised beds, shade,
  garden boxes, pots, cactus variants, dead trees, buckets, watering cans, water
  wells, composters, cat pillows, fences, stools, bird houses, gift boxes, and
  remaining ground block variants.
- The 2026-06-01 dense-scene pass replaced Drei per-instance children with
  chunked raw `InstancedMesh` updates, batched ground decoration sprites by
  atlas sprite/material, retained decoration wind motion through a batched
  shader path, and rendered repeated rain/snow overlays with shared instanced
  overlay meshes. Instanced block control wrappers are skipped for no-control
  profile scenes and for covered instanced blocks, so stacked scenes no longer
  mount buried grass controls under every top block.
- The 2026-07-03 terrain/water chunk pass added merged geometry output for
  stable grass, sand, snow, and dirt terrain chunks while preserving the
  existing instanced path for animated or interactive blocks. Water tops now
  batch many foam-edge variants inside chunk meshes with per-vertex foam
  and shore-depth attributes, and merged water side walls are partitioned by
  chunk while still checking all water neighbors to avoid chunk-boundary side
  seams. Water meshes carry sampled depth-map attributes: top surfaces grade by
  water-column depth plus shaped terrain angle/corner depth under the surface,
  then smooth those samples across adjacent top surfaces so flat stepped
  columns shade as a continuous depth field instead of abrupt per-block bands.
  Shore-distance color also uses smoothed per-vertex samples so flat water near
  banks, islands, and garden edges fades toward deeper color gradually. Side
  faces receive the same smoothed top-edge depth and shore samples, matching the
  top color at the bend before easing darker down the wall. Shore foam still
  follows exposed edges, and color/opacity ease continuously with depth instead
  of snapping at a fixed block threshold. Production profile runs should be used
  for before/after budget decisions.
- [Retained garden chunks](game-retained-chunks.md) preserve unchanged scene
  packets and geometry buffers during garden edits. Large terrain merges use
  transferable worker buffers; small patches use a measured synchronous budget.
  Water-side rebuilds retain the existing cardinal-neighbor occlusion rules.
- Waterfalls (2026-11-26, `entities/waterfall/`) turn exposed water walls into
  falling sheets in the water shader and add one merged extras mesh (landing
  foam, spills, island-edge run-outs) per water side chunk that has a fall,
  drawn in a single pass without depth writes. Side walls no longer merge
  across columns that land at different heights. On the nine-island water lab
  at low quality that measured +9 draws (86 to 95) and about +1,100 triangles;
  the fauna-heavy farm has no water and stayed at 599 draws / 96,859 triangles
  on high. The waterfall adds no lease: its streaks and foam animate on the
  existing `water-surface-animation` owner, so fixed time and reduced motion
  still let the scene idle. Winter changes to the extras read the shared grass
  snow uniform, and only while the quality tier draws grass snow.
- Block water is drawn once per mesh (2026-12-23). Three draws a see-through
  double-sided mesh twice, back faces first, and looks its program up again
  for each pass. The body of water hides its own far faces, so one pass gives
  the same picture with half the draws. A chunk that holds both a shallow top
  (under 0.6 of a block deep, over a slope) and a rounded lip is the
  exception: its far lips show through the top, so all tops of that water
  style keep the two passes (`waterLipsShowThrough` in
  `entities/waterChunkGeometry.ts`). The faded copies of the layout preview
  also keep them. At High, the high-target garden went from 292 to 282 draws
  and from 0.87 to 0.75 ms of CPU time per scene render, the dense garden from
  238 to 224 draws and from 0.68 to 0.51 ms (M4 Pro, the same water in one and
  two passes on one page). `forceSinglePass` on glass, wings and the water of
  wells and barrels changes the picture, so those keep two passes. Water
  without algae also skips the two algae noise lookups, which saves 0.19 of
  12.9 ms when a pond fills a 2560 × 1440 picture.
- Snow and rain overlays are optimized for repeated instanced blocks, but many
  non-instanced entities can still mount per-block `SnowOverlay` meshes when
  snow makes them visible, so snow profiles can remain overlay-bound outside
  the repeated instanced block path. Since 2026-11-24 rain mounts no
  per-entity `RainWetOverlay` copies, and since 2026-11-25 no instanced
  block wet overlays either: the wet look lives in the base-ground
  material.
- The remaining expensive areas are continuous `useFrame` systems, snow overlays
  outside the repeated instanced block path, CPU weather loops, plant/detail LOD,
  and profiling noise from app-level providers.

## Model detail

The garden uses the projected diameter of each GLB model in CSS pixels. This
accounts for the authored bounds and the scale of the placed model. Overview
zoom changes the diameter of every copy. In the avatar's perspective view,
depth can give two copies of the same prop different geometry inside one
instance chunk.

At Medium quality the nominal boundaries are 200 pixels for full detail and
80 pixels for medium detail. A 12% band around each boundary prevents flicker
during small camera movements. When zooming out, a full-detail model switches
to medium below 176 pixels and to far below about 70 pixels. Low multiplies
projected size by 0.6, Medium by 1 and High by 1.4. Auto uses the selected
device profile, including 0.8 on constrained devices. Custom exposes the scale
in **Detalji modela**. The adaptive High governor applies its current quality
factor to this scale.

The scene's `ModelLodScheduler` keeps the last usable mesh through camera
motion. It measures the latest camera after 120 ms of quiet. Long gestures
and avatar movement get small samples after 1.2 seconds. A scene deadline
wakes an idle canvas. Existing fades continue, and new work is staged over
subsequent frames. Orthographic instance groups check their current tiers
before scanning placements. Perspective views still use individual depths.

The queue checks elapsed work between groups and limits new transitions,
since uploads and extra draws cost time after selection. A previous frame
above 16.7 ms reduces the slice from 2 ms to 0.75 ms. One group can exceed
that budget. Prop packet commits during these fades share a shadow refresh
for at most 450 ms. Edits, terrain, light changes, initial reveal and
placement flushes retain their normal refresh rules.

Opening a raised bed disconnects block controls and cancels any in-flight
pickup. The garden objects, materials and placement animations stay mounted.
A tap bounce returns to its starting pose, so it does not start a placement
shadow cycle. A real change during the bounce waits for the resting pose.
Prop and plant proxy changes can share a shadow pass after the camera and
detail fades settle. A scene deadline bounds this wait to 1.5 seconds for
a tap or 2.5 seconds for a bed transition. A new trip gets a fresh deadline
if the previous fades are still in progress.
Initial reveal, terrain and real edits bypass the detail queue.

Each qualifying source mesh supplies up to two extra index buffers. On the
first request for cheaper geometry, meshoptimizer targets 55% and 24% of the
original triangles. An idle callback or timer sends one copied mesh at a
time to a shared worker. The worker welds vertices, prepares appearance
attributes and runs meshoptimizer. Only indices and material group counts
come back. The worker retires after 15 seconds without work. A blocked or
failed worker leaves the authored mesh in place. The browser never runs
the simplifier on the rendering thread.

Error limits, border locking, material groups, UVs, normals and vertex
colours constrain the result. Meshes under 60 triangles and unsupported
deformation or draw ranges retain their source geometry. All placements
share the generated indices and original vertex attributes until the source
is disposed. Disposing a source also cancels queued work or discards its
in-flight result.

An animal merged into one skin is not simplified again.
`registerMergedModelLod` joins the tiers of its parts into one index, and the
skin changes tier once all of them are ready. Parts of up to 60 triangles
keep their authored shape there. They are eyes, glints and feet, and a glint
that is thinned on its own sinks into the eye it sits on.

A model whose small details share one primitive with the surface under
them calls `keepAuthoredModelDetail` and keeps its authored geometry at every
distance. The hedgehog does: its rig has one material, so its eyes, glints,
nose and ear linings are vertex-coloured pads inside the head primitive. The
medium tier (1,518 triangles) keeps the face, but the far tier (648) sinks or
distorts those pads: the eyes turn to crescents and the ear linings vanish.
At the default zoom of 100 a hedgehog is small enough for the far tier at
every quality level (Low below about zoom 245, Medium below 147, High below
105), so the opt-out costs about 1,560 extra triangles for each hedgehog on
screen: 2,208 instead of 648. Only one hedgehog visits a scene at a time
(`hedgehogVisitLimits.perScene`).
Capping it at the medium tier would be the cheaper fix if that cost matters.

Opaque model surfaces crossfade with complementary pixel masks over 180 ms.
Reduced motion switches directly. Stable prop instances return to the existing
render packets after the transition. A surface with a visible snow overlay
keeps its authored geometry so snow follows its faces and openings. Distance-based
detail resumes when the overlay disappears. Terrain, weather overlays and
generated plant fields use their existing specialized render paths.

To inspect a block, open `/debug/entities/DesertStoneSmall` in the garden
dev server. Expand **Debug**, turn on **Model LOD** under **Scene**, and zoom.
Green wireframes show full geometry (LOD 0), amber shows medium (LOD 1), and
violet shows far (LOD 2). The wireframes add draw calls while the switch is on.
A new single-block sandbox starts centered. If an older sandbox opens off
center, **Reset** clears that sandbox's saved layout and loads the centered block.

On 2026-12-01, a Node 26 geometry audit over the 174 shipped GLBs found a
smaller far tier in 160 assets. Summed once across their authored scene meshes,
the three tiers contained 343,609, 218,457 and 111,725 triangles. These counts
measure model geometry. Frame rate and draw calls also depend on placements,
materials, shadows and the device.

The headless Chromium WebGL component test on the same date measured the
placed chestnut cart at 5,388 → 2,962 → 1,290 rendered triangles, then 5,388
on the return zoom. In the avatar view, two instanced cart bodies within one
chunk submitted 3,738 triangles together, with 3,016 for the near copy and
722 for the far copy. These fixture counts exclude weather and the shadow pass.

On 2026-12-02, increasing the thresholds from 120/45 to 200/80 reduced the
placed cart from 5,388 to 2,962 triangles at Low quality and zoom 110. At zoom
40 it dropped from 2,962 to 1,290 triangles at the same camera position.

## Current static snapshot

Source inventory refreshed from the current workspace on 2026-08-30. Geometry
figures explicitly marked as historical retain the 2026-04-29 evidence boundary:

| Area | Current value | Notes |
| --- | ---: | --- |
| GLB size | 14,648,032 compressed bytes (13.97 MiB) across 146 files | source-backed file inventory; no runtime transfer or decode cost is implied |
| Generated manifest asset names | 145 | names exposed by the generated runtime manifest |
| GLB meshes | historical: 59 | not remeasured; 2026-04-29 count covered the earlier 31-file split |
| GLB primitives | historical: 75 | not remeasured; 2026-04-29 count covered the earlier 31-file split |
| GLB vertices | historical: 22,300 | not remeasured; 2026-04-29 count covered the earlier 31-file split |
| GLB triangles | not remeasured | expanded asset inventory needs a fresh geometry audit |
| GLB textures | not remeasured | the previous one-source-texture result is not asserted for the expanded inventory |
| Runtime `useFrame` registrations / source files | 59 / 48 | coarse current source count in `packages/game/src`; registrations are not equivalent to active callbacks in every scene |
| `castShadow` / `receiveShadow` occurrences | historical: 109 | not remeasured; coarse 2026-04-29 source count in `packages/game/src` |
| Directional shadow map | low: off, medium: 2048, high: 4096 | legacy default was 8192 |
| Canvas DPR policy | low: cap 1, medium: cap 1.5, high: cap 2 | set as a DPR cap, not a forced upscale |
| Weather particle policy | rain: 840 × tier (high 1, medium 0.7, low 0.35) × rainy^1.3 × view area over 1280 × 800; snow: 520 × tier (1, 0.6, 0.3) × snowy × view area | one instanced draw each, animated in the vertex shader; counts are continuous (2026-11-24 weather restyle, `scene/weather/weatherTierCaps.ts`); profiler reports active rain/snow counts |
| Weather prop policy | top-band clouds 10 / 7 / 4 plus the overcast deck (two draws), cloud shadows 6 / 4 / 0, splash rings 29 / 14 / 0, swooshes 4 / 2 / 1 (high / medium / low) | caps derive from the tier, no fields in saved custom profiles; every layer holds a render lease only while it moves |
| Ground decoration policy | low: off, medium: 50%, high: 100% | skipped in far zoom and reported in profile metadata |
| Snow overlay policy | low: min coverage 0.35, medium: 0.08, high: 0.02 | overlays are not mounted below the tier threshold |

## Runtime measurements

These measurements were taken against the running `apps/garden` dev server on
port 3001. They are useful for direction, not as final product benchmarks. Dev
mode includes Next.js compilation/HMR, auth fetches, PostHog/session tooling, and
warnings that will not exactly match production.

### Weather restyle (2026-11-24)

Measured on the shared dev server at
`/debug/profile/game?profile=fauna-heavy&quality=high&date=2026-06-15`,
1280 × 800, DSF 1, midday, live time: the median of about 20 renderer stats
receipts over 10 s (`rendererRenderCalls`, `rendererTriangles`, including the
shadow pass). Draw counts and triangles do not depend on the dev build;
timings were not measured. The first column is the farm before the restyle
(WEATHER-MAP, same method).

| Weather | Before: calls / triangles | Now: calls / triangles | Weather pieces now |
| --- | ---: | ---: | --- |
| Clear | 599 / 96,859 | 599 / 96,859 | none, no weather lease |
| Overcast | 520 / 105,930 | 474 / 83,679 | 10 band clouds and the deck, 6 shadows |
| Heavy rain | 618 / 148,234 | 510 / 107,780 | 840 drops, 29 rings, 1 puddle, deck, 6 shadows |
| Storm | 618 / 148,234 | 512 / 107,876 | as rain plus 12 rim and 1 sky mist roll (one draw), 3 swooshes, 7 leaves |
| Snow | 629 / 195,626 | 613 / 186,980 | 364 discs, 44 icon flakes, 13 sparkles, 9 clouds, 5 shadows |
| Fog | 491 / 83,719 (08:00 mist) | 476 / 83,771 | 12 rim rolls and 2 sky rolls (one draw, 28 triangles), 7 clouds |
| Heavy rain, low tier | 604 / 144,024 | 508 / 105,834 | 294 drops, no rings, 4 clouds, no shadows |
| Heavy rain, medium tier | - | 510 / 106,936 | 588 drops, 14 rings, 7 clouds, 4 shadows |

Rain, storm, snow and fog were re-measured on 2026-11-25 after round 2:
the instanced block wet overlays are retired, the mist rolls draw as one
instanced draw of 2-triangle quads (they were 648 triangles a roll), and the
winter round tree is bare.

- The plan's rain budget is at most 600 draws and about 110,000 triangles,
  and since 2026-11-25 rain meets both. The instanced block wet overlays
  (`InstancedRainWetOverlays` in `EntityInstancesBlock.tsx`) are retired. On
  the farm they were exactly 24 draws and 19,044 triangles: heavy rain on
  high went from 534 / 126,824 to 510 / 107,780, medium from 534 / 125,980
  to 510 / 106,936, and low from 532 / 124,878 to 508 / 105,834. At zoom 170
  in full rain they changed only 0.1 to 0.2% of pixels by more than 30 in
  RGB. Storm went from 537 / 135,966 to 512 / 107,876: 24 draws and 19,044
  triangles are the overlays, and 1 draw and 9,046 triangles are the mist
  rolls, now one instanced draw. The wet look comes only from the
  weather-integrated base-ground material: flat ground blocks (grass, sand,
  dirt, dry and swamp ground, stone, gravel, polished stone, snow) and the
  terrain rim and verge, plus puddles and splash rings. Angles, corners,
  stairs and props show no wet look. The farm reports 0 avoided and 0
  fallback `weatherSurface` overlays in rain (24 / 19,044 fallback and
  18 / 3,972 avoided before). The profiler's rain expectations are 0 and 0
  in both modes, and the rain legacy and integrated scenarios run once each
  and are no longer a pair, because no overlay is left for the integrated
  surface to save.
- With clear and still weather no weather layer holds a render lease. The
  default island still renders through its own `fauna:*` and `plant-sway`
  leases, and the farm through its fauna leases and
  `time-driven-materials`. Lying snow on a clear, still day adds no lease
  either. The snow sparkles have no lease of their own: they twinkle only
  on frames that another lease (or a base frame rate) already renders
  (`useSceneContinuousRenderReader` in `SceneTime.tsx`, backed by
  `GameRuntimeScheduler.isRenderingContinuously()`). One-off frames do not
  move them, and when nothing else renders they hold still. On the default
  island with lying snow (`staticIdle=1`, `date=2026-01-15`, weather
  `{cloudy: 0, snowy: 0, snowAccumulation: 30}`) the leases went from
  `fauna:*`, `plant-sway`, `snow-sparkles` (10 fps) to `fauna:*` and
  `plant-sway`, and the 14 sparkles redraw with the scene at 30 fps. Under
  reduced motion only `fauna:*` is left and no sparkles draw. In the
  static-idle profile (`fixedTimeSeconds`, no fauna or plants) lying snow
  holds no lease and renders no frames. The default profile publishes
  `runtimeFrameLoop` data only while the profile controller is on
  (`staticIdle=1`, `profile=fauna-heavy` or another controller flag), so
  check leases there.
- Weather changes no longer recompile the lit programs. A clear sky keeps
  an inert fog attached (it starts far behind the camera), so the `FOG`
  variant never toggles, and the cloud shadow code is patched into every lit
  material when the shadow layer mounts on a tier that has shadows (the
  shader skips it while no shadow shows, and the static cache takes its
  second, shadowed capture only while one does). On the default island at
  1280 × 800 on the dev server (2026-11-25), clear to overcast linked 1
  program with no long task (31 programs and two long tasks of about 135 ms
  before), and overcast to clear linked none (13 to 15 and a 140 to 158 ms
  task before). Re-checked after round 2 the same day: still 1 program and
  no long task for clear to overcast, none for overcast to clear. The
  `weather-transitions` profiler scenarios were not re-run on a production
  build.
- Snow that is setting in or melting draws its overlays as a translucent
  dusting in the transparent pass (`snowCoverRules` in
  `snow/snowShader.ts`), so the blocks they cover leave the static cache
  until the cover is opaque again.
- A garden with a magic snow block (`Block_Snow_Falling`) keeps its
  base ground on the weather-integrated material at all times, as on a
  rainy, snowy or frosty day: the ground draws the block's local snow cover
  itself (`snow/localSnowCover.ts`) and no snow overlays of its own (it also
  draws sparse weather snow itself there). It stays in its static packets and,
  once the cover has settled, in the static cache. The chunks within the
  cover's reach keep their authored tiles, because the cover is deeper toward
  its patch: they do not use the merged block surface with hidden faces culled
  (`GreedyBlockMesh.tsx`). A model
  type with a copy within the cover's reach keeps its authored geometry at
  every distance, as under weather snow ("Model detail"). Local cover is
  uniforms only (up to 12 rectangles shared by every snow material: 8 live,
  4 melting), no program variant, and equal ground materials still share
  (the cold-weather draw budget in `apps/garden/tests/cold-weather.spec.tsx`
  is unchanged). Snow overlays of props mount for it only on the entities
  and chunks it reaches (the patch plus 4 tiles). The block's snowfall is
  two instanced draws per patch, up to 480 flakes × the tier's snow
  multiplier. Overlay counts in the profile metadata follow weather snow
  only and do not count overlays mounted for local cover. Not profiled with
  `profile:game`.
- Not run: `pnpm --filter garden run profile:game` with the weather
  scenarios. It builds and starts a production server, which the shared
  worktree's dev server makes unsafe. The `game-rain-mobile` and
  `game-snow-mobile` smoke budgets are therefore not re-measured.

### Terrain edges (#5925, 2026-12-02)

The party style (#5874) added grass verges where lawn meets a path and a
rounded lip on every exposed terrain side. They used the lawn's procedural
ground shader per pixel, and their thin triangles leave most 2 × 2 pixel
quads partly covered, so an edge pixel cost about four lawn pixels. The rim
lips and verges now work the ground pattern out per vertex
(`entities/terrainRim/terrainEdgeMaterial.ts`, `pattern: 'vertex'` in
`entities/helpers/groundPatchMaterial.ts`); geometry, draws and triangles
are unchanged.

Measured again on a quiet machine on 2026-12-03 with the fenced frames'
clock fixed (measurement mode `r3f-advance-readpixels-fence-v3`). These
figures replace every earlier one here: those were taken with a clock that
ran a thousand times too fast (see below). Method: production builds
(`next build` and `next start`) of `main` at `9c8167e6e` and of the branch
at `67328038c` (`main` with #5922 and #5925 merged), served side by side
from two scratch worktrees, and the branch's fenced frame scenarios of
`profile-game-scene.mjs` (see "Repeatable profiling reports" below) run
against each server in turn. Each run waits for the fixture's plants, takes
the profiler's 5 s warm-up and 5 s sample, then times 150 frames of the
scene's own react-three-fiber loop back to back after 30 warm-up frames.
Each frame moves the scene's clock on by 1/60 s and is ended by a 1 × 1
`readPixels`. A run's figure is its median frame. The page is
`/debug/profile/game?mode=details&profile=high-target&controls=0&details=1&hud=0&debugHud=0&staticSceneCache=legacy`
with the row's `quality` (the terrain drawn live, as during camera moves
and cache captures). There were six rounds, `main` first in odd rounds and
the branch first in even ones, with 3 runs per row and build in each, so 18
runs per row and build. The table gives the median of the runs with their
range. Chromium reports `performance.now()` in 0.1 ms steps here, so a
median of an even count of runs can end in 5.

Machine: a Mac mini with Apple M4 Pro (12 CPU cores, 16 GPU cores, 24 GB),
macOS 27.2.1 on mains in High Power mode, with the display asleep;
headless Chromium 151.0.7922.34 (Playwright 1.62.1) on ANGLE Metal. No
other builds or tests ran, and each build's runs started only once the
1-minute load average was under 3 and no other process used more than 30%
CPU. The 1-minute load average, sampled every 20 s through the six rounds,
had a median of 1.7 and ranged from 0.8 to 2.9. Background processes
(Spotlight, update and crash-report services, other open apps) took about
two CPU cores at most, in single samples; no run stood out with them, so no
round was discarded.

| High-target garden, terrain drawn live | `main` | Branch | Branch vs `main` |
| --- | ---: | ---: | ---: |
| Low tier, 1280 × 720, DPR 1 | 7.10 ms (6.1–8.9) | 5.40 ms (4.7–7.1) | −24% |
| Low tier settings at DPR 2 (2560 × 1440) | 14.70 ms (14.6–14.9) | 11.25 ms (10.8–12.3) | −23% |
| High tier, DPR 2 (2560 × 1440) | 15.30 ms (15.2–15.5) | 11.80 ms (11.4–13.9) | −23% |
| Emulated phone: low tier, 390 × 844, DPR 1, CPU 4× | 10.00 ms (6.9–10.5) | 7.80 ms (7.6–8.2) | −22% |

Draws and triangles per frame match between the builds: 300 and about
51,500 at the low tier, 300 and 51,618 in the DPR 2 low-tier row, 303 and
64,436 at the high tier, and about 160 and 35,800 on the phone. They move
by a few draws between runs as the animals come and go (296 to 300 at the
low tier, 159 to 160 on the phone). The low tier at 1280 × 720 is the
noisiest row: the same build moved by up to 2.8 ms between runs there.
Elsewhere a build's runs stayed within 1.5 ms, apart from one branch run
at the high tier (13.9 ms) and one `main` run on the phone (6.9 ms).

On the branch the edge probe finds 95 edge meshes, of which 26 draw
(23,040 triangles) at 1280 × 720 and 2560 × 1440 and 24 (20,828
triangles) on the phone. It puts them over an empty frame at 0.40 ms
(0.0–1.3) at the low tier, 0.20 ms (0.1–0.5) in the DPR 2 low-tier row,
0.35 ms (0.2–0.7) at the high tier and 0.55 ms (0.2–0.8) on the emulated
phone. On `main` it finds no edge meshes and no edge draws, since no
material there carries the tag, and empty frames draw nothing on either
build. The probe's plain render of the whole scene, without the game's own
passes, shows the same gap as the frames (`main` against the branch,
medians): 6.40 against 5.10 ms at the low tier, 14.50 against 10.90 ms in
the DPR 2 low-tier row, 15.10 against 11.40 ms at the high tier and 9.15
against 7.20 ms on the phone. The probe draws through Three's plain render
and does not move the clock.

With the default static scene cache, which is what players get, the same
four scenarios without `staticSceneCache=legacy` were run in two more
rounds (`main`, branch, branch, `main`; 6 runs per row and build; load
average median 1.5, from 1.0 to 3.4, the peak a single sample). They point
the same way: 6.70 against 5.85 ms (−13%) at the low tier, 14.80 against
11.15 ms (−25%) in the DPR 2 low-tier row, 15.45 against 11.75 ms (−24%) at
the high tier and 10.00 against 7.80 ms (−22%) on the phone, with the draws
and triangles of the legacy rows. The low tier's gap is smaller here, but
both builds' runs there (6.4–6.9 and 5.1–6.6 ms) fall inside their legacy
ranges. On this garden the cache turns itself off: every run reports
`staticOpaqueSceneCacheState` `bypass` with the reason `low-benefit`, with
53 to 58 frames drawn from the cache against 246 to 298 bypassed by the end
of the sample. So on a garden this full the cache does not hide the edges:
players with it draw the terrain live too, at these costs. Where the cache
holds, the terrain, edges included, is drawn live only on camera moves and
cache captures. (Since 2026-12-23 the cache stays on in this garden, and only
terrain tops that wear frost are drawn live; see "Engine pass" below.)

The build before the party style, `32f6305e9`, was measured in three more
rounds on the quiet machine against both builds above, at the low tier at
1280 × 720 and on the emulated phone (the order rotating, 3 runs per row
and build in each, 9 in all; load average median 1.4, from 0.9 to 2.3).
At the low tier the branch is back about where that build was: 5.30 ms
(4.5–7.6) before the party style, 6.80 ms (6.2–8.3) on `main` and 5.50 ms
(4.8–5.9) on the branch. On the phone it is not: 6.80 ms (6.1–7.0),
9.80 ms (7.6–10.1) and 7.80 ms (7.6–7.9). That build has 232 draws and
31,498 triangles per frame at the low tier and 115 and 14,504 on the
phone, against 300 and about 51,500 and 160 and 35,800 since. It is 69
commits behind `main` (the party style among them, with the hedgehog and
mulch restyles and dependency updates), so these gaps are not the party
style's alone.

"DPR 2" in the low-tier row is the low tier's settings with a DPR 2 backing
store (2560 × 1440), since the low tier caps DPR at 1. No fenced-frames
scenario reproduces it: for these runs a scratch wrapper around the
profiler added it as a fourth scenario. It is a custom quality profile
written before the page loads, with `quality` left out of the URL:
`localStorage['game-quality-setting'] = 'custom'` and
`localStorage['game-quality-custom-profile']` set to
`{"cloudShadowMode":"hard","dpr":2,"groundDecorationDensity":0,"modelDetailScale":0.6,"rainParticleMultiplier":0.35,"shadowMapSize":2048,"shadows":false,"snowOverlayMinCoverage":0.35,"snowParticleMultiplier":0.3}`.
The shadow map size has to be 1024, 2048 or 4096: a stored profile with
the low tier's 0 is rejected and the medium defaults are used instead
(`scene/gameQuality.ts`); with shadows off the size is unused. Choices
keyed to the tier rather than to these values follow the custom tier, not
the low one: plant leaves keep their full shape and up to 8 garden lights
are drawn instead of 4, among others. So the row is close to, not the
same as, the low tier at DPR 2.

The phone is emulated, not measured: low tier, 390 × 844,
DPR 1, mobile and touch, CPU throttled 4× through CDP
`Emulation.setCPUThrottlingRate` while timing, on the same Mac GPU. No real
phone or other low-end device was measured.

The first figures, recorded here earlier on 2026-12-03, used measurement
mode `r3f-advance-readpixels-fence-v2`, which stepped the clock wrongly.
The garden's canvas runs react-three-fiber's manual clock (frameloop
`never`), which takes seconds, but v2 passed it `performance.now()`
milliseconds, added 1000/60 per frame and flushed R3F's global effects. So
the first warm-up frame moved the clock on by about three hours (the page's
age in milliseconds, read as seconds) and every timed frame handed
`useFrame` a delta of about 16.7 s. v3 moves it on by 1/60 s and runs no
global effects, as the game's own loop does (`scene/sceneRootRuntime.ts`).
Run against each other on the branch build (3 runs per row each,
alternating; load average median 1.9, from 1.5 to 3.3), v2 drew more and
took longer in every row:

| Branch, terrain drawn live | v2 clock | v3 clock | v2 vs v3 |
| --- | ---: | ---: | ---: |
| Low tier, 1280 × 720, DPR 1 | 7.30 ms (6.8–8.9), 380 draws | 5.00 ms (4.7–6.5), 300 draws | +46% |
| Low tier settings at DPR 2 (2560 × 1440) | 12.20 ms (12.2–12.9), 380 draws | 11.10 ms (11.0–11.3), 300 draws | +10% |
| High tier, DPR 2 (2560 × 1440) | 13.30 ms (13.3–13.7), 339 draws | 11.70 ms (11.6–13.3), 304 draws | +14% |
| Emulated phone: low tier, 390 × 844, DPR 1, CPU 4× | 10.50 ms (10.5–10.9), 256 draws | 7.80 ms (7.7–8.3), 160 draws | +35% |

After the v2 frames the clock read 14,083 to 14,384 s, against 15 s with
v3. The fauna simulation ran about three times as many steps (364 to 397
against 120 to 153 over a run's frames and probe), and the animals ended up
elsewhere: the animals in view went from 10 or 11 to 6 or 7, against 9 or
10 with v3, and a butterfly often left where with v3 one or two more
arrived. The
fixture's clear-day weather (no cloud, rain or wind) did not change,
captures before and after the frames looked normal with either clock, and
at the low tier every draw went to the screen with either clock, so v2
added no render pass. So the v2 figures, draws and triangles included, were
inflated, most where a frame costs the GPU least (the low tier at 1 × and
the CPU-throttled phone). The v2 table had `main` at `edcf3303f` at 8.00,
15.80, 16.30 and 13.00 ms against 6.35, 12.70, 13.55 and 10.65 ms for the
branch at `2714e20e1` (low tier, DPR 2 low-tier row, high tier, phone),
with about 371, 370, 326 and 256 draws. Its gaps (−17% to −21%) were a
little smaller than v3's (−22% to −24%); the branch led in every row with
either clock.

Earlier history, all taken with the same millisecond clock and so inflated
the same way: four v2 rounds earlier that night, with the display on (load
average median 3.1), agreed with the v2 table, and two more that
overlapped another project's .NET build and tests were discarded. On
2026-12-02 the Mac was shared with other agents running Blender and
browser tests (GPU utilisation about 70% before any run; the same build
moved by up to 40% between rounds). There a scratch script gave the low
tier at 1280 × 720 9.25 ms on the pre-party-style commit `32f6305e9`,
13.47 ms on `main` at `13866196e` and 9.62 ms on the branch, and the
fenced-frames set gave `main` 12.2 against the branch's 9.2 ms. A
one-build experiment on that machine (3 rounds, low tier 1 ×, medians) put
the terrain without verges and lips at 7.16 ms against 10.61 ms with them,
and edges with a flat material at 7.16 ms against 7.09 ms with the pattern
per vertex, so the per-vertex pattern costs about what no pattern does.
Fewer rows on the lip's rounds (3 and 2 instead of 6 and 6) alone took
12.16 ms, no better than as is, and was not kept.

The profiler's sample window comes before the fenced frames and does not
depend on their clock, and it did not separate the builds on either
machine. On the quiet machine the median p50 frame interval was 10.6 to
10.9 ms and the median p95 26.35 to 27.1 ms in every row on both builds.
On the shared machine rendered FPS sat at the 30 FPS target with p50
intervals of 11.1 to 14.5 ms on both; the GPU timer's p95 moved (17.9 to
19.4 ms on `main`, 11.4 to 12.9 ms on the branch) but its total over the
window did not. The first version of the edge probe also drew animals that
arrived after it listed the scene, so its edge counts were too high; v2
fixed that, and v3 keeps it.

The look stays within GAME_ART.md ("Terrain") but is not identical: fine
ground pattern no longer runs onto the lips. Captures of the branch
against `main` (high-target and default gardens; day, night, frost, snow,
snow onset and rain; low, medium and high; desktop and phone; zoom up to
220 and DPR 2; grass, sand and dirt ramps and corners) differ only on the
lips and verges, apart from what moves between captures. A second check
covered a garden of every edge (raised grass, dirt, sand, snow, swamp and
dry plateaus, ramps and corners, a dirt path with verges, a sand shore) at
zoom 90 to 400, with a rotated camera, rain-wet, frost, lying snow, the
legacy weather surfaces and the static cache on. Its largest differences:
14 of 255 by day and 17 in rain where sand ripple strips no longer cross a
sand lip (zoom 90), 18 where a moss streak no longer crosses a swamp lip
(zoom 400), 5 to 10 on grass lips (also along 9- and 10-tile straight runs
at zoom 400), 6 on snow lips, 4 on dirt lips and 3 on verges. Lying snow
is identical. No seam, z-fighting or break between verge and lawn showed,
and frost, rain-wet, the legacy weather surfaces and the static cache
differ only as much as day does. No shader errors were logged in any
capture. Under SwiftShader the committed screenshots that show lips and
verges change by up to 7 of 255, below every comparison's threshold.

### Animal polish (#5921, 2026-12-03)

#5921 raised the farm animal budget to about 3,800 rendered triangles. The
cow renders 4,338 instead of 3,442, the horse 4,240 instead of 3,428 and
the sheep 3,590 instead of 3,440; their cheaper model LOD tiers grow less
(the cow's medium and far tiers from 2,574 and 1,324 to 2,892 and 1,530,
the horse's from 2,630 and 1,564 to 2,978 and 1,746). It also made six
animals' runtime scales smaller and cut the small bird's, dog's and sheep's
glint nodes to 54 triangles. No node, mesh or material was added.

Measured with the daytime fauna scenario set (`profile:game:fauna`:
`fauna-heavy` at High, 2560 × 1440, DPR 2, the legacy static scene cache,
three repeats per run) against production builds (`next build` and
`next start`) of `main` at `2000a217c` and of the branch at `a43b03dbc`
(`main` with #5921), served side by side on ports 3142 and 3141. There
were two runs per build, in the order `main`, branch, branch, `main`, so 6
repeats per build. The machine was not quiet: another agent's Linux
container used about 1.4 CPU cores, and the 1-minute load average fell
from 7.5 to 3.3 over the runs.

| Fauna-heavy daytime, High | `main` | Branch | Branch vs `main` |
| --- | ---: | ---: | ---: |
| Triangles per rendered frame | 92,538–92,545 | 94,275–94,287 | +1.9% |
| Draws per rendered frame | 571.4 | 571.5–571.6 | +0.03% |
| p95 frame interval, run medians | 26.7 and 27.1 ms | 27.1 and 27.1 ms | |
| GPU p95, run medians | 20.85 and 22.12 ms | 20.74 and 21.83 ms | |

Both counts stay well inside the 5% allowance for draws and triangles per
rendered frame (the median metric table under "Repeatable profiling
reports"). Both builds held the 30 FPS target (30.0 to 30.2 rendered FPS),
and every repeat passed its budget, fauna presence, Cow `trot` and
screenshot gates with no API requests. The comparator was not run on the
reports: with an external server the profiler records the served build as
unknown and marks the reports not comparable, so the figures are read
from each report's repeated-run summary. On a loaded machine the frame and
GPU times show no difference and could not show a small one.

### Guest sign-in on software WebGL (#5927, 2026-12-06)

After the party-toy art style (#5874) landed, the `kestenijada route` spec
needed retries on CI: "Pripremamo tvoj vrt..." took seconds to clear after
`POST /api/auth/temporary` answered 201. The cause is not the theme script,
the theme manager or the sky-blue loading screen. It is the signed-out
preview scene behind the sign-in dialog.

On software WebGL (SwiftShader, as on CI) the GPU process stalls while it
compiles new pipelines, and it reads the page's frames back while it does.
Every synchronous WebGL call on the page then waits behind it:
`getContext`, `getProgramInfoLog`, `checkFramebufferStatus`, and the
`forceContextLoss` that R3F calls inside the React commit that removes the
Canvas. The party-toy preview starts with more programs and render targets
than before (the static opaque cache captured 6 times instead of once, plus
shadow, terrain edge, contact shadow and fog variants), so its startup
produced about 7 frames of 1.4 to 2.5 s each instead of 2. Those frames
delayed the "Nastavi kao gost" click, the claims response and the commit
that closes the bootstrap UI. The regression is already there in
`81dbc8528`, the first party-toy commit.

The fix keeps the preview off the page's main thread:

- `Scene` takes `gpuFramePacing` (exposed on `GameScene`). The root runtime
  then puts a WebGL 2 fence after each frame and starts the next one only
  once the fence has signaled (`GpuFramePacer`), so the page never queues a
  frame behind a GPU that is still busy. Fence status updates only between
  tasks, and browsers often report it a frame late, so pacing is opt-in for
  scenes behind interactive UI, where responsiveness matters more than the
  frame rate. On Metal the preview still renders at 30 FPS with pacing.
- With pacing on, the renderer loses its context only after a fence for the
  scene's last work has signaled, polled every 50 ms for up to 10 s
  (`deferContextLoss`), instead of inside the commit.
- The signed-out preview sets `gpuFramePacing` and turns off the static
  opaque scene cache, whose captures only add startup GPU work to a scene
  that is replaced on sign-in.
- `TemporaryAccountBootstrap` drops the preview while the guest account is
  created and shows it again if that fails.

Measured against production builds (`next build`, served by
`tests/fixtures/kestenijada-server.mjs`) of `main` before #5874 at
`32f6305e9`, `main` at `475d0ce31` and `475d0ce31` with the fix, with
Playwright 1.62.1 Chromium on SwiftShader with CI's flags, on an M4 Pro
that other sessions were also using. The probe clicks "Nastavi kao gost"
once the preview is up and reads the time until the bootstrap UI is gone;
it ran 12 times per build, interleaved.

| Guest bootstrap, SwiftShader | Before #5874 | `main` | `main` with the fix |
| --- | ---: | ---: | ---: |
| Click to bootstrap UI gone, median | 2.35 s | 6.77 s | 1.11 s |
| Click to bootstrap UI gone, range | 1.43–4.18 s | 2.29–9.66 s | 0.03–2.62 s |
| 201 to bootstrap UI gone, median | 0.37 s | 3.78 s | 0.006 s |
| 201 to bootstrap UI gone, range | 0.09–1.23 s | 1.28–6.91 s | 0.004–0.026 s |

The `kestenijada route` spec itself, run 10 times per build
(`--repeat-each=10`, all 30 tests passed on each build), reports how long
the bootstrap UI stayed after the 201: 6–1,384 ms before #5874,
591–4,588 ms on `main` and 4–6 ms with the fix. Over a 15 s settle, the
preview's page main thread waited on WebGL calls for about 11.7 s on
`main`, 3.5 s before #5874 and 2.4 s with pacing. `landing.spec.ts`, the
login modal tests and the scene-root isolation specs pass on the fixed
build.

Still open: on software WebGL the page rasterizes for about 1 s more
before the preview asks for its context, the preview's scene mount runs
more JavaScript than before #5874, and the signed-in garden is not paced.

### Engine pass (2026-12-23)

A pass over everything a garden costs: the GPU and main-thread time of a
frame, the first seconds, the first zoom, idle time, memory and downloads.
Nothing was made simpler to look at. The lawn and the contact shadows look a
little different (below). Everywhere else the untouched and the changed build
draw the same picture to within a few hundred pixels at outlines.

What changed, largest effect first:

- **Lawn.** The blotches, tufts and warp of the lawn, sand and other
  ground were about 60 % of a frame's GPU time in a full garden. Their slow
  part is now drawn once per renderer into a 512 × 512 texture
  (`entities/helpers/grassPatchFields.ts`) that the ground material reads
  (GAME_ART.md, "Terrain"). Two effects are visible: a raised lawn wears the
  floor's blotches instead of its own, and beyond 16 units from the garden's
  origin the pattern mirrors.
- **Static scene cache.** It lost its admission after every camera move or
  edit, and never turned on at High. It now stays on while somebody plays, and
  the edges of its picture keep both surfaces of a pixel, so water no longer
  has a dotted brown rim ([layered static cache](./game-layered-static-cache.md)).
  It also holds wet and snowy ground, which used to be drawn live and cost the
  cache its admission in rain and snow. Only ground with twinkling frost stays
  live. Contact shadows used to break into streaks when the garden was far
  away. They now stay whole, in cached and in live frames. Its gate compares a
  live probe with the cached frames right before it, which ran at the same GPU
  clock, and one losing window alone no longer turns the cache off. Checking
  what a cached frame holds takes less than half the time.
- **Animals.** The opaque parts of an animal are drawn as one skinned mesh
  per kind of surface ([fauna world](./game-fauna-world.md#one-draw-per-animal)).
- **Shader links.** Programs outlive the last material that uses them, link
  together under the loading cover, and link before the static cache, a detail
  fade, a close-up plant or the first hover needs them ("Garden startup"
  above).
- **Frame.** Block water is drawn once instead of twice, except where a far
  lip shows through a shallow top. The hover outline draws its mask from a
  scene of its own, so it no longer makes every lit material look its program
  up again. The shadow map's unused colour texture has one channel.
- **Idle.** An avatar asks for 60 FPS only in its own views. Browsers
  without a GPU timer no longer try the static cache again and again.
  Adaptive High reaches the 20 FPS of its lowest level.
- **Dragging.** A held or landing block and the widen handle draw at 60 FPS
  on every tier. Before, only a garden with an avatar did, by accident.
- **Hidden garden.** Leaves, steam, mist and raking no longer ask for frames
  while the garden is hidden.
- **Download.** Three's WebGPU build and the node materials load only for
  native WebGPU ("Native WebGPU testing" above).
- **Profiler.** Its fenced frames work again with React-three-fiber 10, its
  static-cache scenarios measure the cache again, and the checks that no
  longer matched the garden were corrected ("Repeatable profiling reports"
  below).

Before is `main` at `17ed3e001`, after is this pass. Machine: the Mac mini
named under "Terrain edges" (Apple M4 Pro, 12 CPU cores, 16 GPU cores,
24 GB), macOS 27.2, headless Chromium 151.0.7922.34 (Playwright 1.62.1) on
ANGLE Metal, with no build or test beside a measurement. High is 2560 × 1440.
Automatic quality gives this desktop Medium at 1920 × 1080. The phone is
emulated on the same GPU: 390 × 844, mobile and touch. No physical phone, no
integrated GPU and no Windows computer was measured.

A frame's time runs until the GPU is done. These frames are drawn without the
static cache, as while the camera moves:

| Frame, drawn live | Time, ms | Main thread, ms | Draws | Triangles |
| --- | ---: | ---: | ---: | ---: |
| Large garden, High, 2560 × 1440 | 10.0 → 3.7 | 1.03 → 0.59 | 276 → 131 | 60,490 → 65,348 |
| Dense garden, High, 2560 × 1440 | 9.8 → 3.4 | 0.80 → 0.47 | 202 → 144 | 61,822 → 62,202 |
| Default garden, High, 2560 × 1440 | 2.1 → 1.6 | 0.44 → 0.27 | 139 → 47 | 12,492 → 13,400 |
| Many animals, High, 2560 × 1440 | 8.8 → 3.5 | 1.77 → 0.80 | 544 → 170 | 99,443 → 102,287 |
| Large garden, automatic, 1920 × 1080 | 6.7 → 2.6 | 1.05 → 0.61 | 276 → 131 | 54,776 → 59,562 |
| Dense garden, automatic, 1920 × 1080 | 6.4 → 2.4 | 0.73 → 0.46 | 200 → 143 | 58,970 → 58,920 |
| Default garden, automatic, 1920 × 1080 | 1.7 → 1.2 | 0.44 → 0.27 | 139 → 47 | 10,674 → 11,682 |
| Many animals, automatic, 1920 × 1080 | 6.4 → 2.6 | 1.74 → 0.78 | 525 → 168 | 78,832 → 81,520 |
| Large garden in rain, High, 2560 × 1440 | 12.4 → 5.4 | 1.40 → 1.07 | 195 → 148 | 59,450 → 62,366 |
| Large garden in snow, High, 2560 × 1440 | 3.7 → 3.4 | 0.88 → 0.73 | 149 → 112 | 56,614 → 59,684 |
| Dense garden, phone, 390 × 844 | 2.0 → 1.0 | 0.56 → 0.35 | 110 → 91 | 42,308 → 42,344 |
| Dense garden, phone, 780 × 1688 | 3.8 → 1.7 | 0.53 → 0.36 | 110 → 91 | 42,308 → 42,344 |
| Default garden, phone, 390 × 844 | 1.6 → 1.0 | 0.56 → 0.35 | 139 → 47 | 10,614 → 11,622 |
| Many animals, phone, 390 × 844 | 3.4 → 1.8 | 1.19 → 0.76 | 210 → 94 | 37,786 → 42,190 |
| Dense garden in snow, phone, 390 × 844 | 0.9 → 0.9 | 0.31 → 0.26 | 45 → 34 | 7,264 → 7,448 |

Under clouds and in fog, light rain and frost the large garden's frame takes
53 to 57 % less time. On the phone the dense garden's takes 36 to 68 % less in
fog, light rain and frost.

These frames are timed one at a time. Two other methods show a larger gain:
with one pixel read after 16 frames, the large garden at High takes
9.7 → 2.8 ms, and with a `gl.flush()` after each of the 16, 7.7 → 2.0 ms.

With a still camera the static cache holds what stands still. Production High
drew at a lowered resolution before, because its frames took too long. The rain
and snow rows here, like the automatic rows above, are a later build, with wet
and snowy ground in the cache:

| Still camera | Time, ms | Main thread, ms | Draws | Canvas |
| --- | ---: | ---: | ---: | --- |
| Large garden, High | 10.2 → 2.5 | 1.73 → 0.80 | 276 → 56 | 1920 × 1080, 2240 × 1260 → 2560 × 1440 |
| Dense garden, High | 8.9 → 2.3 | 1.40 → 0.76 | 238 → 36 | 1920 × 1080 → 2560 × 1440 |
| Large garden in rain, High | 9.9 → 3.0 | 0.85 → 0.52 | 196 → 50 | 1920 × 1080, 2240 × 1260 → 2560 × 1440 |
| Large garden in snow, High | 3.1 → 2.6 | 0.57 → 0.44 | 151 → 66 | 2240 × 1260 → 2560 × 1440 |

At automatic quality the cache already held a still garden before, so there is
less to gain: the large garden takes 3.7 → 2.9 ms with 204 → 56 draws, the
dense one 2.9 → 2.2 ms with 89 → 32.

Starts, medians of four first and six later visits. "Freeze" is the longest
task of the main thread:

| Start | Garden shows, ms | Longest freeze, ms | Waiting for shaders, ms |
| --- | ---: | ---: | ---: |
| Large garden, High, first visit | 5,859 → 2,318 | 2,391 → 294 | 3,725 → 228 |
| Default garden, phone, first visit | 2,487 → 1,534 | 872 → 286 | 1,366 → 220 |
| Large garden, High, later visit | 1,427 → 1,162 | 143 → 145 | 192 → 44 |
| Default garden, phone, later visit | 1,019 → 877 | 122 → 92 | 80 → 24 |

Also measured:

- The first four zooms of a visit wait for shaders 141 to 295 ms each in the
  large garden, and 19 to 130 ms on the phone. After: 0 to 1 ms.
- The first raised bed of a visit freezes Chromium for 966 to 1,066 ms and
  Firefox for 256 to 397 ms. After: 0, and 0 to 42 ms.
- A held block is drawn at 30 FPS without an avatar in the garden. After: 58
  to 60 FPS on Medium, Low and the phone.
- An idle garden with an avatar draws 60 frames per second and keeps the main
  thread busy for 147 ms per second on the phone and 182 ms at Medium. After:
  33 frames, 101 and 121 ms. That is with a chosen quality. Auto still raises
  a resting garden to 60 FPS where the device keeps up ("Auto quality and frame
  pacing" above).
- The garden page downloads 2,411 KB of compressed JavaScript. After:
  2,052 KB.
- While somebody pans every five seconds, the static cache supplies 4 % of the
  frames at production High and 12 to 23 % at Medium. After: 76 to 81 %.
- Browsers without a GPU timer never use that cache. A frame of the large
  garden at High takes WebKit 10.4 ms and Firefox 12.0 ms. After: 3.7 and
  5.8 ms.
- The first visit to it takes WebKit 5.5 s. After: 2.4 s.
- With a main thread four times slower, a first visit on the phone takes 4.4 s
  in the default garden and 5.9 s in the large one. After: 2.4 and 3.0 s.
- On a software renderer the dense garden takes 56 ms per frame on the phone.
  After: 43 ms.

Looked at and left alone, so nobody has to repeat it:

- Freezing the matrices of still objects: at most 0.05 to 0.1 ms per frame
  with every still node frozen, nothing with the static chunks alone.
- Skipping hover work while the garden is dragged: 0.06 ms per frame.
- Fewer noise octaves, a pattern per vertex, and patches baked on the CPU:
  a third of the saving, a different lawn, or seconds of main-thread work.
- Drawing doors, glass, wings and other see-through parts in one pass: every
  one of them changes the picture except the pool's water.
- Linking in idle time and scanning for cloud shade in every covered frame:
  no measured gain.
- Blending or a colour mask for the outlines of the static cache's replay:
  with either, the GPU shades the whole picture twice, 0.25 to 0.3 ms per
  cached frame. An alpha-only clear at the end of the frame costs 0.03 ms.
- Judging a live probe against the cached frames after it: the probe raises
  the GPU clock, and the next frames run up to four times faster.

### Repeatable profiling reports

The garden app now has a profiling route and report generator for future checks.
The route `apps/garden/app/debug/profile/game/page.tsx` renders the mock game
scene without signed-in game data requirements, login UI, HUD, controls, or
sound, while keeping the normal in-game scene details enabled. In dev it still
inherits app-level providers, so reports can include unrelated auth/analytics
console noise; isolating that is now part of the profiling cleanup step. It
supports these stable modes:

- `/debug/profile/game?mode=baseline&quality=medium`
- `/debug/profile/game?mode=details&quality=medium`
- `/debug/profile/game?mode=rain&quality=medium`
- `/debug/profile/game?mode=snow&quality=medium`
- `/debug/profile/game?mode=cloudy&quality=medium`
- `/debug/profile/game?mode=windy&quality=medium`
- `/debug/profile/game?mode=details&profile=dense&quality=medium`
- `/debug/profile/game?mode=details&profile=fauna-heavy&quality=high`
- `/debug/profile/game?mode=details&profile=plant-heavy&quality=medium`

The `quality` query accepts `low`, `medium`, or `high`. When omitted, the game
uses the automatic quality resolver. The `profile` query accepts `default`,
`dense`, `fauna-heavy`, or `plant-heavy`. Dense profile scenes use deterministic
25x25 mock gardens so larger-scene measurements do not depend on signed-in
garden data. The fauna-heavy profile uses the shared deterministic animal
fixture described below. The `details` query defaults to `1`; use `details=0`
only when intentionally profiling the reduced scene without detail layers such
as mulch, ground decorations, and animals. Controls, the regular HUD, and the
debug HUD are hidden by default; add `controls=1`, `hud=1`, or `debugHud=1` only
when needed. Mobile profile scenarios use `quality=medium`, matching the
automatic resolver policy that no longer selects the low tier by default. Use
`quality=low` only for explicit manual low-tier comparisons.

Generate the default production report. This builds the garden app, starts it
with `pnpm start` on `http://localhost:3101`, profiles the scenarios, and then
stops the managed server:

```bash
cd apps/garden
pnpm run profile:game
```

Profiler artifacts live in `apps/garden/.game-profile-results/`, outside
Playwright's resettable output directories. The comparator defaults to its
`comparisons/` subdirectory. Both CLIs reject output paths inside an app's
`test-results`, `playwright-report`, `blob-report`, or `playwright/.cache` tree,
including normalized traversal and symlink aliases. Safe custom output paths
remain supported, and historical reports may still be read as comparison inputs.
These artifacts are ignored by Git, so archive release evidence separately when
removing a worktree. Never use Playwright scratch output as durable evidence.

On 2026-09-02, a component-test run cleared the old
`test-results/game-profile` tree, including the initial v6 matrix. The earlier
readouts below are historical observations, not retained raw release evidence.
Issue #4778 moves the output boundary and requires a replacement capture under
`.game-profile-results/4778-release-v6` before release clearance.

Run the dense production report when measuring larger scenes or validating one
of the rendering architecture tasks:

```bash
cd apps/garden
pnpm run profile:game:dense
```

Run the dense mobile matrix to cover baseline, details, camera motion, rain,
snow, cloudy, windy, and plant-heavy scenes with the mobile viewport and
budgets:

```bash
cd apps/garden
pnpm run profile:game:dense-mobile
```

Run the cross-tier production matrix to measure the same deterministic
high-target garden fixture in steady and bounded camera-motion phases across
explicit low, medium, and high quality plus synthetic auto-standard and
auto-constrained device classes:

```bash
cd apps/garden
pnpm run profile:game:cross-tier
```

The matrix keeps the viewport, reported browser DPR, garden contents, detail
layers, and legacy static-scene-cache mode fixed. Its acceptance checks verify
the resolved quality tier, synthetic Auto inputs, canvas backing-store policy,
and full plant-fixture visibility throughout each repeated sample. Camera
motion uses bounded zoom/rotation cycles so it exercises visibility and render
updates without changing the measured fixture; motion runs also require a
camera snapshot/version change during the sample, so dropped input cannot be
reported as motion evidence. Every steady and moving run also dispatches the
same connected-raised-bed outline command and requires exact target telemetry
plus a nonblank Canvas screenshot. Screenshot dimensions follow the browser
DPR, independently of the quality-capped WebGL backing-store dimensions. The
auto device classes are deterministic profiler inputs rather than measurements
from representative hardware.

These bounded camera actions are discrete inputs, so their semantic cadence is
the persistent 30 FPS ambient owner set plus explicit one-frame requests, not a
sustained 60 FPS interaction lease. Every cross-tier RAF now observes the
scheduler target: start, minimum, maximum, and end must remain exactly 30 FPS, visible
endpoint snapshots and stable positive lease counts are mandatory, and rendered
frames must reconcile with R3F frame receipts. Each raw run must deliver 28–32
rendered FPS. Both underdelivery and oversubmission fail; the old revision's
rendered-FPS ratio remains visible only as a diagnostic. Held camera input still
has its separate runtime-owner scenario, which requires a real 60 FPS ownership
window and bounded delivered cadence.

Reported results therefore establish a reproducible local production-build
regression baseline; they do not replace physical-device, sustained thermal,
or deployed runtime validation. Do not record performance conclusions here
until a report has been generated and reviewed.

Run the fenced frame set to measure what a frame costs the GPU, which the
sample window's frame intervals and GPU timer do not show (#5925):

```bash
cd apps/garden
pnpm run profile:game:fenced-frames
```

It profiles the high-target garden with the static terrain cache off
(`staticSceneCache=legacy`), so every frame draws the terrain as a camera
move or a cache capture does: the low tier at 1280 × 720 and DPR 1, the
high tier at DPR 2, and an emulated constrained phone (low tier, 390 × 844,
DPR 1, CPU throttled 4× through `Emulation.setCPUThrottlingRate` during the
probe; the GPU is the host's, so it is not a phone measurement). After each
sample (`scripts/game-profile-fenced-frames.mjs`):

- **Fenced frames.** It finds the scene's react-three-fiber root through
  Three's devtools hook and times 150 frames of the game's own loop
  (`advance`) back to back after 30 warm-up frames. Each frame moves the
  root's scheduler timeline on by 1/60 s from wherever it stands
  (`r3f-advance-readpixels-fence-v4`) and ends with a 1 × 1 `readPixels`,
  which cannot return before the frame is drawn. The report keeps the
  median, p25, p90, min and max, and the draws and triangles of each
  frame. React-three-fiber 10 (`456eb619b`) took the clock off the root,
  so v3, which read it, stopped with a `TypeError` on every run from then
  until v4. Both step a frame the same 1/60 s. A root without a timeline
  reports an error, not a measurement. v2 stepped milliseconds as seconds
  (see "Terrain edges"). `gl.finish()` is not a fence here: under ANGLE's Metal
  backend it returned after about 2 ms whether the frame was 1280 × 720 or
  2560 × 1440, while the pixel read took 10.3 and 16.7 ms for the same
  frames (measured on 2026-12-02 on a shared machine, with v1's millisecond
  clock, so these show what each call waits for, not today's frame costs).
  The GPU timer (`EXT_disjoint_timer_query_webgl2`) around the
  same frames read 7.7 ms at 1x and 17.0 ms at 2x in one run and 9.5 and
  12.5 ms in the next, so on a shared machine it does not separate the
  frame from other GPU work.
- **Light views.** A frame of the phone view costs about 1 ms, and its fenced
  time follows the processor clock. On 2026-12-23 the same build took 1.1 ms
  per fenced frame in a warm burst and 1.9 ms right after a pause of 0.4 s, so
  a lighter build can look slower. Compare two builds of such a view in one
  browser, in turns and without idle gaps, with one fence per batch of about
  30 frames. A frame from the static scene cache is as light: that day the
  large garden at High took 2.2 ms per fenced frame in some loads of a build
  and 5.0 ms in others, for the same 56 draws.
- **Edge probe.** It then draws the plain scene three ways with the same
  fence: everything, only the terrain edge pieces (meshes whose material
  name carries `:TerrainEdge`, the rim lips and grass verges drawn with
  `terrainRim/terrainEdgeMaterial.ts`), and nothing. The edge material
  keeps a shader hook signature of its own, so static packets never hand
  its tagged material to a block top. The garden keeps adding objects
  (animals arrive) and runs its own loop between batches, so every probe
  frame walks the scene afresh, hides what its condition leaves out just
  before drawing and shows it again after the fence, outside the timing.
  `edgeCostMs` is edges alone minus nothing, and the edge draws and
  triangles are those of edges alone minus what an empty frame still draws
  (`emptyDrawsPerFrame`, normally 0). On builds before #5925 no material
  carries the tag, so the probe reports no edge meshes and no edge draws.

The markdown report gets a "Fenced frame cost" table. `--fenced-frames <n>`
or `GAME_PROFILE_FENCED_FRAMES=<n>` adds the same probe, with `n` frames,
to any other scenario; it runs after every other piece of evidence, so it
changes none of them. Fenced scenarios replace the high-target acceptance
(which pins the high tier at 2560 × 1440) with their own: the requested
tier, the loaded garden, every frame timed, and no page or shader errors.
The phone view shows only part of the garden, so it waits for the plants to
load, not to be visible.

Run the daytime fauna profile to measure the shared all-animal fixture at
explicit High quality, a reported DPR of 2, and the legacy static-scene-cache
path:

```bash
cd apps/garden
pnpm run profile:game:fauna
```

The fixture is exact and fresh for every consumer: 117 stack positions contain
117 ground blocks and 30 detail blocks, for 147 blocks total, with no raised
bed. The production scenario runs three repeats. After each repeat's warmup it
dispatches the exact Cow `trot` command once, then requires runtime-resolved
acknowledgement from both Cow actors, including distinct actor and moving-actor
IDs for the dispatched sequence. It also captures a canvas screenshot and
requires a nonblank visual witness alongside the normal performance, error, and
fauna-presence gates. This keeps fixture presence, actual runtime interaction,
and rendered output separate pieces of evidence instead of inferring one from
another.

This is intentionally a clear daytime probe. Bats and other night-only behavior
need a separate night scenario, while wetland- and rain-dependent fauna such as
frogs and slugs need separate habitat/weather probes. Passing the daytime
scenario does not establish those paths or complete fauna coverage.

Run the persistent-Canvas garden-switch and lifecycle baselines independently,
or run them with the fauna baseline through one release-gate command:

```bash
cd apps/garden
pnpm run profile:game:garden-switch
pnpm run profile:game:lifecycle
pnpm run profile:game:runtime-baselines
```

Each of the three garden-switch runs owns one browser context and one WebGL
Canvas, then records seven arrivals in the exact sequence `high-target →
fauna-heavy → high-target → fauna-heavy → high-target → fauna-heavy →
high-target`. After the global warm-up, arrival 1 is a full `sampleMs` initial
control (5,000 ms in the canonical capture). Its acceptance fails closed when
the observed window is shorter than `sampleMs - 100 ms`. Arrivals 2–7 preserve
the transition, fixture-readiness, 500 ms visual-settle, interaction, and 550 ms
post-interaction window. The gate verifies the
actually displayed garden ID on the Scene root and in profiler telemetry, exact
fixture cardinalities, High-target generated-plant counts, an exact raised-bed
outline interaction on each High arrival, and an exact two-Cow `trot`
acknowledgement on each fauna arrival. Every arrival also requires a nonblank
Canvas screenshot, one Canvas node, the original Canvas and WebGL context
objects, a healthy context, zero context-lost/restored events, and zero API
requests/errors, console errors, or page errors. Fixed fixture species are
exact; dynamic bee, butterfly, ladybug, and squirrel counts remain visible in
the report without being mistaken for fixed-fixture drift.

The request and runtime witnesses also require the legacy static-scene path:
`staticSceneCache=legacy` and `staticOpaqueSceneCacheEnabled=false` on every
arrival. High arrivals exact-gate all 54 generated-plant fields and all 537
instances as visible, rather than treating generated totals as proof that the
workload remained on screen.

Transition gates follow the current 280 ms fade-out swap and 500 ms visual
settle contract with deliberately conservative scheduling headroom: the garden
must swap no earlier than 200 ms and within 1,000 ms, become visible within
1,200 ms, and finish the observed settle window within 1,800 ms. No frame may
stall for more than 500 ms. These are structural transition safeguards, not
machine-specific FPS targets.

Comparison contract v5 separates first-use compilation progress from mature and
page-lifetime resource evidence. Renderer geometry plus instrumented WebGL
program and texture counts are recorded on every arrival. Arrivals 1–3 (`H1`,
`F1`, and `H2`) remain visible as diagnostics because they can land at different
points on the same compile curve. Arrivals 4–7 (`F2`, `H3`, `F3`, and `H4`) are
hard resource phases. Within every raw run, exact named warm-plateau checks
compare F2→F3 and H3→H4; the later arrival may release resources but must not
increase live geometry, program, or texture counts.

Each run also records a `lifetimeResources` witness using
`page-lifetime-webgl-program-texture-and-arrival-snapshot-geometry-v1`.
Geometry must equal the maximum post-settle arrival snapshot, while program and
texture counts are successful-create high-water marks tracked for the lifetime
of the page's WebGL context. All three values must be positive integers, and the
WebGL high-water marks must cover every corresponding instrumented arrival
sample. The mature arrivals and this workflow lifetime peak are hard comparison
phases; early compile-progress deltas remain diagnostic. Reports keep all three
independent runs and all 21 arrivals visible so a passing median cannot hide one
broken switch.

Garden-switch GPU release comparison screens each per-arrival GPU p95 median
at 15%; a release regression must reproduce that screening breach across all
four baseline/candidate pairings. The 3 ms practical floor remains visible in
each single-pair comparison record but does not relax the four-pair reproduction
rule. The 40%/6 ms raw-rank threshold stays diagnostic, so one isolated rank
remains visible without standing in for a reproduced regression. The
comparison also gates draw calls
and submitted triangles per rendered frame on every arrival, plus total
submissions in the fixed-length arrival 1 control. The initial control must
deliver 28–32 FPS around its observed 30 FPS semantic target; transition
arrivals retain the 28 FPS floor because their bounded one-shot invalidations
may exceed the steady target. Scheduler callback conservation and wakeup
accounting are fail-closed candidate invariants. Every handled wakeup must be
classified exactly once as productive delivery of a deadline, fixed step, or
owned invalidation; as a no-op timeout causally retained after its semantic
target moved later; as the single next-cadence reconciliation allowed while an
owned invalidation generation still awaits its R3F receipt; or as an unexpected
no-work wakeup. Classification must sum exactly to handled wakeups, unexpected
no-work wakeups must remain zero, and no scheduler frame wakeup may occur after
display calibration. Pending-receipt reconciliations may not exceed owned
invalidations issued in the window plus one when `awaitingFrameReceipt` was true
at its start. Both boundary values must be booleans. Canonical endpoints must
also retain one stable completed display calibration, a positive calibrated
display interval, and a pending timeout with a finite due time, so the
post-calibration zero-RAF claim cannot pass across a reset or an idle boundary.
This admits causally necessary retained and outstanding-receipt
reconciliation without a phase-specific allowance, while a perpetual RAF
keepalive cannot improve a GPU signal by adding browser wakeups. These scheduler
invariants and controlled-display-cadence requirements entered comparison
contract v4. Contract v5 retains them and adds the cadence- and lifetime-aware
rules described in this section. Its clean symmetric 2x2 capture was
structurally valid; 312 of 314 comparisons and all 42 invariants passed, along
with all meaningful work, GPU, and memory gates. It did not become release
evidence because two remaining failures measured profiler/fixture behavior: a
host/double-RAF cold Canvas timing bimodality and a dynamic-butterfly geometry
endpoint mismatch. Contract v6 therefore retains the v5 cadence and lifetime
rules while making cross-tier cold and resource evidence fixture-aware. Earlier
canonical reports are invalid; omitted scheduler fields remain compatible only
on the explicitly selected `legacy-heartbeat-v1` baseline side.
Controlled-display-cadence fields are required for both subjects.

Elapsed timer-query work divided by sampled wall time remains visible for every
arrival and as a wall-time-weighted seven-arrival aggregate. It is diagnostic,
not a release gate: on headless Chromium with ANGLE Metal, timer-query flushes,
command-buffer batching, and GPU power-state behavior can make lower-wakeup
semantic scheduling report higher occupancy or a higher per-query GPU p95 when
actual render cadence differs. Cross-tier camera-motion comparison therefore
uses the cadence-safe control described below. No query is discarded and no
threshold is widened. Complete,
non-disjoint, internally ordered GPU timing for all seven arrivals remains
mandatory in confirmed release evidence; unsupported, incomplete, mismatched,
or invalid timing makes the comparison invalid rather than a passing skip.

The lifecycle scenario is one deterministic High target repeated in three
fresh browser contexts at `1280x720`, reported DPR 2, fixed midday time, and the
legacy static-scene-cache path. It uses a document-start tracker rather than
post-wait timestamps for Navigation Timing `DOMContentLoaded`, Canvas DOM
attachment, the first correctly sized backing store, and the first submitted
WebGL draw. Exact fixture readiness (270 stacks, 297 blocks, three raised beds,
54 visible generated-plant fields, and 537 visible instances) and an exact
raised-bed outline interaction remain separate later milestones. Cold and
restored screenshots must be nonblank `2560x1440` Canvas captures.

The active phase records the normal render sample and all runtime frame-loop
telemetry: active named render/fixed-step leases, pending deadline owners,
Canvas/document/context/effective visibility, target FPS, pending callback,
scheduled callbacks, wakeups, owned invalidations, R3F frame callbacks, hidden
deferred explicit render requests, total hidden coalesced root updates, unique
hidden coalesced dirty transitions, actual invalidation failures, fixed-step
failures, missed frame receipts,
calibrated display interval and calibration count, bounded work deltas, and
suspend/resume counts. Explicit semantic requests and root-update dirty state
have separate pending-reason lists and counters so a harmless reconciler update
cannot masquerade as application-owned deferred work. Generic samples
deep-clone the complete scheduler state at both endpoints and report deltas for
the legacy lifecycle counters plus R3F frame callbacks, all hidden request
classes, invalidation failures, fixed-step failures, missed frame receipts,
display calibration counts, and nonessential hidden work. The offscreen
phase inserts a real viewport spacer and requires both the runtime's
IntersectionObserver state and an independent observer witness to report a
zero-area, nonintersecting Canvas. The document hidden phase is explicitly
synthetic: the profiler overrides
`document.hidden`/`visibilityState`, dispatches `visibilitychange`, and records
those getters in the report. It must not be presented as browser lifecycle or
background-tab proof.

Both suspended phases require the owned runtime scheduler to add zero callbacks,
wakeups, and owned invalidations. Reports expose this as
`ownedSchedulingZeroObserved` while retaining the legacy
`runtimeSchedulerZeroObserved` property for comparator compatibility. A separate
`zeroWorkObserved` diagnostic also requires zero R3F frame callbacks, hidden
explicit or coalesced render requests, invalidation failures, fixed-step
failures, missed frame receipts, nonessential hidden work, and submitted WebGL
frames/draws/triangles. The runtime now defaults the base cadence to zero; any
nonzero base used by a profile must be an explicit, reported compatibility
override. The full zero-work witness and CDP script time remain separate from
the lifecycle scenario's owned-scheduling gate. The `lifecycle-live` closure
bundle adds exhaustive zero-work and bounded live-resume gates without
weakening the canonical lifecycle comparison contract.

Live-lifecycle suspension also records a causal boundary using
`microtask-fresh-visibility-callback-acknowledgement-v1`. It preserves the original
action-start sample and separates work before browser signal delivery, the
visibility callback, and the acknowledged inactive interval. The callback is
invoked normally; acknowledgement is read in the first following microtask so
the pull-based telemetry cache has reset. No timer or animation-frame task can
run between that callback and its microtask acknowledgement. The signal window
requires exact cancellation of a known pending callback, one suspension/defer,
and zero productive scheduling or rendering. Existing bounded coalesced dirty
state allowances apply only during that transition. Every runtime counter,
renderer counter, and SceneTime delta after acknowledgement must remain exactly
zero. Missing, malformed, or stale boundary evidence fails acceptance. This
live-only witness does not alter the frozen canonical comparison harness.

A separate `static-idle` scenario now hard-gates a full visible zero-work window.
It loads a clear, fixed-midday High-quality default mock garden with details,
controls, HUD, and debug HUD disabled, but keeps normal continuous-render lease
and root-broker policy enabled; the static opaque cache remains on its legacy
disabled path. The route reports and acceptance-gates that normal policy so the
witness cannot silently switch to manual capture mode. The explicit
`staticIdle=1` route also passes `authenticatedGardenQueriesEnabled={false}`
into the game runtime, so the fixture does not enable authenticated garden
queries. After the fixture, generated-plant pipeline, and scheduler all settle,
each run requires zero scheduler and R3F counter deltas, zero rendered frames,
zero WebGL draws, zero submitted triangles, no API, console, or page errors, and
a valid nonblank screenshot.

Run that isolated witness directly with:

```bash
cd apps/garden
GAME_PROFILE_SCENARIO_SET=static-idle \
  GAME_PROFILE_FAIL_ON_BUDGET=1 \
  GAME_PROFILE_SCREENSHOTS=1 \
  pnpm run profile:game
```

The current final local closure bundle is retained under
`.game-profile-results/4800-release-v6/acceptance`. It combines three repeated
static-idle windows, three fresh-context `lifecycle-live` runs, and three runs
for each Low, Medium, High, Automatic-standard, and Automatic-constrained owner
policy. All 21 runs must pass from one clean production build before the issue
can close. The 2026-09-08 capture also included two matched building controls,
retaining all 23 raw runs in one warmed browser execution; the garden building
system and its profiler scenarios have since been removed. All 23 passed on the
clean `9884d89ca` production build on 2026-09-08; the broader repeated
baseline/candidate comparison remains a separate merge gate. The implementation also gates the shared live-time minute clock,
generated-plant work, per-scene ambient audio, and aggregate refetch intervals
on runtime activity; the lifecycle-live runs cover their shared inactive and
resume boundary without making claims about a real background tab.

### Scene-root demand isolation

`Scene` uses a root-owned demand driver (`sceneRootRuntime.ts`). Its Canvas is
configured with R3F `frameloop="never"`; semantic `state.invalidate()` calls are
coalesced into one owned RAF, which advances only that root with global effects
disabled. A synchronous store subscription restores that mode and clears native
pending frames after configuration changes. This also covers R3F's internal
store invalidator, which does not call the overridable `state.invalidate()`.

`SceneTimeProvider` supplies semantic scheduler demand and document/intersection
visibility to the driver. Suspension cancels the
pending root frame; resume starts with 1/60 second and subsequent deltas are
bounded at 64 ms. Explicit offscreen preview capture still opts out of
intersection suspension while respecting document visibility.
An active spring reserves its next coalesced frame before the current frame
receipt. This preserves the scheduler cadence on high-refresh screens while
allowing a root with no other work to sleep after the last spring step.

Use `useSceneFrame` for ordinary updates inside `SceneTimeProvider`. Each
scene runs them in subscription order from one Fiber job and shares the
read-only frame state. A standalone canvas or a portal with a different
store uses its own Fiber subscription.

Use `useSceneFrameJob` for Garden jobs with explicit priorities or start,
render and finish phases. It registers with Fiber's scheduler for the
owning root and reads the scheduler's frame snapshot. Each job keeps its
ordering, and replacing a camera or resizing a viewport in an earlier job
refreshes the snapshot. Portals use Fiber's own store resolution. Treat
frame fields as read-only. Keep custom phases, job controls, FPS limits
and fixed steps on `useFrame`.

Model LOD measurement updates common ancestors once per frame across
the scheduled model groups. The next frame starts fresh even if the
camera did not move. Static packet draws with baked placement and identity
LOD overlays keep their local matrices fixed while inheriting parent
movement. The opaque cache checks each shared material and geometry once
per validation pass, tracks every binding and rechecks mutable fields on
the next pass. Material versions alone cannot detect in-place color edits.

On WebGL `acquireRigidFaunaSkin` draws the opaque rigid parts of an animal
as one skinned mesh. A species opts in by passing its glTF scene as
`rigidSource` to `useFaunaActorCulling`, and sets its materials and
visibility before that. Measured on 2026-12-23, `high-target` High goes from
274 to 141 draws and from 0.91 to 0.63 ms of scene render on the CPU,
`fauna-heavy` High from 545 to 167 draws and from 1.47 to 0.69 ms (see
[One draw per animal](./game-fauna-world.md#one-draw-per-animal)).
Native WebGPU and entity previews batch small rigid details under the same
animated pivot through `rigidFaunaDetails`. Keep independently posed parts,
primary shadow casters and parts eligible for geometry simplification
separate there.

`GameCameraRig` publishes its camera snapshot at priority 1, before the
ordinary updates. Use `useCameraSnapshot` for reactive selectors or
`useCameraSnapshots` for synchronous reads and subscriptions. Each game
has its own snapshot store so pan and zoom skip unrelated game state
subscribers. Weather layers read one cached projection for that
snapshot. A pan moves the sky, mist and wind props in the frame that draws
them. Rain and snow write field uniforms on mount and synchronously on
zoom or a change of axes. A pan leaves their inputs alone. Clouds and
their shadows share a drift direction. When the camera turns, the shadow
field projects the garden's cached spread onto the new axes. Neither resizing
particles nor moving through a clear sky needs a React commit for each
zoom step. The opt-in weather inspector still tracks every move.

The camera handles wheel zoom on the canvas and stops the event before
Fiber's parent listener can hit-test the scene. The cursor anchor comes
from the ground plane. One wheel tick requests one frame. Ticks within
50 ms of the previous zoom keep a single follow-up frame pending so the
scheduler can maintain its interactive rate through a gesture. The
follow-up expires after the last input without a timer or a new lease.

A scene behind interactive UI can set `gpuFramePacing`. The driver then
holds each frame until a WebGL 2 fence shows the GPU has finished the
previous one, and the renderer loses its context only once the GPU has
finished the scene's work rather than inside the React commit. Without
pacing, a slow or software GPU blocks the page's main thread in the next
synchronous WebGL call. Only the signed-out garden preview uses it (see
"Guest sign-in on software WebGL").

Import `animated` and `useSpring` from `scene/sceneSpring`, never the runtime
`@react-spring/three` adapter. The adapter installs module-global invalidation
and spring advancement. The local bridge reuses react-spring's animated host,
controllers, and `SpringValue` physics, but each value joins its own root's
animation set through the protected `_resume` extension point. Animated writes
and controller notifications flush on that root's frame. Existing DOM springs
keep their own driver. Keep these compatibility checks when upgrading the
pinned react-spring version.

Declare every spring key using `initial` (initialize once, then animate inline
goals) or `from` (native reset/sequence semantics). This ensures the controller
receives root-owned values before it starts. Capture scenes set
`animateSprings={false}`: values settle immediately, loops are disabled, and
only their own explicit readiness/readback work requests frames. Hover outline
passes use an own-root submitted-frame gate, including standalone R3F consumers.

`scene-root-isolation.spec.tsx` mounts two real production `Scene` components
and counts each root's spring advances, R3F callbacks, renderer passes, and
post-render work. It requires exact zero sibling work, exact hidden/offscreen
suspension through store changes, bounded spring resume, static settlement,
30/60 FPS cadence, and bounded offscreen WebP readback. The existing full garden
1200x630 capture and zero-pixel-difference outline tests remain unchanged.

Each resume must return to the same healthy Canvas and WebGL context, re-prove
the exact fixture, accept a fresh outline command from an exact zero-target
state, submit new draw work, and produce a nonblank screenshot.

On every scheduler activation, `SceneTimeProvider` consumes the Three.js clock's
pending delta to refresh its internal frame timestamp and then restores the
previous elapsed time. Unit coverage proves that both initial activation and a
long suspended gap leave elapsed animation time unchanged before normal active
progression resumes. The separate `lifecycle-live` runs keep time unfixed and
gate the suspend drain, exact-zero steady window, bounded resume transition,
steady resumed cadence, nonblank Canvas, and absence of request or runtime
failures.

Finally, the profiler forces `WEBGL_lose_context` without preventing the loss
event itself. It records that the renderer handled the event, requires one
ordered lost/restored event pair on the original Canvas/context, samples zero
submitted frames/draws/triangles while the context is lost, then requires fresh
interaction, draw work, exact fixture evidence, and a valid screenshot after
restoration. External GPU timer queries are disabled for this scenario so the
forced loss cannot invalidate profiler-owned query handles. These are local
headless production-build lifecycle witnesses; they do not replace a real
background-tab, device thermal, or deployed-runtime check.

Every lifecycle resource snapshot is phase-labelled and
measurement-contract-validated. The canonical runtime publishes `gl.info` from
a root-owned microtask after the R3F render and increments a monotonic
renderer-stats receipt. Before reading the cold, resumed, or context-restored
resource fixture, the harness records a barrier and requires a later root R3F
callback, submitted rendered-frame/draw/triangle deltas, and a later
renderer-stats receipt. It takes that resource snapshot while the outline is
hidden, then activates the outline and independently preserves the existing
post-command draw and screenshot witnesses. This prevents the final two-triangle
outline composite, a pre-render `gl.info` sample, or the zeroed renderer info
created during WebGL context restoration from standing in for the scene resource
inventory.

Cold and immediate context-restored counts are progress witnesses: Three.js
creates geometry and shader resources while successive draws populate or rebuild
the renderer. Their raw baseline-versus-candidate deltas stay visible as
diagnostics, but are not treated as allocation growth merely because one receipt
lands later on that compile curve. The offscreen-resumed and hidden-resumed
controls are the mature resource witnesses. All three resource counts must match
exactly between those two controls within every raw run or the report is invalid.
The comparator hard-gates both mature controls and a per-run lifetime peak for
each resource across cold, both resumed controls, and context restoration. The
existing one-count allowance is unchanged. Consequently, steady growth, a
restoration leak, or a reproduced median lifetime-peak increase beyond one count
still fails; only a different position below the same proven mature peak is
diagnostic.

Contract v5 also distinguishes a scheduler-cadence correction from a lifecycle
regression. Only when a `legacy-heartbeat-v1` baseline is compared with a
canonical candidate, every raw candidate `active` and `context-restored` sample
must declare an effectively visible 30 FPS target at both boundaries, keep p95
frame duration at or below 33.3 ms, and render between 28 and 32 FPS. The
baseline-relative p95 and rendered-FPS results remain in JSON and Markdown as
diagnostics, so removing legacy oversubmission cannot fail the release by
itself. Canonical-to-canonical lifecycle comparisons keep the existing relative
gates; they do not switch to this target-aware legacy-migration rule.

An old external subject without renderer-stats receipt telemetry may use only
the explicit `legacy-pre-render-settled-v1` fallback for lifecycle and
cross-tier resource snapshots. The harness accepts it only when both served
subject and profiler harness are clean, their full commits differ, the served
comparison contract matches, and the subject is externally hosted. That
fallback waits beyond the legacy 500 ms reporter interval and still requires
submitted work both during and after settling. Canonical subjects must use
`post-render-receipt-v1`; the comparator binds the permitted renderer-stats mode
to the baseline scheduler contract and never permits the legacy mode for a
candidate.

Capture the complete regression bundle before and after a runtime change with
the same machine, browser, measurement options, deterministic fixtures, and one
exact clean profiler harness. The baseline-only `GAME_PROFILE_FAIL_ON_BUDGET=0`
below changes process exit policy, not any measured option; the comparator owns
the exact legacy failure allowlist. The harness is the checkout that runs
`profile-game-scene.mjs`; select its commit after the profiling contract is
final, then keep that checkout at the same clean `HEAD` for all four reports.
Do not run the baseline reports with the profiler script from the baseline
checkout and the candidate reports with the script from the candidate checkout.

Each report records two separate provenance identities:

- The **subject commit** is the clean commit baked into the served Garden build
  through `NEXT_PUBLIC_GAME_PROFILE_SOURCE_COMMIT`. It is the runtime being
  measured and is authoritative for baseline-versus-candidate identity.
- The **harness commit** is the clean commit of the checkout executing the
  profiler. It defines how all four subjects are observed and must be identical
  across both baseline reports and both candidate reports.

The baseline subject and the harness are therefore allowed to be different
commits. That difference is intentional: only the subject changes across the
comparison, while the harness remains fixed. This split is valid only for an
externally supplied server. A managed profiler build still requires its subject
and harness commits to match and treats a difference as stale-build provenance.
When the selected `origin/main` subject predates semantic lease topology and R3F
receipt telemetry, capture it as a `legacy-heartbeat-v1` scheduler baseline. That
contract is baseline-only: the comparator requires the old zero-lease/null-
topology signature and allowlists only the resulting scheduler checks, while the
candidate and its confirmation remain on `canonical-v1`.
Build and start the baseline and candidate subjects as external servers from
separate clean worktrees. Confirm cleanliness before marking the embedded dirty
state `false`; the current comparison contract is `6`. The current harness also
requires `legacyOutlinePipeline=true` only for the untouched legacy scheduler
baseline; every canonical candidate and confirmation must record `false`. Run
only one subject server and capture at a time so the other server cannot perturb
the sample:

```bash
# Baseline subject worktree, terminal 1
profile_subject_commit=$(git rev-parse HEAD) &&
test -z "$(git status --porcelain --untracked-files=normal)" &&
NEXT_PUBLIC_GAME_PROFILE_SOURCE_COMMIT="$profile_subject_commit" \
NEXT_PUBLIC_GAME_PROFILE_SOURCE_DIRTY=false \
NEXT_PUBLIC_GAME_PROFILE_COMPARISON_CONTRACT_VERSION=6 \
  pnpm --filter garden build &&
GREDICE_GARDEN_START_PORT=3101 pnpm --filter garden start

# After both baseline captures finish, stop terminal 1. Then start the candidate
# subject worktree in terminal 2.
profile_subject_commit=$(git rev-parse HEAD) &&
test -z "$(git status --porcelain --untracked-files=normal)" &&
NEXT_PUBLIC_GAME_PROFILE_SOURCE_COMMIT="$profile_subject_commit" \
NEXT_PUBLIC_GAME_PROFILE_SOURCE_DIRTY=false \
NEXT_PUBLIC_GAME_PROFILE_COMPARISON_CONTRACT_VERSION=6 \
  pnpm --filter garden build &&
GREDICE_GARDEN_START_PORT=3102 pnpm --filter garden start
```

Run all four captures from the unchanged clean harness worktree. Use distinct
output directories so no report can overwrite another:

```bash
cd apps/garden
test -z "$(git status --porcelain --untracked-files=normal)" || exit 1

# The legacy scheduler is expected to fail only its superseded scheduler checks;
# the symmetric comparator validates that exact failure set.
GAME_PROFILE_OUT_DIR=.game-profile-results/4800-release-v6/baseline-1 \
GAME_PROFILE_BASE_URL=http://localhost:3101 \
GAME_PROFILE_ALLOW_LEGACY_OPERATION_VISUALS=0 \
GAME_PROFILE_BUILD=0 \
GAME_PROFILE_CLOSEUP_REPEAT= \
GAME_PROFILE_CLOSEUP_TIMEOUT_MS=30000 \
GAME_PROFILE_START_SERVER=0 \
GAME_PROFILE_SCENARIOS= \
GAME_PROFILE_SCENARIO_SET=cross-tier,fauna,garden-switch,lifecycle \
GAME_PROFILE_WARMUP_MS=5000 \
GAME_PROFILE_SAMPLE_MS=5000 \
GAME_PROFILE_SOAK_MS=0 \
GAME_PROFILE_GRAPHICS_BACKEND=auto \
GAME_PROFILE_LEGACY_OUTLINE_PIPELINE=1 \
GAME_PROFILE_LIFECYCLE_RENDERER_STATS_MODE=legacy-pre-render-settled-v1 \
GAME_PROFILE_FAIL_ON_BUDGET=0 \
GAME_PROFILE_SCREENSHOTS=1 \
  pnpm run profile:game:existing

# Independent second capture of the same clean baseline subject with the same
# exact clean harness; this must be a new profiler run, not a copied report.
GAME_PROFILE_OUT_DIR=.game-profile-results/4800-release-v6/baseline-2 \
GAME_PROFILE_BASE_URL=http://localhost:3101 \
GAME_PROFILE_ALLOW_LEGACY_OPERATION_VISUALS=0 \
GAME_PROFILE_BUILD=0 \
GAME_PROFILE_CLOSEUP_REPEAT= \
GAME_PROFILE_CLOSEUP_TIMEOUT_MS=30000 \
GAME_PROFILE_START_SERVER=0 \
GAME_PROFILE_SCENARIOS= \
GAME_PROFILE_SCENARIO_SET=cross-tier,fauna,garden-switch,lifecycle \
GAME_PROFILE_WARMUP_MS=5000 \
GAME_PROFILE_SAMPLE_MS=5000 \
GAME_PROFILE_SOAK_MS=0 \
GAME_PROFILE_GRAPHICS_BACKEND=auto \
GAME_PROFILE_LEGACY_OUTLINE_PIPELINE=1 \
GAME_PROFILE_LIFECYCLE_RENDERER_STATS_MODE=legacy-pre-render-settled-v1 \
GAME_PROFILE_FAIL_ON_BUDGET=0 \
GAME_PROFILE_SCREENSHOTS=1 \
  pnpm run profile:game:existing

GAME_PROFILE_OUT_DIR=.game-profile-results/4800-release-v6/candidate-1 \
GAME_PROFILE_BASE_URL=http://localhost:3102 \
GAME_PROFILE_ALLOW_LEGACY_OPERATION_VISUALS=0 \
GAME_PROFILE_BUILD=0 \
GAME_PROFILE_CLOSEUP_REPEAT= \
GAME_PROFILE_CLOSEUP_TIMEOUT_MS=30000 \
GAME_PROFILE_START_SERVER=0 \
GAME_PROFILE_SCENARIOS= \
GAME_PROFILE_SCENARIO_SET=cross-tier,fauna,garden-switch,lifecycle \
GAME_PROFILE_WARMUP_MS=5000 \
GAME_PROFILE_SAMPLE_MS=5000 \
GAME_PROFILE_SOAK_MS=0 \
GAME_PROFILE_GRAPHICS_BACKEND=auto \
GAME_PROFILE_LEGACY_OUTLINE_PIPELINE=0 \
GAME_PROFILE_LIFECYCLE_RENDERER_STATS_MODE=post-render-receipt-v1 \
GAME_PROFILE_FAIL_ON_BUDGET=1 \
GAME_PROFILE_SCREENSHOTS=1 \
  pnpm run profile:game:existing

# Independent second capture of the same clean candidate subject with the same
# exact clean harness.
GAME_PROFILE_OUT_DIR=.game-profile-results/4800-release-v6/candidate-2 \
GAME_PROFILE_BASE_URL=http://localhost:3102 \
GAME_PROFILE_ALLOW_LEGACY_OPERATION_VISUALS=0 \
GAME_PROFILE_BUILD=0 \
GAME_PROFILE_CLOSEUP_REPEAT= \
GAME_PROFILE_CLOSEUP_TIMEOUT_MS=30000 \
GAME_PROFILE_START_SERVER=0 \
GAME_PROFILE_SCENARIOS= \
GAME_PROFILE_SCENARIO_SET=cross-tier,fauna,garden-switch,lifecycle \
GAME_PROFILE_WARMUP_MS=5000 \
GAME_PROFILE_SAMPLE_MS=5000 \
GAME_PROFILE_SOAK_MS=0 \
GAME_PROFILE_GRAPHICS_BACKEND=auto \
GAME_PROFILE_LEGACY_OUTLINE_PIPELINE=0 \
GAME_PROFILE_LIFECYCLE_RENDERER_STATS_MODE=post-render-receipt-v1 \
GAME_PROFILE_FAIL_ON_BUDGET=1 \
GAME_PROFILE_SCREENSHOTS=1 \
  pnpm run profile:game:existing
```

Compare the four raw repeated-run reports with the checked-in relative policy:

```bash
cd apps/garden
pnpm run profile:game:compare \
  --baseline .game-profile-results/4800-release-v6/baseline-1/latest.json \
  --baseline-confirmation .game-profile-results/4800-release-v6/baseline-2/latest.json \
  --baseline-scheduler-contract legacy-heartbeat-v1 \
  --candidate .game-profile-results/4800-release-v6/candidate-1/latest.json \
  --confirmation .game-profile-results/4800-release-v6/candidate-2/latest.json \
  --out-dir .game-profile-results/4800-release-v6/comparison
```

The comparator validates and pairs raw scenarios by stable base name and repeat
index; it does not compare precomputed summaries. Performance samples from the
two independently captured bundles are then treated as exchangeable repeats:
the release decision uses the ratio of batch medians, while sorted raw ranks are
retained as diagnostics and cannot make an otherwise stable median fail. This
avoids assigning statistical meaning to baseline run 1 versus candidate run 1.

A relative median breach below its practical noise floor returns `needs-rerun`
instead of passing or being mislabeled as a regression. A breach beyond both
boundaries is a regression in a single comparison. For release evidence, use
both `--baseline-confirmation` and `--confirmation`. The comparator evaluates
the two independent baseline bundles against both independent candidate bundles
and confirms a regression only when the same scenario, phase, and metric crosses
its relative screen in all four pairings. This symmetric 2x2 gate prevents an
unusually low baseline bundle or unusually high candidate bundle from deciding
the release. A non-diagnostic CLI invocation rejects an incomplete matrix;
single-pair comparisons require an explicit diagnostic flag and cannot be used
as release evidence. Non-reproduced signals stay visible in JSON and Markdown
but do not fail the confirmed result. The exported single-pair comparison API
also marks its output diagnostic and returns `needs-rerun` for an otherwise
passing canonical pair; only the complete confirmed API can emit a
non-diagnostic pass.

`legacy-heartbeat-v1` is not a partial or same-source escape hatch. It requires
the full symmetric 2x2 matrix, two independently captured clean baseline
reports, a baseline subject different from the clean harness, positive semantic
RAF observation coverage, an observed 30 FPS target, stable zero legacy lease
counts, absent lease topology, and an unavailable R3F receipt. The only accepted
raw cross-tier failures are the five checks directly implied by that old
telemetry shape plus `crossTierRenderedFps` when the old heartbeat oversubmits
outside 28–32 FPS. Any visual, fixture, quality, retained-heap, CPU/GPU, request,
console, lifecycle, or other budget failure still invalidates the baseline.
The complete cross-tier acceptance, performance, and composite check-name
inventories are fixed by the comparator, so deleting a passing witness from one
or every report is also invalid.
Candidate reports cannot select this contract through either the CLI or public
comparison API.

Cross-tier GPU p95 is decisive only under comparable render cadence. Comparison
contract v4 introduced `profiler-owned-raf-v1` before application code for every
cross-tier steady and camera-motion run. Contracts v5 and v6 retain that
control. It batches application/runtime RAF callbacks onto a requested 30 Hz
clock while
the profiler's frame sampler and GPU-query drain retain the captured native
browser RAF. Callbacks receive the
scheduled 30 Hz phase timestamp rather than host-rAF jitter; a late host frame
skips missed phases without catch-up. The global phase remains anchored across
intervals with no pending application callback, so skipped-phase telemetry can
also include inactive intervals. An out-of-band request arriving before the
following target boundary may consume the single due phase on its next native
frame; this prevents timer jitter in a semantic 30 Hz scheduler from cascading
with the profiler into a second full-interval delay. Once a complete target
interval passes without a request, the controller advances to the first
anchored phase at or after the request and never replays the inactive backlog.
A request made synchronously by a delivered callback joins the next
callback-list snapshot from that delivered phase; its wall-clock work does not
independently skip that next phase because host-frame lateness already accounts
for missed phases. Observed delivery rate remains derived from wall time. The
report records the exact requested control, its start/end counter snapshots,
delivered frame and callback deltas, native-frame delta, skipped phases,
cancellations, and the observed delivery rate. Both subjects must report the
same control, and every raw window must observe 28–32 controlled frames per
second; a missing, malformed, inactive, or out-of-range control makes the matrix
invalid. This document-start override is limited to the deterministic profiler
page and does not change production runtime cadence.

Contract v6 measures cross-tier cold startup with the separate
`document-start-dpr-aware-canvas-and-fixture-v1` witness. A tracker installed at
document start records `DOMContentLoaded`, Canvas attachment, the first backing
store whose dimensions match the requested viewport and capped device-pixel
ratio, the first submitted WebGL frame, and fixture readiness. Every report must
preserve that milestone order and exact CSS/backing-store dimensions. The old
host-side double-RAF Canvas-ready duration is retained as
`hostCanvasReadyDiagnosticMs` only; it is not a cold-start comparison input and
cannot turn host scheduling bimodality into an application regression.

Contract v6 also gives every cross-tier scenario a
`population-exposure-post-render-resource-snapshot-v1` witness. The profiler
requires the endpoint actor grounding-shadow census and its cumulative
per-species population exposure to stay stable around a fresh renderer-resource
read, and the cumulative exposure must cover the endpoint population. Canonical
subjects prove freshness with the post-render receipt; the explicitly selected
legacy baseline may use only its validated settled fallback. Geometry is
re-paired across independent repeats only within an identical canonical
population-exposure stratum, retaining the existing one-count allowance.
Shaders and textures continue to use every validated fresh snapshot rather than
being filtered by population stratum. Low quality may prove an explicitly empty
exposure; a shadowed policy with missing exposure, or a comparison with no
shared geometry stratum, is invalid instead of passing open.

With that explicit control, both steady and camera-motion GPU rows use the
existing direct 15% relative boundary, 3 ms practical floor, 40% raw-rank
boundary, and 6 ms raw-rank floor. Bundle-median delivered cadence must still
differ by no more than 2 FPS. Historical contract-v3 artifacts may contain the
legacy cadence-confound classification; contract v4 removed it and contract v5
retained that decision. Contract v6 keeps it, so it cannot downgrade a control
failure or turn a controlled GPU row into a non-decisional result. The first
contract-v3 four-report attempt remains
diagnostic and invalid because several legacy steady runs exceeded 32 FPS. It
must not be reused as release evidence.

Strict GPU timing means `gpu.sampleCount` exactly equals
`sample.renderedFrames`; the sample window and both counts are positive; timing
is supported, valid, complete, and non-disjoint; `reason` is null; and positive
elapsed values are ordered as p95 <= maximum <= total. This shape applies to
every available GPU measurement, not only the cadence control.

Each repeat must preserve its subject commit, harness commit, fixtures, options,
runtime, and environment while using a different report path and valid capture
timestamp. Both baseline captures must name the same clean baseline subject;
both candidate captures must name the same clean candidate subject; the
baseline and candidate subjects must differ; and all four reports must name the
same clean harness commit. A dirty or unknown identity, a harness mismatch in
any pairing, a changed subject within either confirmation pair, or a served
comparison-contract mismatch makes the release matrix invalid and incomparable.
The comparator fails closed instead of treating any of those provenance errors
as performance noise. A timestamp-only copy of an existing JSON report is
rejected because it is not independent evidence. If a screened metric is
unavailable in any required pairing, the confirmed result returns
`needs-rerun` rather than passing open.

Timed samples retain Chromium's natural garbage-collection behavior, including
any resulting script time or long task. For scenario-level memory evidence,
only after the complete scenario has finished—including every garden-switch
arrival, lifecycle phase, or close-up pass—does the profiler read the current
heap, force one JavaScript heap collection, and read retained heap. It records
those values once in
`memory.jsHeapBeforeCollectionMb` and `memory.retainedJsHeapMb` with the
`post-scenario-forced-gc-v1` mode. No profiler-owned collection runs between
sequential phases. The comparator requires and gates this scenario-level
retained-heap witness; per-window `sample.jsHeapMb` and `cdp.jsHeapMb` remain
natural endpoint allocation diagnostics and never decide budget status. The
existing per-scenario `jsHeapMb` budget limit is applied to
`memory.retainedJsHeapMb`. If Chromium does not expose either
required scenario-level reading, profiling fails closed. Canonical cross-tier
profiles also collect once at the boundary between their semantic witness and
performance control, as described below; neither collection occurs inside a
timed window or between production lifecycle/switch phases.

The floors cover observed same-commit variation in browser startup clocks, GPU
queries, retained heap measurements, script counters, and isolated long tasks;
deterministic fixture, quality, interaction, provenance, and lifecycle
owned-scheduling witnesses remain hard checks in every raw run. Long-task counts
compare batch medians, and duration medians use bounded millisecond floors, so
one isolated browser task is visible in the raw ranks without being mislabeled
as an application regression. Renderer resource medians have a one-count
tolerance; larger growth must reproduce across the symmetric confirmation
matrix. Lifecycle resources additionally require exact agreement between the
two mature within-run witnesses and apply that same one-count limit to both
mature phases and the four-witness lifetime peak.

| Median metric | Relative allowance | Practical floor |
| --- | ---: | ---: |
| p95 frame duration | 15% | 2 ms |
| Rendered FPS | 10% | 5 FPS |
| Draws / triangles per rendered frame | 5% | none |
| Retained JavaScript heap | 15% | 8 MiB |
| Script duration | 15% | 0.5 s |
| GPU p95 duration | 15% | 3 ms |
| DOM content loaded | 25% | 25 ms |
| Canvas and lifecycle readiness | 20% | 100 ms |
| Switch displayed / visible | 15% | 50 ms |
| Switch settled | 15% | 100 ms |
| Long-task maximum / total duration | 20% | 10 / 20 ms |

Rendered FPS uses the generic relative gate except where a scenario declares a
semantic scheduler target. Both cross-tier subjects and the fixed garden-switch
arrival 1 control must keep every raw run within 28–32 FPS around an observed
30 FPS target; later garden-switch transition arrivals must deliver at least
28 FPS. For a contract-v6 legacy-heartbeat-to-canonical lifecycle comparison,
every raw candidate active and context-restored phase must also stay within
28–32 rendered FPS and at or below 33.3 ms p95 frame duration around its declared
30 FPS target. Baseline-relative FPS and p95 ratios stay in the report as
diagnostics for these target-aware cases, so eliminating oversubmission is not
misclassified as lost performance. Canonical-to-canonical lifecycle rows retain
the generic relative policy. Cross-tier GPU p95 additionally requires the
explicit profiler-owned cadence contract above; every steady and camera-motion
row became decisional under contract v4 and remains decisional under contract
v6. Garden-switch GPU p95, mature and lifetime resource phases, per-render
submissions, fixed-control total submissions, and causal scheduler wakeup
accounting are hard gates. Elapsed GPU occupancy remains a complete raw
diagnostic rather than a proxy for power or thermal behavior.

“Practical floor” is not an extra allowance added to the percentage. A signal
is meaningful when its worsening reaches the floor while also crossing the
relative boundary. These are profiler noise floors, not product budgets. Every
canonical candidate run and every non-legacy baseline check must pass its
checked absolute performance budget before the reports are comparable. The
comparator validates both aggregate and individual raw checks; the explicit
`legacy-heartbeat-v1` exception is limited to the scheduler failure set above.
For cross-tier scenarios it also derives the required requested quality,
Automatic device inputs, DPR cap, decoration density, resolved tier, shadow-map
size, and shadow state from the canonical scenario name; two reports cannot
become comparable merely by agreeing on the same incorrect tier policy.

Exit `0` means compatible evidence and all confirmed relative gates passed.
Exit `1` means either `needs-rerun` or a regression, and exit `2` means the
reports are invalid or incomparable. The generated comparison report uses
schema version 3 and distinguishes decisive gates, cadence-confounded
non-comparisons, screening signals, and reproduced regressions. The gate fails
closed for dirty or unknown subjects, dirty or unknown harnesses, different
harness commits anywhere in the four-report
matrix, same-subject baseline/candidate pairs, stale or mismatched served-build
markers, changed fixtures/options/runtime, missing runs, and one-sided required
measurements. The default gate requires the complete
`cross-tier,fauna,garden-switch,lifecycle` manifest with three raw repeats per
scenario, and it rejects an output directory that contains either input report.
`--allow-partial` and `--allow-same-source` exist only for local harness
diagnostics, are marked as diagnostic in the generated report, and must not be
used as release evidence. Neither can be combined with the legacy scheduler
baseline contract.

Run every profiler scenario together:

```bash
cd apps/garden
pnpm run profile:game:all
```

Run the weather-transition matrix, including the rain-to-clear cutoff timing:

```bash
cd apps/garden
GAME_PROFILE_SCENARIO_SET=weather-transitions pnpm run profile:game
```

Run the same production build/start flow as a CI gate with budget failures
enabled:

```bash
cd apps/garden
pnpm run profile:game:ci
```

Profile an already running server only when you intentionally want to compare a
specific dev or production server:

```bash
cd apps/garden
pnpm run profile:game:existing
```

If the production build already exists and you only want the profiler to run
`pnpm start`, use:

```bash
cd apps/garden
pnpm run profile:game:start
```

Reports are written to ignored files under
`apps/garden/.game-profile-results/`. The latest report is always available
as both `latest.json` and `latest.md`; timestamped copies are kept beside them.
The JSON is intended for CI/trend comparison, while the Markdown summary is meant
for quick review in a PR. Reports also include whether the profiler ran a build
and whether the server was managed with `pnpm start` or supplied externally.
Schema-v6 reports distinguish the profiler harness commit from the commit baked
into the served Garden build. A valid release matrix intentionally permits the
baseline subject to differ from its harness, but requires the one exact clean
harness commit across all four reports. Only the served-build marker is
authoritative for the comparison subject; a harness or runner-environment SHA
is not deployment proof.

The default `core` scenario set currently samples these scenarios:

- `game-baseline-desktop`
- `game-baseline-mobile`
- `game-details-desktop`
- `game-rain-mobile`
- `game-snow-mobile`
- `plants-desktop`

The `dense` scenario set samples:

- `game-dense-25x25-desktop`
- `game-dense-25x25-high-desktop`
- `game-dense-25x25-controls-desktop`
- `game-dense-25x25-camera-motion`
- `game-dense-25x25-rain-desktop`
- `game-dense-25x25-snow-desktop`
- `game-dense-25x25-cloudy-desktop`
- `game-dense-25x25-windy-desktop`
- `game-plant-heavy-25x25-desktop`

The `dense-mobile` scenario set samples:

- `game-dense-25x25-baseline-mobile`
- `game-dense-25x25-details-mobile`
- `game-dense-25x25-camera-motion-mobile`
- `game-dense-25x25-rain-mobile`
- `game-dense-25x25-snow-mobile`
- `game-dense-25x25-cloudy-mobile`
- `game-dense-25x25-windy-mobile`
- `game-plant-heavy-25x25-mobile`

The camera-motion scenarios of these sets and of the `high-target` and
`adaptive-high` sets hold an arrow key, turn the wheel and rotate the view,
again and again, with the mouse in the middle of the canvas. The motion is back
at its start every fourth step, so the beds stay in view for any sample length.
Reports from before 23 December 2026 used a motion that left the garden: after
5 s it was 32 to 35 units away and no plant was in view, so their camera-motion
numbers cannot be compared with later ones.

The `plant-closeup` scenario set isolates the expensive transition from the
normal garden camera into a plant-heavy raised bed:

- `game-plant-heavy-closeup-desktop`
- `game-plant-heavy-closeup-mobile`

Both scenarios use the deterministic `plant-heavy` garden and select center
raised bed `29`, rather than a corner bed, so neighboring generated fields stay
in view. The desktop scenario uses the medium tier at `1280x720`/DPR 1. The
mobile scenario uses the automatic quality resolver at `390x844`/DPR 3 while
emulating a constrained 4 GiB, four-core device. Each scenario runs in five
fresh browser contexts and records separate cold and warm close-up transitions;
the report includes the individual samples and medians.

Run only this matrix with:

```bash
cd apps/garden
GAME_PROFILE_SCENARIO_SET=plant-closeup pnpm run profile:game
```

The `raised-bed-focus` scenario exercises a touch on an unobstructed bed with
the game controls and HUD enabled. Run it from the repository root.

```bash
GAME_PROFILE_SCENARIO_SET=raised-bed-focus pnpm --filter garden run profile:game
```

The test projects bed 20 in the synthetic plant-heavy garden onto the canvas
and taps it using Playwright. Three fresh mobile contexts each record the first
and repeat tap at 390×844, DPR 2 and 4× Chromium CPU slowdown. The camera table
reports elapsed time from pointer down to the first and last camera updates.
It includes the draw count on the first moving frame and the gap until the
next camera update. FPS and gap statistics cover only movement for that bed.
They exclude the single-click delay and any loading after motion stops. The
HUD uses local fixture responses to avoid network retries. These timings
measure camera updates. GPU presentation is unmeasured. The steady budget
and the 18-field detail checks are separate from animation smoothness.

Both sets use the profile controller to resolve the requested bed. The
`plant-closeup` scenarios open it directly while `raised-bed-focus` arms
telemetry and lets the regular tap handler open it. Outside an active debug
session, the generated-plant instrumentation does not publish or retain
per-session field, scheduler, cache, worker, instance-buffer, shader, or
render-build state. A raised-bed tap starts WebGL plant shader preparation
during the single-click delay. Cancelling the tap cancels pending preparation.
An attempt already running can finish and populate the renderer cache without
opening the bed. The normal close-up path still handles direct navigation,
joins shared work for the current shadow setting and retries failed requests.
Three.js selects the matching program for the active lights at draw time. Focused near detail retains its
billboard and raised-bed shadow proxy until the matching renderer/quality
prewarm reaches a terminal state. The retained materials cover initial and
React-updated keys for the detailed parts. Plant cards use the same material
factory at prewarm and at runtime. The prewarm keeps both passes for standalone
cards and for instanced cards with and without the cloud-shadow patch. It also
covers the single-pass sprite shader in both lighting configurations. A failure
or timeout still lets detail mount.
Program diagnostics are profile-session-only and retain hashed cache keys,
numeric program IDs, and material names rather than raw shader cache keys.

Raised beds choose detail per field using the estimated size of a crop in
CSS pixels. A change in backing resolution alone should never swap a crop.

| View | Representation | When it appears |
| --- | --- | --- |
| Far | Analytic billboard with soft edges | Below 12 px when zooming out |
| Middle | Instanced, alpha-tested sprite of a generated crop | From 16 px when zooming in, or when the 3D budget is full |
| Near | Compact leaves and produce, four-sided stems | From 64 px on High, 80 px on Medium or 96 px on constrained tiers |
| Selected bed | Five-sided stems and the existing close-up meshes for the quality tier | All fields on focus, independent of the budget |

Near fields return to sprites below 80% of their entry size. The High,
Medium and constrained tiers admit up to 179, 96 and 48 background instances
and promote up to 12, 8 and 4 new instances per frame respectively. A field
larger than the frame allowance can advance alone if it fits the total.
While zooming out, newly visible fields keep their sprites until the first
frame at a stable or increasing zoom. Existing detail follows the usual
exit threshold. While a bed is focused, all other visible fields use
sprites or far cards.

On the way to a bed already drawn in the overview, the scene gives the
camera a 72 ms head start before requesting the bed's exact geometry.
The selected plants then take priority over background detail. The camera
can reuse the remaining draws while all visible beds are covered and the
largest distant crop stays below the sprite threshold. A missing destination
field, a newly visible bed or a crop reaching 16 px triggers a fresh check.
Normal updates resume at settlement, with a 1.5 second fallback for
interrupted moves. Direct entry without existing coverage remains immediate.
Focused `low` and `auto-constrained` keep compact leaves and produce.
Standalone plant previews keep their existing geometry.

A worker projects the same seeded crop templates, growth and visible organs
into 64 px tiles. The scene shares a 768 × 768 RGBA atlas with 144 slots
(2.25 MiB per copy). Eight horizontal camera sectors and three elevation
bands limit rebakes. Rotation can reuse an earlier projection until the next
one arrives. A promotion can retain the cached sprite while its meshes load.
Missing tiles, a full atlas or an unavailable worker fall back to the existing
analytic cards. Those cards use 96 bytes of instance data each. Sprites use
100 bytes each including the matrix, tile coordinates, root offset, tint and
sway phase.

Camera movement reuses each unchanged field's card data and batch
signatures. A replacement field gets fresh data even when its bed and
field key stay the same. Mid-distance batches retain leases for crops
that stay in view. During render, a new crop can read an existing tile
without changing the atlas or pinning a slot. The layout effect checks
the acquired tile against that preview before paint. A warm pan can
therefore update the instance buffers and request a draw in one React
commit. A changed slot, a worker result or a new camera sector refreshes
the affected batch.

The CPU keeps the full atlas for recovery. After its initial upload, WebGL
updates the changed span of each tile row once per frame, merging matching
spans in adjacent rows. WebGPU, failed copies and updates spanning at least
75% of the atlas use a full upload. Texture uploads are separate from
instance-buffer counters.

Camera changes drop queued 3D work without subscribers. While the scene is
visible, one dispatched message can finish so a returning field can reuse
the result and the worker keeps its template cache. The first focused task
travels alone. Subsequent focused tasks and ordinary zoom promotions
travel in groups of up to four with the same priority, runtime and profile
session. Failed groups retry each remaining task separately. Compare
`workerTaskCount` (tasks) with `workerRequestCount`
(messages) and `transferCount` (packed responses).

Run `GAME_PROFILE_SCENARIO_SET=high-target-foliage-budget pnpm --dir apps/garden run profile:game`
to check the dense fixture. Both variants use the same centered wheel motion
to reach zoom 251 at DPR 2. The unbounded control admits all 537 plants.
The normal policy keeps all 54 fields visible, with 12 cucumber plants in
3D and 525 sprites in one batch. Use separate builds and matched cameras
when comparing the renderer with earlier releases. The unbounded control
uses the current compact meshes.

Each close-up pass separates the selected field's near-LOD intent,
pending-near billboard fallback, first exact chunk, first detailed field, fully
detailed field set, and settled camera milestones. Its raw JSON preserves the
pending-or-first-detail and settled profile checkpoints. It also separates selected
and non-selected field and plant counts by near/mid/far/invisible state;
plant-generation requests, completions, consumer cancellations, worker duration,
failures, and synchronous fallback task count; main-thread render-data builds;
detailed stem, leaf, flower, produce, and thorn instances; billboard instances;
detailed shadow-caster
submissions/primitive instances; and active/peak generated-plant buffer
capacity, bytes, uploads, releases, empty meshes, and orphan detections.
Transition and steady-state samples include
browser/rendered frames, draw and instanced calls, submitted triangles, long
tasks, heap, and CDP task/script/layout duration. The steady-state record also
captures the final `generatedPlantProfile` snapshot so work which settles after
the transition sample is not lost.

Batch instrumentation can report partial field readiness with
`resolvedInstanceCount` and `billboardInstanceCount` on each field. The
profiler uses those values rather than treating a whole field as either
billboard or detailed: resolved instances contribute their detailed part
counts, unresolved fallback instances contribute to
`pendingNearPlantInstances` and `parts.billboardInstances`, and the
fully-detailed milestone is reached only after every selected field has no
billboard fallback. Each batch may also report `activeArchetypeCount` and
`failedArchetypeCount`. The snapshot exposes their totals together with
`detailedPlantInstanceCount` under `renderData`, plus
`maxArchetypeCountPerBatch` for the bounded-archetype acceptance gate.

The `generatedPlantProfile.pipeline` record accepts scheduler queue/current and
peak depth, cancellation, stale-result, deduplication, and delivery counters;
template-cache hit/miss/eviction/current and peak byte counters; and packed
worker phase-duration and transfer-byte counters. Packed timings retain total
and maximum values for topology generation, render-data construction, packing,
root batching, and the complete worker request. Scheduler and cache cumulative
counters are rebased to each cold or warm profile session. Pass the scheduler
snapshot as `schedulerBaseline` when starting a session. Worker cache response
deltas are accumulated directly, so cache counters remain valid after a worker
restart resets its internal lifetime counters. Each sub-record has
an `observed` flag, and the Markdown report renders `n/a` rather than zero until
the corresponding runtime integration submits a sample.

The optimization acceptance gate requires both `workerFailureCount` and
`syncFallbackTaskCount` to remain zero. Worker construction failure still uses
the compatibility fallback for gameplay, but a profile cannot call that
main-thread path worker-clean.

`PackedPlantRenderWorkerResponse` protocol v3 consumers should pass the complete worker
timing object rather than only its total:

```ts
recordGeneratedPlantProfilePackedWorkerResult({
    sessionId,
    timings: response.timings,
    transferByteLength: response.transferByteLength,
});
```

### Developmental plant catalog benchmark (2026-08-04)

`pnpm --dir packages/game benchmark:plants` measures every one of the 50 plant
presets at generations 4, 8, and 12, with four deterministic archetype variants
per preset. Each template receives six warmups and 24 measured samples. The
legacy baseline was captured with the same matrix and Node 24 process
immediately before the L-system implementation was removed.

| Generation | Developmental instances | Legacy instances | Change | Developmental packed bytes | Legacy packed bytes | Change |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 4 | 3,572 | 8,777 | -59.3% | 276,912 | 675,720 | -59.0% |
| 8 | 9,085 | 15,129 | -39.9% | 702,924 | 1,166,900 | -39.8% |
| 12 | 11,220 | 21,258 | -47.2% | 865,472 | 1,640,616 | -47.2% |

Mature generation timing across all 200 archetypes:

| Phase | Developmental median | Legacy median | Change | Developmental p95 | Legacy p95 | Change |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Topology | 0.0263 ms | 0.0219 ms | +20.2% | 0.0661 ms | 0.0668 ms | -1.1% |
| Render data | 0.0154 ms | 0.1513 ms | -89.8% | 0.0453 ms | 1.6204 ms | -97.2% |
| Packing | 0.0064 ms | 0.0093 ms | -30.8% | 0.0167 ms | 0.0331 ms | -49.6% |
| Total | 0.0494 ms | 0.1811 ms | -72.7% | 0.1270 ms | 1.7404 ms | -92.7% |

The topology phase is roughly flat, while bounded organ counts and direct organ
transforms remove most of the old turtle-rendering cost and nearly half of the
mature worker payload. Browser frame-time and GPU behavior should still be
validated with `/debug/plants?catalog=1`, which renders one mature instance of
every preset in a single deterministic scene.

The legacy `buildDurationMs` input remains accepted and maps to total worker
duration, but it cannot populate the individual phase counters. Prewarm
instrumentation records `scheduled`, `compiling`, `ready`, `failed`,
`timed-out`, or `cancelled` status plus duration and program counts before and
after compilation. Detail-swap instrumentation records any subsequent compile
count and the post-swap program count:

```ts
recordGeneratedPlantProfileShaderPrewarm({
    durationMs,
    programCountAfter,
    programCountBefore,
    status: 'ready',
});
recordGeneratedPlantProfilePostSwapCompilation({
    compilationCount,
    prewarmReady,
    programCount,
    sessionId,
});
```

All asynchronous generated-plant recorders accept an optional `sessionId`
guard. Producers should capture the value returned by
`startGeneratedPlantProfile()` (or
`getGeneratedPlantProfileSessionId()`) before scheduling work and pass it on
completion, so late results from a cold pass cannot contaminate a later warm
pass. The first detailed swap is sampled once per session. If prewarm was not
ready, `postSwapCompilationCount` stays `null` rather than reporting a
misleading zero. The Markdown close-up summary includes transition and steady
renderer/CDP/GPU medians, hierarchical LOD work per update, instance-buffer
allocation/upload metrics, render-data counts, all packed worker phase
totals/maxima, and shader status/deduplication/duration/program evidence.

When WebGL2 exposes `EXT_disjoint_timer_query_webgl2`, transition and
steady-state samples include directional GPU elapsed-time samples. The report
sets `supported: false` and records the reason when the extension is
unavailable, so a missing GPU number is not mistaken for zero work.

Normal, cold pending-near (when the transition remains pending long enough to
capture), and detailed screenshots are written below
`apps/garden/.game-profile-results/screenshots/<scenario>/`. The JSON and
Markdown reports remain under `apps/garden/.game-profile-results/`; use the
raw JSON when comparing optimization implementations because it preserves all
per-run cold/warm metadata.

Each scenario records startup readiness, canvas backing size, reported DPR,
requested mode, garden profile, controls mode, camera-motion mode, active
quality tier, DPR cap, shadow map size, rain/snow particle counts, active snow
overlay count, raised-bed mulch overlay count, ground decoration count, FPS,
frame-time percentiles, long tasks, draw calls, instanced draw calls, submitted
triangles, JS heap, CDP task/script/layout duration, console warnings, and
budget pass/fail. `fps` and `p95FrameMs` remain the browser
requestAnimationFrame cadence: a scene that draws 30 times per second still has
16.7 ms intervals on a 60 Hz display. `renderedFps` and `renderedFrames` count
only animation ticks that submit WebGL draw calls, so demand-rendering changes
remain visible. Per-rendered-frame and per-second draw-call and triangle fields
keep scene cost attributable when the browser and renderer cadences differ.
Budgets warn during local runs and fail the process only when
`GAME_PROFILE_FAIL_ON_BUDGET=1` is set, which `profile:game:ci` does for
production checks. Managed production profiling refuses to reuse an already
reachable base URL so it cannot silently profile a running `next dev` server.

The `game` budget allows a p95 interval of 16.7 ms, exactly one frame of a 60 Hz
display, so it needs an even display clock. The headless browser does not always
have one: Chromium 151 on macOS leaves 26 ms gaps on an empty page too, while
builds 159 and 161 tick every 16.7 ms. Scenarios with this budget read the clock
of an empty page for 3 s before and after the sample, because some readings fall
into a calm spell without gaps. The limit is 16.7 ms or the higher p99 of the two
readings plus 1 ms, whichever is higher. The p99 is the length of the gaps. The
p95 of an empty page is no measure for them: they come in 4 to 15 % of its ticks,
so it flips between 17 and 27 ms by chance, while the p99 of 40 readings stayed
between 27.2 and 27.7 ms. The less even reading is `displayClock` in the JSON. On
such a clock the check is blunt: it only sees a scene that stretches more than
one tick in 20 beyond about 28.5 ms.

Use `--scenario` (or `GAME_PROFILE_SCENARIOS`) to run one or more exact scenario
names independently of the selected scenario set. Repeat the option or provide
a comma-separated list. Use `--soak-ms` (or `GAME_PROFILE_SOAK_MS`) to keep each
scene running after warmup before collecting the existing `sample-ms` window.
This provides a consistent post-soak measurement without changing sample
semantics.

Useful overrides:

```bash
GAME_PROFILE_BASE_URL=http://localhost:3001 pnpm run profile:game:existing
GAME_PROFILE_BASE_URL=http://localhost:3201 pnpm run profile:game
GAME_PROFILE_SCENARIO_SET=dense pnpm run profile:game
GAME_PROFILE_SCENARIO_SET=dense-mobile pnpm run profile:game
GAME_PROFILE_SCENARIO_SET=garden-switch pnpm run profile:game
GAME_PROFILE_SCENARIO_SET=lifecycle pnpm run profile:game
GAME_PROFILE_SCENARIO_SET=weather-transitions pnpm run profile:game
GAME_PROFILE_SCENARIO_SET=plant-closeup pnpm run profile:game
GAME_PROFILE_CLOSEUP_REPEAT=1 GAME_PROFILE_SCENARIO_SET=plant-closeup pnpm run profile:game
GAME_PROFILE_SCENARIO_SET=all pnpm run profile:game
pnpm run profile:game -- --scenario game-dense-25x25-rain-mobile
GAME_PROFILE_SCENARIOS=game-dense-25x25-rain-mobile pnpm run profile:game
GAME_PROFILE_WARMUP_MS=8000 GAME_PROFILE_SAMPLE_MS=10000 pnpm run profile:game
GAME_PROFILE_CLOSEUP_TIMEOUT_MS=45000 GAME_PROFILE_SCENARIO_SET=plant-closeup pnpm run profile:game
GAME_PROFILE_SOAK_MS=600000 GAME_PROFILE_SAMPLE_MS=10000 pnpm run profile:game
GAME_PROFILE_FAIL_ON_BUDGET=1 pnpm run profile:game
```

### Optimization report template

Use this short format when adding before/after measurements for a rendering
optimization:

```md
### YYYY-MM-DD optimization name

Build: production profile via `pnpm run profile:game:dense`
Change: short description of the optimization

| Scenario | Quality | Controls | Motion | FPS | p95 | Draw/frame | Triangles/frame | Heap | Notes |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| before | medium | 0 | none |  |  |  |  |  |  |
| after | medium | 0 | none |  |  |  |  |  |  |

Visual smoke:
- Desktop canvas nonblank and framed correctly.
- Mobile/touch canvas nonblank and controls usable.
- Drag/drop, rotate, close-up, GardenBox, raised beds, rain, snow, clouds, and
  windy sway checked where relevant.
```

### 2026-04-29 quality pass measurement

Measured with the previous existing-server profiling flow against the running
dev server. Both runs used a 5 second warmup and 5 second sample. These numbers
are still dev/headless measurements; use them for relative deltas only.

| Scenario | Main policy change | Before | After | Delta |
| --- | --- | ---: | ---: | ---: |
| Desktop baseline p95 | shadow 8192 -> medium 2048 | 250.0 ms | 208.6 ms | -16.6% |
| Mobile baseline p95 | DPR 2x -> 1x, shadows off | 275.0 ms | 141.6 ms | -48.5% |
| Mobile baseline draw/frame | DPR 2x -> 1x, shadows off | 152.6 | 97.5 | -36.1% |
| Mobile baseline triangles/frame | DPR 2x -> 1x, shadows off | 464,333 | 240,266 | -48.3% |
| Rain mobile p95 | shadows off, 2000 -> 700 drops | 641.8 ms | 149.8 ms | -76.7% |
| Rain mobile draw/frame | shadows off, 2000 -> 700 drops | 172.8 | 115.1 | -33.4% |
| Snow mobile p95 | shadows off, 3500 -> 1050 flakes | 333.4 ms | 150.0 ms | -55.0% |
| Snow mobile draw/frame | shadows off, 3500 -> 1050 flakes | 168.4 | 113.1 | -32.8% |
| Plants desktop p95 | shadow 8192 -> medium 2048 | 642.6 ms | 434.3 ms | -32.4% |

Canvas backing sizes and active quality metadata are now visible in the Markdown
report. Mobile scenarios should be profiled at medium quality by default,
matching the automatic resolver and using the medium DPR cap instead of the
manual low-tier cap.

Frame-time budgets still fail in dev because every scenario reports many long
tasks and low rAF cadence in headless Chromium. The draw-call and triangle deltas
show the renderer policy is doing useful work, but final budget decisions should
come from `profile:game:ci` plus real mobile/lower-end desktop device runs.

### 2026-04-29 detail gate production smoke

Measured with `GAME_PROFILE_WARMUP_MS=1000 GAME_PROFILE_SAMPLE_MS=1000 pnpm run
profile:game`, which builds the production app and starts it with `pnpm start`.
This is a short smoke profile, not a final performance benchmark, but it verifies
that the quality gates are active in production output.

| Scenario | Quality | Snow + mulch / decorations | Draw/frame | Triangles/frame | Notes |
| --- | --- | ---: | ---: | ---: | --- |
| `game-baseline-desktop` | medium | 0 + 0 / 14 | 140 | 513,394 | medium keeps half-density ground details |
| `game-baseline-mobile` | low | 0 + 0 / 0 | 62.2 | 258,903 | low disables ground decorations and shadows |
| `game-details-desktop` | medium | 0 + 0 / 14 | 54.6 | 82,592 | explicit details route confirms decoration count |
| `game-rain-mobile` | low | 0 + 0 / 0 | 38.3 | 56,698 | low rain uses 700 particles |
| `game-snow-mobile` | low | 13 + 0 / 0 | 56.0 | 59,132 | snow overlays mount only above low-tier coverage threshold |
| `plants-desktop` | medium | 0 + 0 / 0 | 468 | 1,663,219 | still the largest render-work hotspot |

The short profile still fails frame-time budgets. The reported p95 values are
dominated by long headless-browser stalls, so use draw calls, triangles, active
detail counts, and repeated longer samples for optimization deltas. These
historical mobile rows used the manual low tier; current mobile profiling uses
medium because automatic quality no longer resolves to low.

### 2026-06-01 dense 25x25 production smoke

Measured with a production `apps/garden` build started on `http://localhost:3205`
and a synthetic `/debug/sandbox` garden injected through local storage. Each
sample used a 3 second warmup and 3 second collection window in headless
Playwright. Treat absolute FPS/p95 as noisy; use heap and render-work deltas for
direction.

| Scenario | Blocks | Quality | Details | Draw/frame | Heap | Notes |
| --- | ---: | --- | ---: | ---: | ---: | --- |
| `25x25-ground-desktop-medium` | 625 | medium | 1,370 decor | 426 | 132.6 MB | before pass: about 830 draw/frame and 179 MB |
| `25x25-raised-desktop-medium` | 1,250 | medium | 1,352 decor | 453 | 149.7 MB | before pass: about 1,186 draw/frame and 347 MB |
| `25x25-ground-mobile-low` | 625 | low | 0 decor | 133 | 132.6 MB | before pass: about 120 draw/frame and 179 MB |
| `25x25-raised-mobile-low` | 1,250 | low | 0 decor | 140 | 202.2 MB | before pass: about 227 draw/frame and 391 MB |

The main improvement is memory and submitted draw work for dense scenes without
forcing a low-quality fallback. Desktop medium still creates many shadow and
decoration draw calls, but the repeated block geometry, decoration billboards,
and weather overlays no longer mount one React/fiber child per instance.

### Steady browser sample

The VS Code browser sample stayed at DPR 2 even when different profiles were
requested, so treat this as a steady-state draw-call sample rather than a true
desktop-vs-mobile comparison. It ran a 5 second `requestAnimationFrame` sample
after the scene was already loaded.

Note: the `/debug/plants` row is historical from the older standalone generated
plant grid. The current `/debug/plants` route uses the normal game scene with
the `plant-heavy` mock garden profile.

| Route | FPS | p95 frame | Draw calls / 5s | Approx draw calls / frame | Triangles / 5s | Approx triangles / frame |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `/` signed-out mock scene | ~119.9 | ~8.8-9.2 ms | ~88,948 | ~148 | ~265M | ~442k |
| `/debug/plants` | ~119.8 | ~8.9 ms | ~198,330 | ~331 | ~691M | ~1.15M |

Interpretation:

- The optimized mock scene can hit the local desktop browser's 120 Hz cadence in
  dev when the page is already warm.
- The submitted triangle count is high relative to the simple visible scene,
  especially in the plant debug route. Shadow passes, instancing, overlays, and
  detail layers likely multiply the small source asset into a much larger render
  workload.
- The debug plants route roughly doubles draw calls and more than doubles
  submitted triangles compared with the home scene, which makes plant/detail LOD
  a real optimization target even though the base GLB is small.

### Controlled Playwright startup sample

Standalone Playwright was also run with explicit desktop and mobile contexts.
The first usable run measured from soon after the canvas appeared, so it mostly
captured dev-mode startup, lazy route work, hydration, auth warnings, and scene
warmup rather than pure steady rendering. That is still valuable because startup
churn is part of the perceived lag.

| Profile | Canvas backing size | Reported DPR | FPS | p95 frame | Long tasks | Notes |
| --- | --- | ---: | ---: | ---: | --- | --- |
| home desktop DPR 1 | 1280 x 720 | 1 | 3.8 | 1299 ms | 38 / 10.8 s total | dev startup dominated |
| home mobile DPR 3 | 780 x 1688 | 3 | 3.1 | 1483 ms | 32 / 8.7 s total | backing store was effectively 2x, not 3x |
| plants desktop DPR 1 | 1280 x 639 | 1 | 3.8 | 1600 ms | 24 / 5.7 s total | route and scene warmup dominated |
| plants mobile DPR 3 | 780 x 1486 | 3 | 4.4 | 1408 ms | 37 / 6.0 s total | route and scene warmup dominated |

Interpretation:

- Startup/warmup in dev can be extremely noisy and should not be used as a final
  FPS number.
- The measured mobile DPR 3 contexts produced 2x canvas backing stores. That is
  probably coming from library/default clamping, but it is implicit. We should
  make DPR caps explicit in the game quality layer so mobile behavior is owned by
  the app rather than defaults.
- The cold-ish samples show many multi-hundred-ms and multi-second main-thread
  stalls. Production profiling should separate app startup/hydration costs from
  steady WebGL frame cost.

## Current bottleneck assessment

### 1. Shadow quality is still the largest obvious GPU risk

`Environment.tsx` now uses quality-tiered shadows: low disables them, medium uses
2048, and high uses 4096. The package still has 109 coarse `castShadow` /
`receiveShadow` occurrences. On mobile and integrated GPUs, shadow map rendering
and sampling can dominate frame time before the scene geometry itself becomes
complex, so the remaining work is to remove shadows from effects and tiny detail
layers.

The sun's map is two textures: the depth that lit materials read, and a colour
texture that Three attaches beside it and nothing reads.
`scene/shadowColorTexture.ts` gives that one a single channel instead of four
as Three hands the map over, so it takes 16 MB instead of 64 at High, 4 instead
of 16 at Medium and 1 instead of 4 on a constrained phone. Do not assign a map
up front: the first frames are drawn before any shadow pass, and Three binds its
always-lit placeholder only while the light has no map.
`shadowColorTexture.unit.ts` runs Three's own shadow pass and fails when an
upgrade changes this set-up. The WebGPU renderer keeps its own map.

Recommended work:

- Keep current quality-tier shadow sizes: low off, medium 2048, high 4096.
- Verify whether low tier needs a cheap contact-shadow or baked grounding cue.
- Remove shadows from transparent/effect layers: snow overlays, clouds,
  precipitation, billboards, tiny ground details, and transient particles.

Expected impact: high on mobile and lower-end desktops.

### 2. Canvas quality policy is now explicit but basic

`Scene.tsx` now sets explicit DPR caps by quality tier. Low caps to 1, medium to
1.5, and high to 2, using the cap form so DPR 1 desktop displays are not
upscaled. The policy is still static after mount; it does not yet degrade based
on sustained slow frames or expose a user preference.

Recommended work:

- Continue refining the automatic game quality resolver using viewport, pointer
  type, DPR, memory, CPU cores, and eventually a persisted user override.
- Keep explicit DPR caps by tier: `1` manual low, `1.5` medium/default, `2`
  high.
- The debug HUD now exposes FPS/p95, active tier, DPR cap, canvas backing size,
  shadow size, and weather particle counts.
- Add adaptive degradation after sustained slow frames: lower DPR, reduce
  shadows, hide decoration layers, then reduce particle counts.

Expected impact: high on high-DPR devices.

### 3. Runtime rendering uses explicit semantic ownership

The Canvas uses demand rendering and now defaults its base cadence to zero.
`GameRuntimeScheduler` owns named render and fixed-step leases, semantic
multi-frame requests, deadlines, visibility/context gates, bounded resume
deltas, and profile-only ownership telemetry. An explicit nonzero
`baseFramesPerSecond` remains available only as a compatibility override.
Leases without their own rate still resolve through the active quality tier's
ambient policy.

Render leases are shared and reference-counted by normalized owner and rate, so
many instances of one effect retain one scheduler lease until the final consumer
releases it. The scheduler itself retains at most one callback. Visible render
work performs one bounded display-interval calibration, then sleeps on the same
earliest-due timeout queue as fixed steps and deadlines. When an absolute render
target is due, the scheduler invalidates once and R3F aligns the actual draw to
the browser's next animation frame. An earlier fixed step or deadline preempts
the render timeout. Hidden, offscreen, context-lost, and idle scenes retain no
scheduler callback. Each `SceneTimeProvider` owns one post-render dispatcher.
Ordinary roots bridge the module-global R3F `addAfterEffect` only when their own
`useFrame` marked a frame; root-local after-render work runs before the scheduler
receipt. This keeps scheduler bookkeeping out of the pre-render `useFrame` path.

For demand roots with continuous leases enabled, `SceneTimeProvider` captures
the immutable raw R3F invalidator and installs one root-scoped invalidation
broker. Reconciler host updates become persistent coalesced render requests:
they ride an existing 20/30/60 FPS lease without raising its cadence, remain
dirty until an actual frame receipt, and become a one-off 60 FPS request if no
lease exists or the last lease disappears before that receipt. Repeated reasons
retain their maximum bounded frame count instead of adding debt. Hidden updates
collapse to one frame, and scheduler-owned draws call the captured raw
invalidator directly so the broker cannot recurse.
An invalidation issued during an active R3F frame preserves R3F's native
follow-up contract: a default or one-frame request reserves two coalesced
receipts, so the current frame consumes one and exactly one remains pending.
Explicit multi-frame requests and native fallback inputs retain their original
semantics.

The scheduler exposes broker-dirty reasons separately from explicit semantic
render requests. While inactive, one cumulative counter records every broker
call, while a second hidden-deferred counter advances only when a normalized
reason first becomes pending. Repeats do not increment explicit deferred-work
or nonessential-hidden-work counters. Lifecycle acceptance permits only the
single root broker reason, bounds the transition drain to one newly pending
reason and one queued host commit per persistent fauna owner, and requires zero
additional broker calls throughout every suspended tail.

The broker covers R3F reconciler and direct root-state invalidations. R3F
module-level invalidators, including the shared React Spring animation driver,
bypass the root function. Ordinary visibility-managed demand roots close that
cross-root gap with a per-store shield: becoming inactive clears the root's
pending frame count, switches only that root to `frameloop="never"`, clears the
count again, and pauses descendant React Spring animations. Calls to the root's
`setFrameloop` update the exact mode to restore, including a visible transition
to manual `never`; hidden requests do not wake the root. Resume restores that
requested mode without resetting the Three.js clock; final and StrictMode
cleanup also restore the captured raw setter only when the lifecycle still owns
it.

Manual roots opt out of the ordinary visibility shield. Public preview capture
mounts its Canvas with `frameloop="never"`, makes descendant springs immediate,
and schedules a bounded, deduplicated `requestAnimationFrame` train whose
callbacks call that root's `advance(elapsedSeconds, false)`. Skipping global
before/after effects keeps another Canvas's animation work out of the capture
root. After `advance` returns, the probe flushes only that root's post-render
dispatcher using the original RAF millisecond timestamp, then preserves the
asynchronous WebGL2 readback sequence. Manual roots install no global
after-effect bridge, so a sibling frame cannot receipt capture work.

R3F `addAfterEffect` callbacks are module-global, so ordinary roots use exactly
one global-to-local bridge. The hover-outline pass subscribes to the owning
`SceneTimeProvider` dispatcher instead of registering another global callback.
The dispatcher consumes one owning-root frame token exactly once and uses
tokenized registrations so stale StrictMode cleanup cannot release a replacement
listener.

The hover-outline mask is drawn from a scene of its own, which lists the
outlined objects for that one render and leaves them in the garden's graph.
Three keeps its light state per scene. A mask pass over the garden's scene drew
only the outlined objects and saw no lights, so every lit material looked its
program up again in the next frame (179 of 240 on the high-target garden). The
mask pass updates no matrices and leaves out an object under a hidden parent.
Its three programs are linked as soon as the garden shows
(`useSettledGardenEffect`) and read as soon as they are ready, so only a hover
in the first moments after a cold reveal still waits for them.

The hover-outline pipeline also reuses its mask and horizontal-distance targets
when one style group contains explicitly keyed, rigid proxy geometry. Callers
opt in with `maskContentKey`: raised beds, garden boxes, gift boxes, a picked-up
block and picked-up ground do. Unkeyed targets, mixed style groups, detached or
hidden objects, array cameras, material arrays, lines, points, sprites, LOD,
skinned, morphed, batched, callback-driven, or otherwise unsupported geometry
keep the uncached path. A hit still composites the outline every frame, so
color, opacity, and the current framebuffer remain correct while the two
silhouette-dependent passes are skipped.

The root-local cache invalidates when the camera or projection changes, the
drawing buffer or render-target allocation changes, target registration,
identity, parentage, visibility, transform, topology, draw range, geometry,
position/index attribute identity or version changes, an instance count or
instance matrix changes, the content key changes, the scene resumes, WebGL
context is lost or restored, the target becomes inactive or detached, or the
effect unmounts. Profiling exposes cumulative
eligible-target, hit, miss, bypass, mask, horizontal, and composite counters.
Cross-tier and High outline samples additionally record start/end deltas: bypass
must remain zero for the keyed fixture, steady work must contain a hit, camera
motion must contain a miss, and every accepted window must conserve
`mask = miss + bypass`, `horizontal = mask`, and
`composite = hit + miss + bypass`. Untouched scheduler baselines select
`legacyOutlinePipeline=true`; canonical subjects must prove the cached contract.
These deterministic browser checks measure pass reuse and submitted work, not
physical-device frame rate, memory pressure, power, or thermal behavior.

Browser component witnesses exercise both two-root boundaries. The
`r3f-root-isolation` witness keeps one looping spring root active while an
offscreen ordinary root proves zero frame receipts, WebGL submissions, spring
changes, and hidden work before restoring its exact demand mode. The garden
preview capture witness begins with only the manual Canvas. Its first accepted
root-local receipt mounts the demand/spring sibling, which must submit repeatedly
while later capture advances coexist. After one nonblank bounded capture, the
witness proves capture-root receipt and after-render counts remain unchanged
while sibling frames continue.

The bounded calibration RAF timestamps are observational telemetry only and
never control target FPS, cadence phase, invalidation lead, or follow-up
classification. The first non-owned receipt after a scheduler-owned receipt
within one active semantic interval consumes the pending cadence slot;
subsequent external receipts only defer the next owned target by at least one
interval, preventing duplicate renders without banking post-interaction cadence
debt. Late work skips elapsed targets without catch-up. Existing camera,
avatar, weather, cloud, precipitation, sky, and meteor owners retain their
intended 20/30/60 FPS policy.

`SceneTimeProvider` also discards the Three.js clock's activation gap without
advancing `elapsedTime`. This keeps hidden or offscreen wall time out of shader
and scene animation time while preserving normal progression after activation;
deterministic clock tests and the unfixed-time lifecycle closure runs cover both
the clock boundary and the browser runtime boundary.

Camera and interaction invalidations, environment and cache state, particles,
plant and prop animation, weather transitions, and fauna activity now use named
leases or semantic render requests. Finite lightning, meteor, slug, and squirrel
waits use scheduler deadlines; frog and slug reconciliation uses fixed-step
work. Shader-only animation has shared owners for plant sway, star twinkle,
water surfaces, ground-decoration wobble, and sprite wobble. These owners are
suppressed when fixed-time rendering freezes their visual time, and applicable
inactive-state or reduced-motion gates remain in effect.

Every mounted `SceneTimeProvider` registers its own effective
document/Canvas/context visibility with an aggregate activity store. Global
game-adjacent work remains active if any registered scene is active and pauses
only when all registered scenes are inactive. With no registered scene it stays
active, preserving standalone HUD and data consumers.

`useLiveTime` now subscribes to one shared, minute-boundary-aligned clock instead
of creating one interval per consumer. The clock owns no timeout without
subscribers, while the document is hidden, or while all mounted scenes are
inactive; resume publishes the current wall time before scheduling the next
minute boundary. Outlet offers, detailed raised-bed inspection reports, and
raised-bed notifications use the same aggregate activity gate for both query
enablement and refetch intervals. When every scene becomes inactive they also
cancel their exact query keys, and the underlying requests consume the query
abort signal instead of finishing unnecessary offscreen fetches.

The app theme manager no longer owns an independent 60-second interval. It uses
the minute-boundary clock primitive, stops its timeout on document or page hide,
and synchronizes immediately before scheduling one aligned timeout on resume.
The controls tooltip's 50 ms phase interval is separately gated by document
visibility and aggregate scene activity. The sunflower HUD target lookup replaces
500 ms polling with a mutation observer that disconnects while hidden or
inactive, disconnects once the target is found, and refreshes when activity
returns.

Generated-plant batches do not enqueue missing render-data work until their own
scene is active. When suspension removes the last subscriber, queued tasks are
removed and the single in-flight execution receives an abort signal; worker
execution responds by terminating the active worker and rejecting the pending
request. Shader prewarm is start-gated by the same per-scene visibility, and
focused generated-plant retry now uses a scheduler deadline. A prewarm
`AbortSignal` cannot preempt a Three.js/WebGL `compileAsync` call that has
already reached the browser/GPU; it cancels that scene's subscription and
prevents new hidden starts, but that shared compile may still finish and remain
available in the renderer cache.

Ambient sound is also per-scene: each inactive scene stops its own time/weather
loops, then reselects the correct mix when it resumes. This avoids using the
aggregate gate for audio, which would otherwise let one visible Canvas keep an
offscreen Canvas's loops alive.

Public preview capture disables continuous lease acquisition explicitly through
`continuousRenderLeasesEnabled={false}`. It does not overload
`fixedTimeSeconds` as a capture signal: fixed time remains the deterministic
visual clock, while the separate manual `frameloop="never"` policy leaves the
capture probe in control of its root-local advance/readback sequence.

Semantic render work sleeps on the same due-time timeout queue as deadlines and
fixed steps. When its target is due, the scheduler invalidates once and R3F
aligns the actual draw to the browser's next animation frame. `loopActive`
therefore reports active visible render ownership independently of callback
kind. A bounded startup calibration may report `pendingCallbackKind=frame` for
seven valid display samples, with a hard limit of 12 attempts or 750 ms. After
that calibration, steady render ownership reports `pendingCallbackKind=timeout`
with the earliest absolute due timestamp; `none` has neither. Scheduled-callback
and wakeup counters cover both bounded calibration frames and scheduler
timeouts, while R3F frame callbacks remain a separate receipt count.
Display-interval telemetry remains observational and never steers scheduling.
Handled wakeups are additionally partitioned into productive, causally retained
timeout-reconciliation, one bounded pending-frame-receipt reconciliation per
still-outstanding owned-invalidation generation, and unexpected no-work
counters. Their exact sum must equal `wakeupCount`. The boundary
`awaitingFrameReceipt` state proves whether the first such reconciliation in a
window belongs to an invalidation issued before that window.
Once a generation's cadence probe has been consumed, changing the cadence or
render-owner set cannot re-arm it. The original bounded missing-receipt retry
remains scheduled, and a timely receipt resumes ordinary rendering. Regression
coverage includes 60-to-30 FPS transitions and fourteen-to-seven owner changes
with coalesced root requests; no unexpected-wakeup allowance is introduced.
`postCalibrationFrameWakeupCount` separately exposes any scheduler RAF polling
after the bounded calibration has completed.

Cross-tier owner profiles integrate how long the scheduler actually advertises
30 FPS ambient and 60 FPS interaction targets. The canonical cross-tier scalar
observation path reads only `targetFramesPerSecond` and `activeLeaseCount` from
a compact frequent snapshot. It does not sort owners, build lease summaries, or
copy the complete telemetry object on every browser frame. That semantic window
hard-gates target extrema, lease stability, and observation coverage. The
profiler then repeats the same steady or closed camera-motion workload in a
separate window that reads full scheduler state only at its endpoints. The
semantic and control endpoints must preserve the same exact render-lease owners,
rates, and counts. Rendered-frame delivery and R3F receipts are gated together
from the control window, so they describe the same observer-free work as the
CPU, GPU, frame, render-work, and long-task regression metrics. Those metrics
come from this `separate-observer-free-window-v1` control, while the paired
semantic evidence is marked `separate-semantic-raf-window-v1`. Both markers and
the observed RAF count are mandatory comparison inputs. A forced collection
after the semantic window and before the control removes observer-only
allocation residue; the control's endpoint heap and CPU still reflect its own
natural collection behavior. Runtime-owner acceptance intentionally takes full
RAF snapshots because it must inspect lease summaries; that richer diagnostic
path remains outside the scalar optimization. Each target rate must deliver
within its bounded frame budget, so declared lease rates alone cannot satisfy
the cadence gate. The rate is the one the scheduler owes at that moment: the
highest lease, or 60 FPS while a frame asked for on its own is pending, such as
a wheel tick or a model fading to another detail level. The ratio only uses the
time between two frames of a stretch with one rate, because a change of rate
draws a frame at once. The motion rests for the last 1.2 s of the 5 s sample.
Without a rest the fades leave the 30 FPS owners no undisturbed time, and a
scene that never stops asking for frames fails the 500 ms exposure minimum.
`requestedFramesByReason` in the JSON says who asked for frames. An owner cannot
get more frames than the browser has display ticks: Chromium 151 on macOS offers
about 77 a second whatever the scene costs, but in some samples only 45 to 59,
mostly of scenes that draw more than 32 frames a second.
The expected frames are therefore never more than `pacedTicks`, the ticks in the
same time. That holds only while the page's own work, `pageWorkMsPerFrame`,
leaves room for the rate. A page that holds up its own ticks still fails.

The canonical cross-tier regression matrix has a different input contract: its
wheel and rotation-key actions are discrete requests over a persistent 30 FPS
ambient owner set. It observes the scalar target on every RAF and hard-gates
28–32 rendered FPS; sustained held-input 60 FPS remains the responsibility of
the runtime-owner profiles above.
Camera transforms applied inside `useFrame` are submitted by that same frame,
so they do not request another urgent render. Animation and held keyboard pan
retain their interaction lease, while wheel, drag, and immediate focus/restore
updates outside a frame still request a render.

Full profiler telemetry remains pull-based and coherent. A consumer that reads
the full object, including a `structuredClone` burst, receives one exact full
scheduler snapshot for that synchronous read window; owner arrays, counters,
pending-callback state, and lease summaries are never reconstructed from
separately sampled hot scalars. The full snapshot supersedes the compact view
for the remainder of that read burst, and both caches reset together afterward.
Normal frames and scheduler wakeups therefore do not push or deep-copy full
telemetry merely because the profiling fixture is enabled, while exact endpoint
and lifecycle assertions still observe a coherent state.

Current release evidence, 2026-09-15: clean integration
`1bd0d82bd30c400556b5ff68621ba756afa944b0` against clean main
`fd41eb9c175162f531b918ea007412a19db63b0c` passes the strict independent 2x2
contract-v6 matrix: 344/344 comparisons, 42/42 invariants, zero input errors,
reproduced regressions, unresolved replications, or cadence-confounded
comparisons. All 78 candidate producer runs and 23 standalone acceptance runs
pass. Eight screening signals and 108 protocol-skipped metrics remain visible.
See the [integration acceptance ledger](./game-fauna-gpu-investigation.md#integration-acceptance-2026-09-15)
for exact provenance, the retained invalid old-validator attempt, raw evidence
location, comparison hash, and limitations. Thresholds, scene content, and
quality settings are unchanged. The historical entries below remain evidence
about their original subjects.

Historical release evidence status, 2026-09-08:

- `4800-release-v6/acceptance` passes all 23 runs: static idle, live lifecycle,
  cross-policy semantic owners, and the matched ambient-building pair. Both
  clean production subject and harness are
  `9884d89ca3254bdaa2f2f6727182af7cbee6cd15`; Chromium 149.0.7827.55 uses ANGLE
  Metal on macOS arm64 with Node 24.15.0, 5-second warmup/sample windows, and
  a command-scoped `caffeinate -du` display assertion. Camera delivery across
  all 15 owner runs is 0.9360–0.9933 against the unchanged 0.85 minimum.
  Building browser-rAF p95 is 26.2/26.2 ms, rendered delivery 29.9/30.1 FPS,
  draws 100/100, triangles 5,016/5,016, and GPU p95 2.48/2.53 ms. Raw reports,
  screenshots, and `verification-notes.md` are retained outside test scratch.
  This is local headless acceptance, not physical-device thermal clearance.
  Owner fixtures use a 1,280 × 720 CSS viewport and report device DPR 2;
  existing quality caps produce the backing sizes below. The first raw run
  for each policy is shown for traceability, not as a cross-policy speed ranking.
  Whole-window FPS mixes 30 FPS ambient and 60 FPS camera ownership; the
  separate camera-delivery ratios above are measured only during 60 FPS ownership.

  | Policy | Backing canvas | Effective DPR | Rendered FPS | Draws/render | Triangles/render | Long tasks |
  | --- | --- | --- | --- | --- | --- | --- |
  | Low | 1,280 × 720 | 1 | 46.5 | 212.1 | 46,068 | 0 |
  | Medium | 1,920 × 1,080 | 1.5 | 45.5 | 205.8 | 51,590 | 0 |
  | High | 2,560 × 1,440 | 2 | 46.3 | 218.6 | 48,485 | 0 |
  | Automatic-standard (Medium) | 1,920 × 1,080 | 1.5 | 46.9 | 202.6 | 50,815 | 0 |
  | Automatic-constrained | 1,280 × 720 | 1 | 46.0 | 216.4 | 45,046 | 0 |

- `4778-release-v6/acceptance-awake` completed 22/23 on 2026-09-02. Its Low
  camera ratio was 0.8475116293888981, below 0.85; it remains a failed bundle,
  not a rounded pass. The earlier retained `acceptance` and
  `acceptance-confirmation` bundles passed 19/21 and 17/21 respectively on
  2026-09-02; neither is release evidence. Camera-owner failures coincided with
  approximately 46–54 native browser callbacks per second during 60 FPS ownership.
  Two live-lifecycle failures also counted a productive frame before asynchronous
  offscreen observer delivery; all post-suspension residual work was exactly zero.
  Those failures remain retained, not overwritten by passing reruns.
- The separate `owner-display-awake-control` passed all 15 original owner runs
  with the same clean runtime, frozen harness, browser flags, and unchanged 0.85
  minimum delivery ratio. A command-scoped `caffeinate -du` assertion held the
  macOS display awake; the prior diagnostic reported `Display Asleep: Yes`.
  Delivered 60 FPS ratios were 0.9448–0.9939. The raw report and
  `environment-control.json` retain that condition. This supports explicitly
  recording display state for native-cadence checks, but does not establish
  display sleep as the sole cause or substitute for the complete acceptance
  bundle. No browser frame-rate flags, quality policy, or threshold changed.
- `4778-release-v6/building-ambient` retains the initial focused two-run control:
  both scenes preserve one stable 30 FPS owner set, but the empty-shell relative
  native-rAF p95 gate failed (17.3 ms baseline versus 26.3 ms shell). Rendered
  delivery was 30.0/30.1 FPS, draws 100/100, triangles 5,016/5,016 per frame,
  and GPU p95 2.49/2.50 ms. This is not a passing control. The new complete
  acceptance bundle above passes that same pair in one warmed browser process;
  all timing thresholds remain unchanged.
- The earlier `4775-controlled-v5-final` readout remains diagnostic history;
  its raw scratch artifacts were removed by the test runner. That clean matrix was structurally
  valid; 312 of 314 comparisons and all 42 invariants passed, along with its
  meaningful work, GPU, and memory gates. Its host/double-RAF cold Canvas timing
  and dynamic-butterfly endpoint geometry mismatches are profiler/fixture
  artifacts, so the matrix is not release evidence.
- `.game-profile-results/4800-release-v6/baseline-1`, `baseline-2`, `candidate-1`, and
  `candidate-2` must be independent captures collected by the same exact clean
  contract-v6 profiler harness. The origin/main pair uses the exact
  `legacy-heartbeat-v1` baseline contract; its superseded scheduler checks may
  fail only as described above. The candidate pair captures the same clean
  candidate subject and the same 39 canonical runs under `canonical-v1`.
  `comparison` is the required fail-closed symmetric 2x2 result; “independent”
  means separate profiler executions and reports, not different harness commits.
  The first v6 candidate pair was rejected for one unexpected garden-switch
  wakeup and its raw scratch artifacts were subsequently removed. The
  replacement matrix uses frozen harness `f653a380ecb605654920ed24d86892225fdd10f2`,
  clean baseline `8b10710a0958e14d15dcebf9a18969ba969039d9`, and corrected runtime
  `aa48e2075ca65d083fd5a2fd083e3841e08732f9`. Both replacement candidate captures
  pass all 39 producer runs and canonical input validation; every garden-switch
  arrival has zero unexpected no-work wakeups. All 140 retained candidate files
  remained byte-identical across the 43-case WebGL suite and repeated focused
  tests. These reports remain under `4778-release-v6`, but do not establish
  performance for the subsequent context-loss recovery fix. Fresh baseline and
  candidate pairs under `4800-release-v6` must use the same frozen
  `f653a380ecb605654920ed24d86892225fdd10f2` harness, current-main baseline
  `4b0ebfbc6c052909fe8ecf0e2594930d82f176c2`, and new candidate
  `9884d89ca3254bdaa2f2f6727182af7cbee6cd15`. Both new independent candidate
  captures pass 39/39 runs. Both baseline captures are comparable and fail only
  the five explicitly permitted legacy scheduler checks across their 30
  cross-tier runs; their other nine runs pass. Both comparison subjects contain
  the same context-loss recovery correction.
- The completed `4800-release-v6/comparison` strict symmetric 2x2 result is
  **REGRESSION**, not diagnostic: 343/344 comparisons and 42/42 invariants pass,
  with zero input validation errors and zero unresolved replications. Issue
  [#4802](https://github.com/gredice/gredice/issues/4802) blocks PR #4777.
  `game-garden-switch-high-fauna-single-context-desktop`,
  `arrival-4-fauna-heavy`, GPU p95 reproduces above the unchanged 15% / 3 ms
  allowance in all four pairings:

  | Capture | Median GPU p95 |
  | --- | --- |
  | baseline-1 | 19.70 ms |
  | baseline-2 | 19.04 ms |
  | candidate-1 | 23.91 ms |
  | candidate-2 | 30.18 ms |

  This is a 21.37–58.51% increase. The earlier arrival-2 screening signal does
  not reproduce across all four pairings; it remains visible in the report,
  not a confirmed regression. Candidate submission, semantic-delivery, resource,
  and scheduler invariants pass but cannot override the GPU failure. Queries
  are complete, valid, and non-disjoint; the failing short transition windows
  include the existing microtask-ended timer boundary. A causal explanation is
  not yet established. Do not relabel the failure as a cadence or measurement
  artifact without controlled evidence, change thresholds, or repeat unchanged
  release captures until green. Producer, standalone acceptance, and CI passes
  do not substitute for the failed comparison. Its SHA-256 is
  `e4b3b8731919f2715097743fde9ec0616429396fd7cc4c51f3b75c5e445e2c13`.
- Context-loss recovery #4800 merged separately in PR #4801 as
  `4b0ebfbc6c052909fe8ecf0e2594930d82f176c2` on 2026-09-08, after its own required
  CI run `34214459200` passed; its Outlet lifecycle route passed on the first
  attempt. Remote PR MERGED and issue CLOSED/COMPLETED states were read back.
  Native browser
  instrumentation reproduced the missing Outlet fallback: the SceneTime
  visibility listener refreshes the Canvas imperative ref during dispatch,
  removing the ordinary recovery listener before it runs. Capture-phase
  reporting fixes the event ordering without changing frame cadence. The
  unchanged production reload/open-drawer/context-loss route then passed 3/3
  local repetitions without retries and integration CI on its first attempt.
  Integration head `9884d89ca` also passes all 1,962 game units, game/garden/www
  typechecks, its clean production build, and required CI run `34213541744`.
  The broader optimization PR remains unmerged because its release comparison
  reproduces the GPU regression tracked by #4802.
- A producer report's budget/comparability status is not release clearance.
  Garden-switch producer acceptance covers the shared scenario contract; the
  release comparator additionally checks canonical scheduler invariants while
  allowing only explicitly selected legacy-baseline omissions.
- Garden-switch comparison uses a full-length initial control and hard-gates
  GPU p95, semantic target delivery, scheduler callback conservation and exact
  causal wakeup classification, zero unexpected no-work wakeups, zero
  post-calibration scheduler RAF polling, per-render submissions, and
  fixed-control total submissions. Arrivals 1–3 retain first-use resource
  diagnostics; arrivals 4–7 and the page-lifetime resource peak are hard gates.
  Every per-arrival occupancy window and the wall-time-weighted aggregate stay
  visible as diagnostics; no sample is discarded and no threshold is widened.
- For the legacy-heartbeat-to-canonical lifecycle migration, every raw
  candidate active and context-restored sample must prove the 30 FPS boundary,
  p95 ≤ 33.3 ms, and 28–32 rendered FPS. Baseline-relative p95/FPS remains
  diagnostic; canonical-to-canonical lifecycle comparison remains relative.
- Cross-tier steady and camera-motion GPU p95 are compared directly only under
  the profiler-owned 30 Hz application/runtime RAF introduced by contract v4
  and retained by contract v6. Every raw sample must prove that control
  independently while profiler timing remains on native browser RAF.
  Contract-v3 cadence-confounded artifacts are historical diagnostics and
  cannot satisfy this release gate.
- Cross-tier cold milestones must use the document-start, DPR-aware witness;
  host/double-RAF timing remains diagnostic only. Every fresh resource snapshot
  must prove a stable endpoint census and cumulative grounding-shadow exposure.
  Geometry may pair only within shared exposure strata with the unchanged
  one-count allowance; shaders and textures retain all fresh snapshots. Low may
  declare an explicit empty exposure, while no shared stratum is invalid.
- These local ARM64 macOS headless-Chromium/ANGLE-Metal artifacts cover the
  deterministic harness only. Synthetic `document.hidden` is not a real
  background tab. Timer-query occupancy is not a physical power or thermal
  measurement, and the bundle does not prove physical-device thermal, touch,
  memory-pressure, deployed, or production-traffic behavior. Thermal or power
  clearance requires the separate real-device soak evidence described below.
- Whatever follows the player's hand owns 60 FPS on every tier: the camera
  (`camera-interaction`), a held block (`block-interaction`), its landing
  (`block-landing`) and the widen handle (`block-expand-handle`). The garden
  avatar does so only in its own first and third person views. In the overview
  it walks at the ambient rate, like the animals, and so do the inspection
  farmer and visitors' avatars. Before 2026-12-23 every garden with an avatar
  rendered 60 frames per second for as long as it was open, and blocks were
  dragged at 30 in all the others.

Expected impact: high across every quality tier, especially for static,
backgrounded, and partially visible gardens, without reducing visual fidelity.

### 4. Snow overlays are still mounted and animated per instance

`EntityInstancesBlock` instances the base block meshes, but maps snow overlays
as separate `SnowOverlay` meshes. `SnowOverlay` creates overlay geometry/material
and registers a per-overlay frame callback to damp a uniform. Raised-bed mulch
also mounts snow overlays.

Current status: overlays are no longer mounted below tier-specific coverage
thresholds, and snow overlay meshes no longer receive shadows. Low quality uses a
high coverage threshold so ordinary mobile scenes avoid overlay geometry until
the visual snow effect is meaningful.

Recommended work:

- Keep validating snow overlay thresholds against real winter scenes.
- Batch or instance overlays by source geometry and snow preset.
- Share materials per overlay group where possible.
- Update snow amount through one shared material group updater or only when
  coverage changes.

Expected impact: high for normal gardens with many blocks; low in scenes where
snow is disabled and overlays are absent.

### 5. Weather particles are CPU-updated every frame

Status (2026-11-24): resolved. Rain and snow animate in the vertex shader
from seeded instance attributes, counts follow the tier and the view's pixel
area, and each layer releases its render lease when nothing moves. The text
below is the original finding.

Rain loops over up to 2,000 drops and repeatedly reads/decomposes/writes instance
matrices. Snow can mount `snowParticles * 5000` flakes and updates each particle
on the CPU every frame. That pattern is particularly expensive on low-end mobile
CPUs.

Recommended work:

- Move rain/snow animation to the vertex shader with instanced attributes for
  seed, spawn position, speed, drift, and lifetime.
- Cap counts by quality tier and viewport area.
- Use a 2D/mobile overlay fallback for low tier.
- Pause weather when the scene is hidden, offscreen, or used as a non-interactive
  preview.

Expected impact: high in rain/snow; neutral in clear weather.

### 6. Ground sprites and plants need tighter batching and LOD

`SpriteAtlasBillboard` registers a `useFrame` callback per sprite and still runs
for static sprites to reset rotation. The plant debug route also submitted far
more draw calls and triangles than the home scene.

Current status: sprite billboards now split static and animated mesh components,
so calm/static sprites do not register a per-frame callback. Dense ground
decorations are batched into atlas/material instanced planes with shader-driven
wind motion. They remain quality-gated: low disables them, medium renders
reduced density, high keeps full density, and far zoom skips them.

Recommended work:

- Add distance/viewport culling for decoration batches in larger gardens.
- Keep hiding small decoration sprites by quality tier, distance, and zoom.
- Keep `deferDetails` enabled on `apps/garden/app/page.tsx`, and add quality-
  aware LOD so dense plant/detail work does not all mount after the short delay.

Expected impact: medium in mock scenes, high in dense gardens and plant-heavy
views.

### 7. Startup and profiling noise need their own budget

The controlled Playwright run exposed severe dev startup stalls. Some of that is
expected in `next dev`, but it can hide real scene regressions. Runtime warnings
also showed auth 401s, missing dialog descriptions, and a `THREE.Clock`
deprecation in the plant route.

Recommended work:

- Profile production builds on devices before final decisions.
- Keep extending the repeatable profiling route so it bypasses app-level auth and
  analytics noise while still rendering realistic garden data.
- Guard verbose logs in game runtime paths.
- Keep startup metrics separate from steady frame metrics.

Expected impact: high for measurement clarity; variable for production frame
time.

## Recommended implementation order

1. Clean up profiling noise: make the production profile the primary gate,
  suppress or isolate unrelated auth/analytics requests on debug routes, and
  keep dev-headless frame timing separate from render-work deltas.
2. Continue batching detail layers: snow overlays and ground decorations are now
  gated by coverage, zoom, and quality; ground decorations are batched by atlas
  page with per-instance sprite UVs, so the next win is active overlay and
  plant/detail LOD batching.
3. Replace CPU weather particle loops with shader-driven animation or a mobile
   overlay fallback.
4. Tighten plant/detail LOD. `deferDetails` is now enabled on the main garden
  route, but dense plant/detail work still needs quality-aware LOD.
5. Batch remaining plant/detail billboards; ground atlas sprites now share
   atlas-page instanced batches.
6. Evaluate `frameloop="demand"` or adaptive frame-loop modes after optional
   continuous effects are controlled.
7. Add adaptive quality fallback after sustained slow frames.

## Measurement plan

Use the same matrix before and after each optimization:

- Production build, not only `next dev`.
- Mock garden route, one realistic signed-in garden, and a synthetic dense garden
  with many blocks/raised beds/plants.
- Desktop integrated GPU, low-end laptop, mid-tier iPhone/Android, and high-DPR
  desktop display.
- Clear weather, heavy rain, snow particles, and winter snow accumulation.
- Startup sample and steady sample as separate numbers.
- Metrics: FPS, p95/p99 frame time, max frame spike, long tasks, draw calls,
  triangles, canvas backing resolution, DPR, shadow map size, JS heap, weather
  particle counts, active snow overlays, and WebGL errors/context loss.

Target budget for smooth mobile interaction: p95 below 16.7 ms for 60 FPS, or
below 33.3 ms for an acceptable 30 FPS fallback during heavy weather or large
gardens.

## Weather QA matrix and performance budget (GRE-306)

Use this matrix for weather sign-off so we validate realistic overlaps instead
of isolated effects. Run each preset in **day**, **twilight**, and **night**,
on both desktop and mobile viewport presets.

### Preset definitions (debug path)

Preferred local path: open a garden scene with the in-game debug panel and
enable weather override controls.

- Toggle **Override weather**.
- Set cloudy/rain/snow/fog sliders and wind values for the target preset.
- Use the time controls to force day/twilight/night snapshots.

If the panel is not available in your environment, use
`/debug/profile/game` modes (`baseline`, `rain`, `snow`) plus temporary local
debug values in `GameScene` props as a fallback.

### Required QA presets

| Preset | Weather control target | Extra checks |
| --- | --- | --- |
| Clear | cloudy 0, rain 0, snow 0, fog 0, wind 0-2 | HUD icons/text legible in full sun and night contrast |
| Cloudy | cloudy 0.6-0.9, rain 0, snow 0, fog 0-0.1 | Cloud coverage does not flatten scene readability |
| Foggy | fog 0.5-0.9, cloudy 0.2-0.7 | Near/far depth remains readable and clickable |
| Light rain | rain 0.2-0.4, cloudy 0.4-0.8, wind 2-6 | Rain sound level and mute behavior are correct |
| Heavy rain | rain 0.8-1.0, cloudy 0.8-1.0, wind 6-14 | No input lag spikes; overlays do not hide interactables |
| Snow | snow 0.4-0.8, cloudy 0.5-0.9, wind 2-8 | Snow particles and audio remain balanced |
| Accumulated snow | snow 0.6-1.0 + snow accumulation maxed | Block/entity overlays align with geometry |
| Windy | wind 12-25, rain/snow 0-0.2 | Wind-driven motion and sound stay synchronized |
| Thunderstorm | rain 0.8-1.0, cloudy 0.9-1.0, wind 10-20 + thunder/lightning | Flash + thunder are noticeable but not overwhelming |
| Autumn leaves | windy + autumn season/leaves enabled | Leaf particles + accumulation keep scene readable |

### Cross-cut checks per preset

- Interaction: no state makes the garden blank, unclickable, or touch-blocked.
- HUD: weather HUD remains readable in day/twilight/night on desktop and mobile.
- Audio: mute, volume sliders, and weather-disable settings are respected.
- Accessibility: reduced-motion mode lowers or simplifies weather motion.
- Fallback behavior: disabling weather visualization removes weather FX without
  breaking non-weather gameplay.

### Performance budget for heavy weather sign-off

Treat these as release gates for heavy-rain/heavy-snow/windy/autumn scenarios
on a full garden:

- **Desktop target:** p95 frame time <= 16.7 ms (about 60 FPS).
- **Mobile target:** p95 frame time <= 33.3 ms (about 30 FPS minimum fallback).
- **Stability target:** no sustained interaction stalls > 500 ms during active
  weather and overlay updates.

Measure via `apps/garden/scripts/profile-game-scene.mjs` profiles plus manual
device checks for touch/HUD/audio quality. If any preset fails, file a focused
follow-up ticket with reproduction details instead of broadening this pass.
