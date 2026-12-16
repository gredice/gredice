# Seasonal scene debugging

The [Autumn 2026 art brief](autumn-art-direction-2026.md) defines collection
palettes, footprints, small-garden targets and the early/mid/late lighting review.
Its launch decision retains these seasonal curves and uses new decorative props
for immediate identity.

All seasonal presentation reads `seasonState` from the game store. Lighting,
seasonal effects and debug controls share `freezeTime`; no seasonal component
should create its own current date. Debug date changes also affect plant growth
visuals and suggestions, but never write garden or crop data.

The Debug HUD Time section provides a full-year slider, season starts and
mid/late autumn jumps. Reset time restores the live clock. Calendar changes
preserve clock time, while the sun position naturally changes with the date.

Debug routes accept a strict `date=YYYY-MM-DD` parameter:

- `/debug/profile/game?mode=autumn&date=2024-10-22&fixedTimeSeconds=12&debugHud=1&hud=1`
- `/debug/sandbox?date=2024-11-21`
- `/debug/entities?date=2024-11-21`
- `/debug/entities/Tree?date=2024-10-22`

Malformed dates and impossible calendar days retain the route's default time
(live for sandbox routes, the mode's frozen date for profiles). Profile dates
preserve the selected mode's clock time. These query parameters are read only by
debug routes. `fixedTimeSeconds` controls animation time independently of date.

Import `getSeasonDebugDates` from `@gredice/game/seasonal-debug` for fixture and
story dates: `spring`, `summer`, `earlyAutumn`, `midAutumn`, `lateAutumn`, `winter`.
The default capture year is 2024; callers may supply another year. Each call
returns fresh local-noon dates derived from the shared seasonal milestones.
Calendar and clock parts cross the server/client boundary without a timezone,
then become a browser-local Date. Capture reports record the resolved ISO instant
and browser timezone in their comparison signature; different dates or zones are
incompatible. Use a fixed browser timezone when comparing captures across machines.

Run the HUD browser checks with
`pnpm --filter garden exec playwright test --config playwright.season.config.ts`.

## Localized morning mist

`MorningMist` extends distance fog with small ground-hugging patches on exposed
flat grass, swamp ground and standard/swamp water. It reads Environment's actual
blended fog, precipitation and wind plus the shared normalized solar time. There
is no autumn-only or calendar-based fog inference. Density rises from dawn to
sunrise, falls away by solar time 0.48, and disappears with strong wind, heavy
rain or snow. Changes fade with a 0.5-second time constant; the shared animation
clock drives slow seeded wisps without per-frame React updates.

A conservative footprint/overhang mask keeps raised beds, crops and props clear.
Sand paths, slopes, covered tiles and pickup targets are excluded; active drags
suppress the layer. Water uses the existing vertical-range helper, including
shaped-terrain fills. Each patch stays inside its own tile, 0.09 units above the
surface, with a radius at most 0.44 and fragment alpha at most 0.12. It tests depth,
writes no depth or shadows, and has no raycast targets. Distance fog still applies.

Low/auto-constrained quality and reduced motion disable mist. Medium/high/custom
cap it at 16/32/24 two-triangle patches in one instanced draw, with no texture,
render target or full-screen pass. Weather disablement and hidden/offscreen
scenes stop it immediately. Steady live mist acquires a 20 frames/second lease through the shared scheduler;
transitions request frames until settled. Frozen mist applies the exact target density
on its first frame and holds no animation lease. Resource
and preference subscriptions clean up on unmount. It adds no audio; existing
ambient audio preferences continue to apply independently.

Validation:

- `pnpm --filter @gredice/game exec tsx --import ./scripts/register-test-assets.mjs --test src/scene/morningMistState.unit.ts`
- `pnpm --filter garden exec playwright test --config playwright.season.config.ts tests/morning-mist.spec.tsx --workers=1`
- `GAME_PROFILE_SCENARIO_SET=morning-mist GAME_PROFILE_FAIL_ON_BUDGET=1 pnpm --filter garden profile:game`

The browser fixture includes water, a path, props and the existing autumn and
rain layers. It checks repeatability, weather/time transitions, low/high quality,
reduced motion, dragging, offscreen/hidden suspension, disposal and incremental
draw/triangle cost. The production profile uses the dense autumn scene at
October 22, 08:00, on low/medium/high quality. `morningMistCount` and
`morningMistCapacity` report the active allocation. For manual inspection use
`/debug/profile/game?mode=mist&profile=dense-autumn&date=2024-10-22&quality=high&hud=1&controls=1`.

## Deciduous canopy

`autumnState` is resolved alongside the shared season state at every scene-clock
write. It exposes foliage colour, retention, shedding and settled-leaf curves.
Winter keeps the brown/low-retention endpoint; spring gradually regrows foliage.
`Tree` and `Bush` opt into the colour curve. Yellowing starts on **August 22** and
progresses from the crown downwards, with lower foliage staying green longer.
Both the canopy and its sprigs receive vertex colours using the full canopy's
local height range, including in the instanced renderer. The palette retains
stable block-ID variation. The astronomical season labels, leaf retention,
shedding and settled-leaf timing are unchanged. Cached GLTF geometry/materials,
trunk, palms, crops and grass materials stay unchanged. Weather visualization
disablement restores the base canopy. Frozen seasonal stories and WebGL captures
cover summer, early/mid/late autumn, winter, cloudy/twilight light and snow.
The bush retains its original palette texture: seasonal vertex colours compensate
for the green swatch, so the core can turn gold/brown while summer and disabled
weather preserve its original appearance. Both individual previews and garden
batches colour the core and sprigs using the core's local height range.

`AutumnShrub` explicitly opts into the same shared colour/retention state with
its own gold/russet palette and full, thinning, sparse and bare geometry stages.
It becomes bare at retention ≤0.1; spring buds and regrowth use fresh green.
Per-instance materials leave cached GLTF materials and the existing `Bush`
unchanged. Per-entity or global weather disablement restores full green foliage
and suppresses that shrub's rain/snow overlays. Shrub stage changes invalidate
cached shadows alongside trees. It does not register as a source for falling
leaves, settled leaves, gusts or rustle; those ambient systems remain tree-only.
See the [shrub review and release record](autumn-shrub-2026.md).

## Canopy retention

`Tree.blend` retains its original summer mesh and adds named thinning/sparse
canopies and an exposed branch mesh. Since the party-toy restyle,
`assets/scripts/generate-party-core.py` builds them (`TREE_AUTUMN_STAGES`,
`TREE_LIMBS`, and for the bush `BUSH_AUTUMN_STAGES`, `BUSH_TWIGS`);
`assets/create-tree-autumn-variants.py` and `create-bush-autumn-variants.py`
only reproduce the retired low-poly shapes. Export with the normal asset
pipeline (a focused export may use
`assets/export-game-assets.py -- --asset Tree`), followed by
`pnpm generate:models-types`. The manifest version invalidates the GLB URL cache.

The sparse tree is one remnant dome on top of the limbs that every limb tip
ends inside, with the fork bare below it. The sparse bush is one leaf cushion
held up on its two -y twigs, beside the two bare +y twigs. Until 2026-12-01
the tree clump sat between the limbs and the bush leaves lay on the ground;
`scene/autumnCanopy.unit.ts` checks both placements against the exported GLBs.

Each tree selects one canopy with a bounded ID-seeded retention offset. Sprigs
belonging to the original full canopy disappear with that canopy; the same selected
geometry receives snow. Seasonal stage changes also invalidate cached shadows.

The round `Tree` also has a runtime bare stage (no re-export; Tree.glb is
unchanged). `getAutumnTreeCanopyStage` returns `bare` when leaf retention is
at or below `autumnBareRetention` (0.1) plus a per-tree offset of up to
±0.015 (`autumnBareRetentionSpread`, seeded like the other stage offsets, so
the lowest threshold of 0.085 stays above the 0.08 winter floor). Trees
therefore lose their crowns between about 30 November and 5 December and
regrow them between about 23 and 27 March. A bare tree draws only its trunk
and `Tree_AutumnBranches` (named `Autumn:Branches:<id>` on the single-entity
path), and the crown batches skip it. Snow on the branches of thinning,
sparse and bare trees is a `snowPresets.treeBranches` overlay. Its up range
is converted for the tree's scale (`entities/treeEntityScale.ts`, 0.125 ×
0.5) by `overlaySlopeRangeForScale`, because the overlay measures slopes
through the model matrix without the inverse transpose. The late-autumn
thinning and sparse stages are unchanged (25 November is still sparse). The
crown comes back as the sparse stage and is fresh green from its first day
(`resolveTreeFoliageColorProgress`, as on the seasonal maple and the autumn
shrub). The canopy shadow key reads `tree:bare`. A bare tree's static
contact keeps only its trunk blob: the crown pool uses
`staticContactShadowFoliageScale.bare` (0), through the `tree` foliage kind
in `staticContactShadowProfiles.ts`.

Blender 5.1.2 export counts: full tree 1,170 triangles (124 trunk, 80 canopy,
966 sprigs), thinning 284 (124 trunk, 80 canopy, 80 branches), sparse 244
(124 trunk, 40 canopy, 80 branches). All stages use three opaque meshes plus
the optional snow pass; no transparent duplicate canopy is mounted.

`Bush.blend` follows the same retention stages with named thinning/sparse clusters
and low woody branches. Reproduce them with `assets/create-bush-autumn-variants.py`,
export with `assets/export-game-assets.py -- --asset Bush`, update the manifest
version to the exported GLB's SHA-256 prefix, then run `pnpm generate:models-types`.
The original summer core and sprigs remain intact (321 triangles); thinning uses
160 triangles and sparse uses 120, including branches. Snow follows the selected
foliage; spring restores the full bush. Bush stage changes invalidate shadows too.

## Falling leaves

A scene-local registry receives mounted deciduous tree and bush anchors, including
batches. Bush leaves start at the half-tile canopy height and shrink at the bush's
base; tree emission keeps its existing height. Both contribute to nearby ground
and prop accumulation, gusts and rustle through the shared registry.
The ambient pool is separate from interaction particles and uses
closed-form seeded trajectories on the shared animation clock. Wind is clamped
to the existing 0–3 weather scale. Leaves drift, flutter and shrink at ground
contact; no particle landing is persisted. Camera-frustum culling works with the
orthographic garden camera, and scene visibility suspends the animation lease.

Active-leaf caps: low 24, auto-constrained 40, medium 80, high 160, custom 120.
At most eight leaves are sampled per tree or bush, with intensity-dependent occupancy.
The mesh and its geometry/material are disposed on unmount. Profile metadata
exposes `autumnLeafCount` and `autumnLeafCapacity`.

`GAME_PROFILE_SCENARIO_SET=autumn pnpm --filter garden profile:game` profiles the
dense autumn-surface garden in wind at the shared late-autumn fixture date on low/medium/high.
Use `fixedTimeSeconds` in a debug link for reproducible still captures; omit it
when measuring animation cost.

## Settled ground leaves

Exposed grass, sand and swamp terrain reuse the ground-decoration surface and
slope contract. Water, mulch, raised-bed covers and higher terrain blocks suppress
covered surfaces. Density combines the shared settled-leaf curve with deciduous
trees within four tiles and a wind bias bounded to 15%. Garden/block/year/tree IDs
seed an ordered candidate set; density changes reveal a prefix of that set. The
winter seed belongs to the preceding autumn.

Three small low-poly leaves form each cluster. The existing block-instance path
preserves rotation, stack height, drag previews and placement/drop animation.
Batches are grouped by slope and rotation variant, with no leaf raycasts. Rain
darkens the leaf material and lowers roughness; snow suppresses density quadratically.
Scene cluster caps are 48/96/256/512/384 for low/constrained/medium/high/custom
(12 triangles per cluster). `autumnGroundLeafClusters` is included in profile
metadata. Frozen low/high WebGL fixtures cover flat and rotated sloped terrain.

## Entity surface allowlist

`helpers/autumnLeafSurfaces.ts` is the explicit `AutumnLeafSurface` contract.
Anchors are authored in block-local world units after applying each model's
runtime scale/offset. The initial audit covers Stool seats, StoneMedium top
facets, both Raised_Bed U-segment rims, Fence central post caps (shared by
connected variants), and all six gift-box colours on the box top away from the
ribbon/bow. Top heights and stone facet gradients were checked against exported
GLB triangles. All settled leaves have the same size in world units. Broad
surfaces carry the three-leaf ground cluster. Bench slats, raised-bed rims and
wooden post caps each carry one leaf per anchor so the tips stay on the wood.

The global layer reuses block instances and the raised-bed footprint helper, so
quarter-turns, stack heights, drag previews and placement/drop animation keep the
same block identity. Authored anchor ordering is seeded by garden/block/year and
anchor ID. Summer, absent nearby trees, covered props and full snow produce no
leaves. Shared material wetness and raycast exclusion match the ground layer.
Entity placement caps are 24/48/96/160/128 for low/constrained/medium/high/custom.
A single leaf counts as one placement. Flat surfaces share one or two cluster
rotations and two single-leaf orientations. The two stone slopes add at most
four batches.
Profile metadata exposes `autumnEntityLeafClusters`.

### Part-local expansion and exported-geometry audit (#4921)

`autumnLeafSurfaces` remains block-local and keeps the original anchor IDs.
`autumnPartLeafSurfaces` is part-local: the key is the stable exported part ID,
and the anchor ID is stable within that part. A scene-local `AutumnPartsProvider`
registers the **rendered** mesh/group (not a GLTF cache node). One sorted
allocator applies the same 24/48/96/160/128 cap to both coordinate spaces.
Each part candidate declares `coordinateSpace: 'part-local'` and an
`eligibilityPolicy`; fixed exposed parts use `always`, while the box lid uses
`closed-and-settled`. Current eligibility and cover are checked separately.
The dynamic batch reads the rendered part's world matrix after scene spring
updates. It transforms each anchor with the full matrix, takes the part's
rotation for the leaf, then converts that pose to the batch's local space.
This keeps leaves attached to moving parts and preserves their size under
the bench's 0.52 root scale.

The audit below uses triangles from `apps/garden/public/assets/models`, with
manifest versions from `assets/game-assets.json` as of 2026-09-23. Coordinates
are `(x,y,z)` and the listed normal is in the anchor's local space. A 0.006
surface lift is added at render time. `autumnSurfaceGeometry.unit.ts` samples
every vertex of both cluster rotations or the specified single leaf against
the exported supporting face.

| Entity / GLB version | Exported mesh node; variant/state | Space, anchor, normal | Render transform; footprint and decision |
| --- | --- | --- | --- |
| WoodenBench `238606505a28` | `WoodenBench_SeatSlatFront/Center/Back`; all rotations, exposed | Part-local, each slat `x=±0.4, y=0.065, z=0`, up | Node translation `(0,0.71,±0.205 or 0)`, root scale `0.52`, stack/root spring, pickup/drop wrappers. Each of the six anchors holds one leaf angled 30° along the slat, clear of the end pins. Rails, braces, legs and pins excluded. |
| OutletDisplayTable `88f3aa524c7f` | `OutletDisplayTable_TopPlanks`; exposed, no displayed item at the corners | Part-local, `x=±0.27, y=0.67, z=±0.255`, up | Node transform, stack/root spring and pickup/drop wrappers. Four outer-plank anchors clear the seams, edge and center display area. `LowerShelf` is sheltered; frame excluded. |
| GardenBox `c007d6f4b671` | `GardenBox_Lid_HingeOrigin`; closed and settled only | Part-local, `x=-0.18 or 0.21, y=0.06, z=0.3`, up | Standalone rendered hinge group; instanced root rotation `+2` quarter turns then hinge `(0,0.6,-0.38)`. Two clusters fit the flat exterior panel, clear of raised strip/hinge/edges. Open, opening and closing lids, interior and body rim excluded. A hover/open request removes leaves immediately; the standalone closing spring's `onRest` restores the same IDs. |
| StoneLarge `StoneLarge.glb` (manifest unversioned; SHA-256 `b2de5f92d275`) | `Stone Large`; exposed top facet | Block-local `(-0.01,0.671,-0.05)`, up | Renderer scale `(0.263,0.426,0.291)`, block quarter-turn and stack. Both cluster rotations fit the rounded crown. Other stone heights/slopes are not reused. |
| FenceGate `ce707c4e9253` | `FenceGate_Posts`; fixed caps, all gate states | Part-local `x=±0.43, y=0.55, z=0`, up | Rendered posts mesh under root/placement spring. Each cap supports one leaf. The moving gate and narrow rails stay clear. |
| StoneFenceGate `1e715ef5972d` | `StoneFenceGate_Posts_Mesh`; fixed caps, all gate states | Part-local `x=±0.43, y=0.68, z=0`, up | Rendered posts mesh under root/placement spring. Two clusters fit the 0.32-wide caps; moving leaf excluded. |
| PolishedStoneFenceGate `6a06de6cfa10` | `PolishedStoneFenceGate_Posts`; fixed caps, all gate states | Part-local `x=±0.43, y=0.68, z=0`, up | Rendered posts mesh under root/placement spring. Two clusters fit the 0.28-wide caps; moving leaf excluded. |

| Reviewed exclusion | Reason |
| --- | --- |
| `StoneSmall.glb` and `DesertStoneSmall/Medium/Large.glb` (manifest unversioned) | Smaller or irregular sloped tops and desert crevice geometry need their own footprint/slope set; copying StoneLarge or StoneMedium coordinates would float or intersect. No anchors enabled. |
| Connected `Fence` (`dbd149ee3e7b`), `WhiteFence` (`6da3db488a19`), `StoneFence` (`e8bb66423669`), `PolishedStoneFence` (`2c5f40e1afc5`) extensions | Existing `Fence` central cap remains the single block-local owner. The resolved extension shapes add narrow rails/posts with topology-dependent ownership; none pass the current exposed whole-cluster review. No extension ID is registered, preventing duplicate central caps. |
| `WhiteFenceGate` (`7b2247eff49b`) and all moving gate leaves | White posts are too narrow for the three-leaf footprint. Moving leaves rotate at a separate hinge and have narrow tops; fixed-cap registrations on the other three families never attach to a moving leaf. |
| Bucket `651d759c9d56`, WateringCan `b187fe9dddcb` (the resized galvanised can, checked again 2026-12-12), ShovelSmall (unversioned), Composter `932e7624a5c1` | Bucket/watering-can openings, handles and shovel blade/shaft are occupied or too narrow; the can's half hood is a small dome with the carrying arch standing on it. Composter top has separate overlapping meshes and no verified exposed footprint. No generic tool/container fallback is used. There is no separate crate entity in the current runtime inventory. |
| MoonRainBarrel `7425319b60fc`, WaterWell `1f8ed0929e90`, BirdHouse (unversioned), EnamelGardenLamp `c945af2c0198` and other large decorative props | Barrel lid is inclined above occupied water/leaf details; well has water and frame overhead; birdhouse roof/platform is sloped/sheltered; lamp shade is a light/fixture. These are deliberately left clear. Animals, crops and foliage also remain excluded. |

The `dense-autumn` mock profile retains 25 trees and 50 nearby props, now
mixing Stool/gift boxes with repeated benches, tables, closed boxes, large
stones and gates. A changed fixture cannot be compared with an older profile
report; run baseline and candidate with this same profile, viewport, DPR, tier
and production build. Profile metadata keeps `autumnEntityLeafClusters` as the
combined rendered count. Dynamic batches have no raycast, no shadow casting
and no idle animation lease; the scene render scheduler updates them only on
requested frames.
The scene samples a discrete visible-anchor count after each requested spring
frame. When a prop or deciduous tree crosses a density threshold, it refreshes
the shared allocation from current world matrices; this also admits a part
that had zero candidates before a drag. Existing batch matrices still follow
the rendered part each frame without a React update for every pose.

### Validation record (2026-09-23)

The `chromium-webgl` season fixture captures both quality tiers at four
quarter-turns, rain, partial snow, each reviewed face and a grazing lid view.
An animation-enabled case samples the real placement-drop wrapper while the
bench rotates and the box lid opens; its leaf/part matrices agree in every
sampled frame. Separate cases cover rapid reopen, reduced motion and two Canvas
roots, plus a bench spring moving from zero tree influence into range and back.
`autumnSurfaceGeometry.unit.ts` checks both leaf variants against the
exported triangles of every enabled new face, including the three gate caps.

A same-fixture production profile on macOS arm64, Node 24 and headless Chromium
149 compared current `main` plus the revised dense fixture with this feature.
Two independent runs per side used the `autumn` scenario set, 5-second
warmup/sample, the same quality viewport/DPR, and clean build/harness
provenance. All per-tier budgets passed. Draw calls and triangles per **rendered**
frame were stable across repeats; per browser frame varied with host FPS.

| Tier | Entity clusters baseline → candidate | Draw calls/render baseline → candidate | Triangles/render baseline → candidate | p95 frame baseline → candidate |
| --- | ---: | ---: | ---: | ---: |
| low | 24 → 14 | 131 → 132 | 116,368 → 116,320 | 26.1–26.2 → 27.1–27.2 ms |
| medium | 44 → 59 | 280 → 288 | 142,132 → 142,756 | 26.1 → 21.4–26.8 ms |
| high | 44 → 59 | 224 → 232 | 122,895 → 123,555 | 26.1–26.2 → 27.1–27.2 ms |

The final low-tier allocation contains 14 eligible clusters, below its cap of
24; the medium and high scenes include the new reviewed surfaces.
The new path is visibly populated in the high-tier screenshot and directly
counted by the part-only WebGL fixture. These are headless desktop measurements;
physical-device visual and performance checks remain separate.

## Localized prop steam

`SteamSourcesProvider` registers only rendered hot-surface anchors within one
Canvas. `GardenTeaTable` uses the two mug anchors authored in its GLB and shared
catalogue module; their world positions follow rotation, raised supports and
placement transforms. Future chestnut-cart integration must supply its own
verified, unobstructed anchors through `SteamEmitter`. No chestnut cart exists
in the tea-table stack, so no guessed emitter or new asset is introduced.

`LocalizedSteam` renders one depth-tested, non-shadowing instanced batch with no
raycast targets. Each emitter contributes six soft billboards. Steam stays less
than 0.33 world units above its anchor and within the tea table's footprint;
wind drift remains world-aligned when the prop rotates. Stable emitter IDs seed
closed-form motion on the shared animation clock, independent of calendar date,
frame history and mounting order. `fixedTimeSeconds` reproduces a still without
holding an animation lease.

Low and auto-constrained quality omit steam. Medium/high/custom cap the entire
scene at 4/8/6 emitters and 24/48/36 particles: at most one draw call and 96
triangles. The sorted registry admits a stable prefix before frame sampling;
hidden ancestors and camera-frustum exclusions remove inactive plumes. Camera
and prop movement request a new frame through the existing scheduler, so an
offscreen pool does not hold an idle animation lease. Hidden tabs and offscreen
Canvases also release the lease through shared scene visibility. Geometry,
material and instance resources dispose when the layer unmounts or changes tier.

Reduced motion and disabled weather suppress steam. Light rain reduces opacity;
rain at 1.5 or above, active snowfall or accumulated snow coverage of at least
0.01 suppress it. The static prop remains intact. There is no steam audio;
muting or disabling ambience leaves this visual cue independent of the mixer.
Profile metadata exposes `steamEmitterCount`, `steamParticleCount` and
`steamParticleCapacity` alongside existing autumn-layer counts.

Validation:

- `pnpm --filter @gredice/game exec tsx --import ./scripts/register-test-assets.mjs --test src/scene/steamMotion.unit.ts src/data/gardenTeaTableAssets.unit.ts`
- `GREDICE_GARDEN_CT_PORT=4972 pnpm --filter garden exec playwright test --config playwright.steam.config.ts`

The WebGL suite covers all quarter turns on a raised support, actual prop and
crop-button selection, frozen summer/autumn/winter dates, low/high quality,
rain/snow/reduced-motion disablement, muted ambience, emitter removal, resource
disposal, hidden/resumed scenes, frustum culling and separate Canvas roots. Its
profile fixture compares steam off/on with the same 225 ground tiles, 25 trees,
50 autumn props and four tea tables. It measures 120 rendered frames after 60
warmup frames per state, including falling, ground and entity leaves. Frame
timings from software WebGL on a shared host are diagnostic, not device budgets.
See the [steam validation record](localized-steam-2026.md) for captures and the
measured per-tier costs.

## Leaf-rustle ambience

`AutumnRustle` uses one registered loop on the existing ambient mixer. Its target
combines blended 0–3 wind with retained/settled leaf presence and a mounted tree
source, only in autumn/winter. Wind enters above 0.45 and exits below 0.30; gain
is capped at 0.14 before master/ambient volume. A 0.3-second exponential time
constant smooths changes without restarting the source, and silent loops stop
after five time constants. Disablement, mute, backgrounding and unmount stop the
layer; a missing asset fails quietly and is not retried on each weather update.

`useMusic().setTargetVolume(target, fadeSeconds)` also drives the
[weather ambience crossfades](./game-weather-audio.md). It preserves buffer
caching and the existing channel/master controls. The sparse, high-frequency
leaf grains leave space for the light/medium/strong wind textures.

`assets/generate-autumn-leaf-rustle.py` reproducibly creates the original six-second
mono WAV in both garden and WWW public assets. It uses no external recording or
third-party samples. The versioned filename supports cache invalidation. Peak is
0.42, RMS is approximately 0.0648, and both loop endpoints are zero. Browser tests
verify decoding, one-source continuity, mute and missing-asset behavior; final
speaker/headphone mix tuning remains a listening check.

## Avatar leaf crunch (#4973)

The local avatar's existing movement callback samples the same 0.82-unit stride
used by its rig. Grounded contacts trigger sparse ID/step-seeded variants with a
280 ms minimum interval; there is no catch-up loop after spawn, teleport, reload,
clock rewind or backgrounding. Stationary/camera/hover frames, blocked movement,
jumps, seats and boats cannot trigger steps. Frozen calendar dates preserve
seasonal coverage, while a fixed animation clock silences steps. Reduced motion
keeps this movement feedback without adding any animation.

A scene-local spatial index registers only the rendered ground-leaf allocation,
so exposed surfaces, rotated slopes, tree influence, snow and low/high quality
caps agree with the visible leaves. Contacts check a 0.3-unit footprint and the
surface plane; prop leaves never register. Pickup/drag previews suppress audio.
The index unregisters on layer replacement/unmount and adds no geometry,
raycast targets, React frame state, frame callback or render lease.

Three original 165–195 ms mono WAVs are generated by
`python3 assets/generate-autumn-leaf-steps.py` into both game asset hosts (about
24 KB total per host). No external recordings or licensed samples are used.
The existing ambient/master controls govern the sound, with heavy rain reducing
gain by up to 65%. Missing assets fail once and stay quiet. Cancellable mixer
one-shots discard loads older than 100 ms, cancel on mute/hidden/disabled/unmount,
and never queue for a later browser audio unlock. Only one leaf step can play at
a time; hardware speaker/headphone mix tuning remains a listening check.

Validation:

- `pnpm --filter @gredice/game test`
- `pnpm typecheck --filter @gredice/game --filter garden --filter www`
- `pnpm --filter garden exec playwright test --config playwright.season.config.ts tests/leaf-steps.spec.tsx tests/autumn-audio.spec.tsx --workers=1`

The WebGL fixture uses the actual avatar, ground/falling leaves and rustle loop,
including low/high, rain, snow, frozen dates/time, reduced motion, surface
transitions, mute, background and cleanup. Its attached combined-audio report
counts decoded sources and peak concurrency alongside render and browser-frame
timing. The dense production `autumn` profile remains the whole-scene budget check.

## Ground leaf gusts

The airborne leaf mesh now also draws a short ground-level gust every 12 live
seconds when blended wind reaches 0.75. One seeded event selects a visible exposed
grass, sand or swamp block within four tiles of a mounted deciduous tree. The
same exposure, slope, rotation and stack-height rules used by settled leaves
place the gust just above the surface. An event lasts 1.4 seconds and uses at
most 2/2/3/4/3 leaves on low/constrained/medium/high/custom quality. Those
instances come out of the existing airborne-leaf cap for that frame; the
interaction-particle pool is untouched. The mesh has no raycast target.

Calm wind, heavy rain, accumulating snow, reduced motion and disabled weather
silence gusts. A scene deadline wakes each gust; the render lease is held only
during the burst and is released while quiet or hidden. Audio disablement
still mutes rustle independently of the visual layer. Event selection and
trajectory use garden, block, autumn year and elapsed-time seeds, so
`fixedTimeSeconds=10.7` gives a repeatable active burst and `14` gives a quiet
frame at the same frozen calendar date. The normal still fixture remains at 12.

Profile metadata exposes `autumnGustCount`, `autumnGustPeakCount` and
`autumnGustCapacity` beside the combined `autumnLeafCount` and the settled
ground/entity counts. Run `GAME_PROFILE_SCENARIO_SET=autumn pnpm --filter garden
profile:game` to measure the dense autumn layers together. The WebGL component
checks exercise low/high caps, wind/rain/snow/reduced-motion combinations and
cleanup.

For QA open `/debug/profile/game?mode=autumn&profile=dense-autumn&date=2024-10-22&sound=1&leafWind=light&hud=1&debugHud=1`
and click inside the page to unlock browser audio. Combine dates `2024-06-21`,
`2024-09-22`, `2024-10-22`, `2024-11-21` with `leafWind=calm|light|strong`.
Summer and calm are silent. The season slider and wind controls can be changed
rapidly without restarting an audible rustle loop. Profile metadata exposes only
the intended `autumnRustleTargetGain`; it is not proof of hardware sound output.

## Contained warm-prop effects (#4980)

`WarmPropSourcesProvider` registers rendered `GardenBrazier` and
`ChestnutRoastingCart` roots. The shared metadata authored in #4962/#4960 is the
only anchor source. The layer samples the current root world matrix after scene
spring writes, so stack height, the cart's two-cell offset, rotations and pickup
transforms apply once. Replaced render owners retain the block's deterministic
seed; source removal clears its instance-owned ember intensity. Cached GLTF
materials and geometry are never changed.

One scene pool admits visible sources in stable seeded order: low/constrained
2, medium/custom 4, high 6. Each active source uses three small opaque
rounded flames, yellow at the foot and orange at the tip, that take no scene
light. Brazier charcoal reuses its owned material; the closed cart's flames stay
inside the firebox below the pan and test depth normally. There are **zero new
physical lights**, so the shared garden light/shadow budget is unchanged. The
cart has no authored smoke outlet: this layer does not emit smoke through its
closed metal door or reuse its steam anchor. Pan steam remains #4972.

Only brazier smoke anchors emit soft, depth-tested billboards. Each active
brazier uses 0/2/3 quads on low/medium/high (0 constrained, 2 custom), at most 18
quads in the scene. The plume rises 0.38 tiles, with at most 0.06 tiles of wind
drift and 0.13 center opacity. It neither writes depth nor receives selection
rays. Fire meshes also have no selection rays and cast no shadows. The shared
live/frozen animation clock drives closed-form flicker and smoke, with no
simulation backlog or per-frame React state.

Low/constrained quality and reduced motion keep static emissive fire and omit
smoke; they acquire no animation lease. Weather disablement, hidden/offscreen
Canvas, rain at least 0.66, or snow/coverage at least 0.1 make the effect dormant.
Light rain can retain it. The shared scheduler suspends the live lease when the
scene is hidden. Calendar season alone does not switch off a placed decoration.
This is presentation only: there is no heat, crop protection, fuel consumption,
or garden/domain mutation.

One six-second original mono crackle loop uses the existing **ambient** mixer.
Its target is the maximum source gain, never the sum across repeated props,
capped at 0.14 before channel/master gain. Distance is measured from each authored
sound anchor to the orthographic camera's ground focus; it falls quadratically
to zero at eight tiles, smoothing changes over 0.3 seconds. Off-frustum sources
are excluded. Audio disablement, channel/master mute or zero volume, scene
visibility and unmount stop the loop. A missing asset fails quietly without
repeated requests. `assets/generate-warm-prop-crackle.py` reproduces both public
host copies without external samples (22,050 Hz, six seconds, peak 0.4, RMS
0.0302, silent loop endpoints). Hardware listening remains separate from
browser decoding/mixer checks.

`Environment.noWarmProps` preserves dormant asset catalogue/review captures.
The original asset fixtures use that option; the new warm-prop fixture exercises
actual rendered entities, an elevated support, all three leaf layers, and real
mixer lifecycle. Profile output includes `warmPropCount`, `warmPropCapacity`,
`warmPropSmokeCount`, and `warmPropCrackleGain`.

Validation commands:

```bash
pnpm --filter @gredice/game test
pnpm typecheck --filter @gredice/game --filter garden --filter www
pnpm --filter garden exec playwright test --config playwright.warm-props.config.ts
pnpm build --filter garden
```

The Playwright cost comparison toggles only the warm-prop layer in the same
frozen autumn scene and records draw calls and triangles after rendering. It
uses an orthographic 680×520 canvas at zoom 57 with shadows disabled to isolate
the added effect. This is a bounded rendering-cost measurement, not a physical
mobile-device frame-time claim. The scene contains ten warm props, three
seasonal trees, ground leaves and an eligible leaf-covered stool.

Measured on 2026-09-26 with the checked-in fixture and Chromium WebGL, toggling
only `WarmProps` at fixed time 12:

| Effect tier | Active sources / smoke quads | Draws, dormant → active | Triangles, dormant → active | Existing airborne / ground / entity leaves |
| --- | ---: | ---: | ---: | ---: |
| low | 2 / 0 | 44 → 45 | 15,664 → 15,724 | 18 / 48 / 2 |
| medium | 4 / 8 | 54 → 56 | 16,162 → 16,298 | 18 / 73 / 2 |
| high | 6 / 12 | 54 → 56 | 16,280 → 16,484 | 18 / 73 / 2 |

The rounded flame has 48 triangles since 2026-12-16, so the effect now adds 288,
592 and 888 triangles on low, medium and high. The draw counts are unchanged.

Seven browser cases cover deterministic remounts and frozen clock changes,
rotation and elevated placement, geometry selection, frozen summer/autumn/winter,
low/high and reduced motion, light/heavy rain and snow, all three cost tiers,
real audio decoding/one-loop continuity, distance and channel/master controls,
offscreen suspension, missing audio, and unmount. Five focused unit cases cover
policy limits, seeded flicker, attenuation, resource disposal and WAV integrity.
## Supported autumn prop sway

`AutumnPropWindProvider` shares the scene animation uniform and one
`autumn-prop-wind` render lease across mounted props. `Environment` supplies its
existing blended wind and snow values. Animation is a seeded, closed-form vertex
shader: no per-prop frame callback, timer, React frame state or domain write.
Frozen animation seconds reproduce the same pose independently of the calendar
and frame history. The supported roles are:

- `AutumnGrassTuft` / `AutumnSeedHeads`: blades and seed stems bend from the
  ground up; roots and selection anchors stay fixed. Maximum travel is the
  authored 0.04 tiles.
- `AutumnWreathPost` / `AutumnGarland`: foliage weights fade to zero at the
  authored sway roots, with a 0.025-tile cap. Supports and cord stay fixed.
- `GardenScarecrow`: only the loose scarf-tail island of the authored `Patch`
  mesh moves, up to 0.018 tiles. Its collar attachment, shirt patches, hat band,
  face, straw and structural timber remain still. The positional mask follows
  `assets/scripts/generate-garden-scarecrow.py`; revalidate it when that mesh is
  reauthored.

World wind direction is transformed into each mesh's local space, so quarter
turns and placement springs retain the same wind direction. Cached GLTF
materials and vertices are untouched. Moving parts share one geometry clone per source model through a `WeakMap` cache,
with a conservative culling sphere. Each placement owns and disposes its
base/depth/distance materials on unmount; it leaves the shared geometry intact
for other placements. The cached clone lives with its source model. Rain and generated snow overlays share that part's
shader uniforms. Shadow shaders use the same pose when the existing shadow
scheduler refreshes; sway does not request continuous shadow-map renders.
Original mesh vertices still determine picking; hitboxes, footprint contracts,
selection anchors and the decorated gate's hinge/input behavior are unchanged.

Low and automatic-constrained quality, reduced motion, disabled weather, calm
wind and hidden scenes set the displacement to zero. Snow gradually damps sway
and makes it static at coverage 0.25. Wind saturates at the existing visual scale
of 3; stronger values never expand the motion envelope. Fixed time and scenes
without moving parts acquire no continuous sway lease. Audio disablement does
not affect this silent visual layer, and it registers no audio source.

Run the focused runtime and combined autumn-scene checks with:

```bash
pnpm --filter @gredice/game exec tsx --import ./scripts/register-test-assets.mjs --test src/scene/autumnPropWind.unit.ts
pnpm --filter garden exec playwright test --config playwright.prop-wind.config.ts
```

The WebGL fixture combines the five moving props with trees, falling/settled
leaves, ground, a raised bed, crop controls and the decorated gate. It compares
identical scenes with sway enabled/disabled, records renderer calls/triangles,
and checks frozen poses, rain/snow alignment, quality/accessibility changes,
hidden-tab leases and resource disposal. Captures use Europe/Zagreb, DPR 1 and a
512-pixel shadow map to keep software-WebGL validation bounded; they are not
physical-device frame-rate measurements.

Validation on 2026-09-26: 1,963 game unit tests and five dedicated WebGL cases
pass, alongside Game/Garden/WWW typechecks and focused lint. In the 16-tile
fixture (five moving parts, two trees, wind 3, October 22 at animation second
12), both enabled and disabled sway render **56 calls, 25,976 triangles and 47
geometries**. The final 40-frame software-WebGL sample measured median render
submission of 210.2 ms enabled and 170.8 ms disabled. An earlier matched run was
176.7 ms / 201.8 ms; these noisy software-renderer timings do not establish a
hardware frame-rate change. Ground-decoration billboards are excluded from
frozen-frame comparisons; autumn ground leaves remain enabled. The test records
raw measurements in `combined-cost.json` and verifies exact repeated prop
captures, actual prop ray hits and a clickable crop control.

## Rain ripples

`RainRipples` adds one depth-tested instanced batch on exposed flat grass, dirt,
dry ground, polished stone, sand, swamp ground, water and swamp-water blocks.
Ground rings sit 0.004 above the rendered 0.4-unit terrain top; water rings use
the existing water height/depth helpers, including stacked water and water filling
rotated slopes/corners. Shoreline candidates must keep their entire bounding square
below the water surface. The batch renders after transparent water.

A block with anything stacked above it is excluded. Prop footprints and a
conservative one-cell overhang margin exclude nearby sites; trees, palms, shade
and umbrellas use two cells. Sloped ground, walls, snow, gravel, rough stone,
raised beds, covered surfaces and active drag previews do not receive ripples.

Garden/block IDs seed one small ring per site, ranked independently of stack
order. The existing scene clock drives expansion and fading entirely in the shader.
Ground rings reuse shared wetness/puddle strength: they emerge only above 0.66 rain
and 0.6 rendered wetness. Grass and dry-ground rings are subtler than polished-stone
rings. Flat dirt now shares rain-wet surface shading with the other eligible ground.
Water impacts start at 0.08 rain without waiting for ground wetness or puddles;
swamp-water rings are softer than clear-water rings. Light rain allocates the shared
capacity only to water. Rain stopping hides every ring, even while ground dries.
Calendar changes do not reseed rainfall; the same garden and fixed animation time
reproduce the same rings in any season.

Low and auto-constrained tiers omit ripples. Medium/high/custom cap the entire
scene at 24/48/32 two-triangle quads, adding at most one draw call and 96 triangles.
Rings stay inside their terrain tile, test depth, do not write depth or shadows,
and have no raycast targets or audio. Reduced motion, weather disablement and
any snow coverage of at least 0.01 suppress them. Hidden/offscreen scenes release
the ripple animation lease through shared runtime visibility; frozen scenes need
no ripple lease. Geometry, material and instance resources are disposed on
unmount. `rainRippleCount` and `rainRippleCapacity` expose the layer to profiling.

Validation commands:

- `pnpm --filter @gredice/game exec tsx --import ./scripts/register-test-assets.mjs --test src/rain/rainRippleState.unit.ts`
- `pnpm --filter garden exec playwright test --config playwright.season.config.ts tests/rain-ripples.spec.tsx`
- `GAME_PROFILE_SCENARIO_SET=rain-ripples GAME_PROFILE_FAIL_ON_BUDGET=1 pnpm --filter garden profile:game`

The profiling matrix combines heavy rain with the existing dense autumn scene
at October 22 on low/medium/high, sharing the dense weather budgets. Commit the
candidate before profiling so the report's comparability check can identify it.

## Squirrel nut carrying and caching

During autumn, the existing squirrel begins an eligible visit with a short forage,
scamper, cache and pause sequence, then returns to its ordinary routines. One
seeded route is selected from its existing ground habitat, with at most eight
pathfinding attempts and six world units of travel. The whole sequence lasts
less than 14 seconds. Blocked routes fall back to ordinary behavior; clicks,
avatar flee reactions and scheduled departures interrupt caching. The existing
one-squirrel garden cap, 35–65 second visits and four-minute respawn cooldown
remain in force. Nuts never read or change crops, inventory, rewards or garden
blocks, and no cache object is left behind.

A single 20-triangle chestnut is parented to the cloned model's animated
`Squirrel_HeadPivot`, below the muzzle in exported head-local coordinates. It
follows the rig through movement and turning, then shrinks away during the
existing forage animation. It has no raycast, shadow pass or audio. Low quality
uses the same small mesh; it adds at most one draw call and 20 triangles. The
attachment geometry/material and actor animation mixer are released on unmount;
cached GLTF resources remain untouched.

The calendar comes from shared seasonal state and animation from `SceneTime`.
Fixed animation seconds reproduce both the path position and rig pose without
replaying intermediate frames. Hidden scenes pause animation; reduced motion
holds a still squirrel without the nut or an animation lease. Visit expiry uses
the shared deadline scheduler independently of pose animation, so a still
squirrel enters cooldown on time (or on visibility resume). Weather disablement,
rain intensity at least 0.7, or snow coverage at least 0.01 suppress caching.
Audio preferences need no extra handling because this effect adds no sound.

Validation: squirrel unit tests cover deterministic sampling, blocked paths,
season/weather gating and attachment transforms through every exported animation.
`pnpm --filter garden exec playwright test --config playwright.season.config.ts
 tests/squirrel-caching.spec.tsx` exercises the real actor with existing autumn
layers at low/high quality, frozen remounts, live completion, visibility and
resource cleanup, including the incremental draw/triangle count.

## Cold-condition frost and breath

Cold effects consume `GET /api/data/weather/now`'s **forecast air temperature in
Celsius** (`temperature`), precipitation strengths and snow accumulation in cm.
The API's `measuredTemperature` is currently unavailable and is not substituted.
Missing/non-finite temperature, `isStale`, `source: fallback`, disabled weather,
and low/auto-constrained quality all produce zero frost and breath. Debug weather
overrides must explicitly supply `temperature`; cached live temperatures never
fill that field. A frozen autumn date alone cannot activate cold effects. These
are presentation thresholds, independent of plant health, growth or storage.

Frost grows from zero at 0°C to full strength at -4°C. Its look is in
"Weather > Frost" in [GAME_ART.md](../GAME_ART.md): see-through ice-blue rime
patches over a light veil, with twinkling four-ray sparkles on the patches. It
lives in the integrated base-ground weather material and in the raised-bed soil
material (`groundPatchMaterial.ts`, `frost` option), both from
`scene/cold/frostSurfaceShader.ts`, without displacement, overlays, extra
geometry or raycast targets. Rain fades it out by strength 0.2; snowfall or 3 cm
accumulation removes it. Rendered wetness additionally masks residual frost (on
raised beds, the watered soil patches), and
snow-covered fragments retain their existing snow rendering. Existing leaves
remain above the ground. The legacy weather-surface feature-flag fallback omits
frost on the ground. Active frost moves the integrated base-ground layer of the
static opaque scene cache to live rendering, while other cached layers stay
cached (see [game-layered-static-cache.md](./game-layered-static-cache.md)).
The raised-bed soil already renders live and, like the ground, carries the
frost shader only while frost shows. The sparkle clock
(`FrostSparkleClock.tsx`, mounted with the weather layers) holds no render
lease, like the snow sparkles.

Visible breath begins below 5°C and reaches full strength at -2°C. Supported
actors are the live cloned goat and sheep rigs; source IDs determine a repeatable
6–10 second cycle with one soft 1.5 second puff. Medium/high/custom quality cap
the entire scene at 4/8/6 billboard quads in one batch (at most 16 triangles).
Source selection is stable and frame work is bounded by that cap. Hidden actors
are skipped. Breath writes no depth or shadows, accepts no pointer events and
adds no audio. Reduced motion suppresses breath and the frost sparkles while
retaining the frost patches.
Hidden/offscreen scenes release the animation lease, frozen fixtures use the
shared fixed clock without a breath lease, and unmount disposes batch resources,
releases source registrations and clears frost/profile state.

Validation:

- `pnpm --filter @gredice/game exec tsx --import ./scripts/register-test-assets.mjs --test src/scene/cold/coldWeather.unit.ts src/scene/cold/frostSurfaceShader.unit.ts src/entities/helpers/groundPatchMaterial.unit.ts`
- `pnpm --filter garden exec playwright test --config playwright.season.config.ts tests/cold-weather.spec.tsx --workers=1`

The WebGL fixture combines 99 ground tiles, ten actors, a tree, autumn leaves,
a stool, and optional rain/snow. At high quality the cold layer adds exactly 21
draws and 16 triangles over the same scene with cold effects unmounted: one
breath draw, and 20 from frost splitting the terrain rim and verge packets
(accepted; see [game-party-style.md](game-party-style.md)). Frost adds no
geometry. Captures and matrix/opacity readbacks cover frozen late autumn and
winter, warm/missing/stale inputs, quality, reduced motion, precipitation,
repeatability, offscreen suspension and unmount. This is a rendering-work budget,
not a hardware frame-rate claim.

## Optional autumn photo prompts

The 3D HUD offers three Croatian prompts: **Moja jesenska gredica**, **Pod
svjetlom fenjera** and **Prvi list**. They are optional inspiration, available
without a purchase or a daily login requirement. The user chooses a prompt,
explicitly captures the current garden, camera and scene date, reviews the PNG,
and separately downloads it to their device. The flow does not upload an image,
publish a garden, create a gallery or change sharing settings.

The capture uses the existing manual public-view renderer with a private,
render-only projection of the already selected cached scene. It does not fetch a
public garden or share ID. It preserves layout, variants, camera framing, plant
visual growth state, the selected date and season mode. The preview explains
that this static renderer omits weather effects and moving visitors. It also
omits HUD controls, bed names, sign messages, customer notes, photo attachments
and account, location, block, field and operation identifiers. Canvas PNG output
contains no identifying textual/EXIF metadata; filenames come only from the
three public prompt IDs.

The renderer loads only after capture is requested and unmounts after completion,
failure or cancellation. Closing the modal or changing the account, garden,
camera, selected date or season discards the request and revokes any preview URL.
Each result is correlated with its concrete request key, so a late cancelled
capture cannot replace a new preview or cancel a retry. Downloading requires the
original account and scene to remain current. Browser download confirmation
means the file was handed to the browser; the application does not inspect the
user's filesystem.

Validation includes render-projection privacy tests, the React-only 2D and Outlet
bundle boundaries, and the real WebGL capture flow:

- `pnpm --filter @gredice/game test`
- `pnpm --filter @gredice/js test`
- `pnpm --filter garden exec playwright test --config playwright.autumn-photo.config.ts`

The browser cases select a camera rotation and layout before capture, inspect
nonblank PNG pixels and metadata chunks, verify a local download without garden
reads or network writes, and exercise mobile keyboard controls, cancellation,
account changes, encoder failure and an obsolete completion during a new capture.

## Distant autumn bird flocks

`DistantBirdFlocks` reuses `BirdSmall` for seeded rare crossings beyond the
interaction footprint. It samples the shared live/frozen scene clock, uses one
idle deadline and a render lease only during live flights, and disables on low
quality, reduced motion and harsh weather. Its cloned resources have separate
lifetimes from interactive birds. The [flock validation record](distant-bird-flocks-2026.md)
documents exact caps, lifecycle checks, screenshots and matched autumn draw counts.
