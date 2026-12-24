# Layered static opaque cache

`StaticOpaqueSceneCacheProvider` keeps a screen-space copy of the static opaque
scene: color, depth, and the cloud-shadow response. While the camera,
lighting, and cached content stay the same, each frame replays that copy with
one full-screen draw. Dynamic content then renders live on top and is
depth-tested against the replayed depth.

The copy keeps one color and one depth per pixel, where the canvas has four of
each. On the outline of a near surface that one color mixes in the static
surface behind it. Live content between the two, such as a pond's water over
its brown bed or soil inside a wooden frame, must cover the surface behind and
not the near one. So a capture ends with a pass that marks, in alpha, how many
samples of such a pixel lie behind the near surface
(`createStaticOpaqueSceneCacheMarker`). The replay then draws the pixel twice,
once for each surface, at its own depth and with its own share of the samples.
All other pixels are drawn once. Without live content between them, the two
layers add up to the captured color.

To split such a pixel, the replay needs the depth of its other surface and a
neighbor that shows the surface behind it. Finding both takes 26 texture reads,
so another pass at the end of the capture does it once
(`createStaticOpaqueSceneCacheFinder`). Its answer fits in the alpha of the
cloud-shadow response, which nothing else uses.

The replay must not blend, not even in those pixels. A tile-based GPU skips the
sky under an opaque full-screen draw. With blending, or with a color mask that
keeps the alpha, it shades all of the sky first and then reads the canvas back:
0.25 to 0.3 ms of a cached frame on an Apple M4 Pro at the clock of a resting
garden, where the whole frame takes 1.4 ms. So the alpha that picks the samples
of an outline stays behind in the canvas, and the page would shine through
there. The frame ends by clearing the alpha alone to 1 (`makeCanvasOpaque`,
0.03 ms), which no hidden surface can make dearer. That would also fill what a
scene without a sky (`noBackground`) leaves empty, so such a scene draws live.

The one depth is that of a single sample, so on sloping or level ground it can
be almost half a pixel nearer than the middle of the pixel. In a distant view
that is more than the lift of a contact shadow, which would then disappear in
the ground. The shaders of the static and the animal shadows therefore keep
them at least half a pixel in front of it (`contactShadowDepthGlsl`). Anything
new that is drawn live and lies this close to a cached surface needs the same.

Issue #4723 replaced the old High-only, all-or-nothing gate with layers that
can each fall back to live rendering, a memory budget per device, and a
benefit gate that runs while the game runs.

## What changed and why

The previous cache:

- ran only when the quality tier was High;
- allowed up to 160 MiB on every device;
- switched the whole cache to live rendering whenever rain, snow, frost, or
  surface wetness was active;
- became `unsupported` for the whole scene when any cached boundary swapped to
  a material the cache cannot replay;
- had no measure of whether it saved GPU time.

The renderer draws only on demand. The cache can only help on frames where
the camera, lighting, and static content stay the same while something else
moves. Examples are fauna, particles, leaves, rain, snow, and cloud shadows.
Rain and snow were common cases of that, but the old weather bypass turned the
cache off for them.

## Layers

Boundaries register under a layer group: `base-terrain` or `static-props`.
#4721 renders each group's static render packets under material-compatible
boundaries. Opaque replayable packets and unsupported/cutout packets have
separate boundaries, so one unsupported shader does not exclude the layer's
other packets. Ground that wears weather has its own too, because frost can take
it out of the cache without a new packet. Unchanged partitions retain their
packet and compiler identities. Each frame, every mounted boundary is either:

- **cached**: all of its renderables pass the opaque material and replay
  checks; or
- **live**: at least one renderable needs shader behavior the cache cannot
  replay. Examples are ground with twinkling frost, a transparent overlay, or
  an unknown shader hook. A live boundary renders normally over the replay.

When a boundary changes between cached and live, the registry invalidates
with `layer-change`. That frame renders live, and the next stable frame
captures only the boundaries that are still cacheable. A boundary that becomes
cacheable again rejoins the same way. Only the boundaries that changed leave
the cache. Static props stay cached while the base ground wears frost.

Weather no longer bypasses the whole cache. Every weather input that can
change a cached layer's pixels is already covered elsewhere:

- wet and snowy ground is cached. Its material is part of the signature, and so
  are the values its shader draws with: the wetness, the color of the sheen, and
  the snow of the weather and of magic snow blocks
  (`readStillWeatherValues`). The scene is drawn live while they settle, and
  captured once they have arrived. A shader input that changes later must be
  read there too, or the cache shows old ground;
- frosted ground is live while its sparkles twinkle. Under reduced motion it
  has none, and it is cached like the rest;
- light, fog, and environment changes are part of the lighting signature;
- static-shadow refreshes bypass through `shadow-update`;
- rain, snow, splashes, and overlays render live and are depth-tested against
  the replayed depth;
- cloud shadows keep their per-frame replay response.

Camera and pointer interaction, close-up view, wireframe, XR, scene override
materials, and auto-updating shadow maps still render live.

Every other frame checks whether the capture still holds: the camera, the
lights, and each cached mesh with its geometry and materials. This runs on the
main thread in every cached frame, so keep it cheap. The scene's matrices are
updated once per frame, before the check, and the draws reuse them.

Compiled packet captures admit only the known main/shadow range callbacks.
Unknown or replaced callbacks remain unsupported. Capture uses the same actual
renderer, camera and nested range guard as live drawing; picking keeps its
original source ranges. Compiler replacement of pending meshes marks content
dirty once for the next draw, refreshing the registry's geometry/material
references after layout effects have committed.

## Gates

The cache is offered on every quality tier. `GameScene` still turns it off
for the garden avatar. Each frame checks these gates in order:

1. **Capability**: WebGL2, a multisampled canvas, ACES tone mapping, sRGB
   output, a complete framebuffer, and a live context.
2. **Memory budget**: `resolveStaticOpaqueSceneCacheBudget` allows 20 MiB per
   GiB of `navigator.deviceMemory`, capped at the original 160 MiB.

   | Reported device memory | Budget |
   | --- | --- |
   | under 2 GiB | disabled (`low-device-memory`) |
   | 2 GiB | 40 MiB |
   | 4 GiB, or not reported by a phone or tablet | 80 MiB |
   | 8 GiB or more, or not reported by a computer | 160 MiB |

   Safari and Firefox never report it. A device with eight cores and no touch
   screen counts as a computer (`readNavigatorIsComputer`). Without that rule
   the 87 MiB of a 1920×1080 garden were refused there.

   The target estimate includes resolved RGBA8 color and cloud response, D24
   depth, and 8 bytes per pixel for each MSAA sample. A drawing buffer above
   the budget reports `target-budget` and keeps 1×1 targets.
3. **Benefit**: `staticOpaqueSceneCacheBenefit.ts` judges an initial window of
   60 hits and captures, then admitted windows of 120, or ends a window early
   after 8 captures. An admitted window that reaches 8 captures first waits for
   its samples. One losing window only raises a doubt. The next one decides: a
   gain clears it, and a second loss in a row turns the cache off. A window
   without a single result turns it off at once: another owner holds the timer,
   and the next window would get none either. Results that a break of the timer
   dropped count as results here. A window spans camera moves, edits, shadow
   refreshes and the light's minute step: each costs a capture, and the window
   asks whether the hits between them paid for it:
   - **Measured GPU time.** Used when `EXT_disjoint_timer_query_webgl2` is
     available and no other owner holds the only timer query. The profiler's
     external timer holds it for good, so profiler scenarios that need an
     admitted cache read the cache's own queries instead
     (`cacheGpuMetrics: true`, `externalGpuTimer: false`). Adaptive High opens
     a query in every frame but lets the cache interrupt it
     (`markGpuTimerQueryInterruptible`) for captures, live probes and the two
     frames before each probe, so adaptive High keeps about nine of ten frames
     of an admitted cache. Before that change the cache could never pass this
     gate at explicit High. Without adaptive High every capture and hit frame
     is timed. Initial admission probes after 4 frames until three live samples
     arrive. Admitted caches probe every 30 frames, including across window
     boundaries. Their longer bounded window collects three spaced live samples
     without repeating the initial probe burst and inflating the P95 tail.
     A probe draws the scene live for its sample and the cached picture over
     it in the same frame, so a still garden does not flash.
     The window keeps the cache only when
     `hits × (live − hit) − captures × (capture − live)` is positive. Here
     `live − hit` compares each probe with the two hits right before it, and
     the average of the middle half of the window's probes counts: the median,
     for up to six of them. With the average of all, one slow frame while a
     garden settles outweighed the others: in snow the cache then stayed off
     for 30 seconds after about one load in six (2026-12-23). A
     probe is heavy enough to raise the clock of the GPU, so the hits after it
     run up to four times faster, while most of the window runs at the resting
     clock. Averages over the window compared the two clocks as often as the
     two pictures, and dropped a good cache about once in two minutes. A
     capture raises the clock as well, so the next probe waits for two hits
     after it. A capture in the last frames of a window has no result yet when
     the window is judged. It then counts as two live frames on top of its own,
     the most it can draw. Without these two rules a cache that saves a third
     was off up to half of the time while the camera moved every few frames,
     and 3 to 10% of the time with a move every 4 to 15 seconds.
     Retaining targets also requires net savings per cached frame of at least
     0.1 ms and 5% of the measured live cost. Smaller positive estimates report
     `gpu-cost` and release targets rather than retaining memory for marginal
     timing differences. Diagnostics keep the actual net estimate.
   - **Submitted work diagnostic.** It estimates static work from submissions,
     triangles, and a full-screen shading term. It decides nothing: positive
     work does not establish a GPU saving, and negative work only turns the
     reason of a loss without GPU evidence into `work-cost`. A window that ends
     with fewer than three compared probes is otherwise lost with
     `gpu-unavailable`. This includes external timer ownership and disjoint
     results.
   - **No timer queries.** Where the extension is missing, or a query timed
     out, no trial starts at all: the scene draws live, the targets stay at
     1×1 and diagnostics report `gpu-unavailable`. That is nearly every phone,
     Safari and Firefox. Such browsers used to repeat a 60-frame trial that
     could not succeed after every cooldown. A flag lets browsers without the
     extension [wait for the GPU](#browsers-without-timer-queries) instead.

   Query samples carry the benefit window that started them. Results arriving
   after a window or context change cannot enter a later decision. Disjoint
   results clear GPU evidence and its matching frame counts without extending
   the probe. The timer then rests for half a second, which is half a window at
   60 FPS. A longer rest could leave two windows in a row without evidence, so
   one break of the timer would turn the cache off. The net GPU rate is per
   cached frame; paired timing also includes live probes.
   Sample arrays are bounded to their 60- or 120-frame window. Unsupported render paths
   and the diagnostic legacy path retain 1×1 targets.

   Until 2026-12-23 every changed scene cleared the samples but kept the
   window's frame count. An admitted cache was then judged a frame later
   without evidence and stayed off for the whole cooldown: with one pan every
   five seconds 0–10% of the frames came from the cache, and a garden nobody
   touched lost it at the next minute step.

   The second losing window in a row disables the cache with `low-benefit` and
   shrinks its targets to 1×1 in that same frame. Their release does not depend
   on another demanded frame. Captured contents are invalidated before
   shrinking, so a later probe must capture fresh data. Cooldown frames render
   live without registry-tree, lighting, geometry or material signature scans,
   while diagnostic query ownership and cumulative counters are preserved. The
   first cooldown lasts 30 seconds. It doubles every time the cache turns off
   again before a window has paid, up to 5 minutes. The cache then probes again.
4. **Programs**: the cache's own three passes are linked. Every frame draws live
   until then ([Garden startup](./game-scene-performance.md#garden-startup)).

## Browsers without timer queries

The flag `enableGardenStaticCacheEverywhere` lets the gate measure without the
timer extension. It is off by default, because nobody has tried it on a real
phone yet. Turn it on at `/debug/flags`, or with `staticSceneCache=everywhere`
on the profile page.

`StaticOpaqueSceneCacheWaitTimer` reads one pixel of the canvas before and
after a frame. The browser can only answer once the GPU is done, so the time
between the two is what the frame took, together with the time the page needed
to submit it. The page stands still meanwhile, and these browsers count whole
milliseconds. That changes five things:

- Only the samples the gate cannot do without are timed: the live probes and
  the two hits before each. While the profiler times every frame itself, nothing
  is timed.
- A capture follows a camera move, where a wait would show. It counts as one and
  a half live frames on top of its own. With Chromium's timer it cost 0.75 to
  1.5 in seven gardens, and 2.35 in a small one whose live frame only takes
  1.5 ms.
- The gate compares six probes instead of three and takes them further apart: a
  trial has 90 frames with a probe every 10, an admitted window 840 frames with
  a probe every 120 (`staticOpaqueSceneCacheWaitCadence`). Captures end a window
  early after 30 instead of 8. Between eight captures there is no room for six
  probes when a player pans right after opening the garden and stops for half a
  second at a time. The cache would then stay off for 30 seconds or more, even
  once the camera rests.
- It recognizes a gain or a loss of 1 ms. Below that it can decide either way,
  which costs next to nothing.
- A frame that waits can be late, and so can the next one. Neither counts in the
  rule that lets a resting garden run at 60 FPS
  (`AdaptiveAmbientCadence.skipFrame`). While they did, one of two test loads
  in Firefox fell back to 30 FPS for 30 seconds. Since then none of six did.
  Adaptive High needs no such rule: at rest it draws 30 times a second, which
  leaves room for a wait.

A garden nobody touches (Apple M4 Pro, 2026-12-24, share of the time the GPU was
busy, and the time the page waited for it):

| Browser and drawing buffer | FPS | Live | Cached | Waits |
| --- | --- | --- | --- | --- |
| WebKit, phone, 390×843 | 30 | 7% | 0% | 2 ms a second, 3 ms at most |
| WebKit, Medium, 1920×1080 | 30 | 24% | 11% | 4 ms a second, 7 ms at most |
| WebKit, Medium, 1920×1080 | 60 | 41% | 19% | 7 ms a second, 7 ms at most |
| WebKit, High, 2560×1440 | 30 | 38% | 15% | 5 ms a second, 11 ms at most |
| Firefox, Medium, 1920×1080 | 30 | 20% | 12% | 6 ms a second, 9 ms at most |
| Firefox, Medium, 1920×1080 | 60 | 35% | 22% | 12 ms a second, 8 ms at most |
| Firefox, High, 2560×1440 | 30 | 33% | 18% | 9 ms a second, 13 ms at most |

The trial ends about three to seven seconds after the page opens. Until then the
page waits 36 times, or twice as often if the first trial loses, for up to
23 ms. The frame rate stays the same, and so does the processor time within the
noise. In Chromium with the extension hidden, the gate decides as with it in six
gardens from Low to High, all of which gain. A player who pans for 20 seconds
right after opening the garden and stops for about 600 ms at a time gets the
cached picture for the next rest in WebKit and in Firefox.

## Diagnostics

`window.__grediceGameProfile` adds these fields to the existing
`staticOpaqueSceneCache*` counters:

- `...BudgetBytes`, `...BudgetSource`: the device budget and how it was
  chosen.
- `...AllocatedTargetBytes`, `...PeakTargetBytes`: current and peak estimated
  target bytes.
- `...BenefitStatus` (`probing`, `enabled`, or `disabled`),
  `...BenefitReason`, `...BenefitEvaluationCount`,
  `...BenefitNetGpuMsPerFrame`, `...BenefitNetWorkPerFrame`.
- `...GpuTimingSupported`, `...GpuSampleCount`, `...ProbeFrameCount`.
- `...LiveBoundaryCount`, `...BaseTerrainLayer`, `...StaticPropsLayer`
  (`cached`, `live`, `mixed`, or `absent`).

`staticOpaqueSceneCacheEnabled` is now `true` on Low and Medium as well when
the cache is requested. Paired comparisons treat it as a runtime-policy field,
so the before and after reports must both come from builds with the same
cache policy.


## Supplemental cache clearance

Issue #4723 can conclude with a measured live no-op. Cache preference, draw-call
reduction and a positive work estimate do not establish measured GPU savings.
The existing canonical `cross-tier`, `all`, lifecycle and strict comparison v6
scenarios remain unchanged. The following opt-in sets reuse the same profiler,
resource receipt barrier, image comparator, depth fixture and lifecycle driver:

| Set | Coverage |
| --- | --- |
| `static-cache-visuals` | Low, Medium, High, Automatic standard→Medium and Automatic constrained; clear, cloudy, rain and snow; five fixed-time legacy/cache pairs per mode |
| `static-cache-depth` | Existing foreground/occluder/background pixel fixture in every resolved tier |
| `static-cache-lifecycle` | Existing cold, offscreen, hidden, resumed and WebGL context loss/restoration sequence in every tier |
| `static-cache-layers` | Sparse/integrated snow, cloud response, rain/clear and fresh frost/clear transitions, with a fresh resource witness after every change |
| `static-cache-soak` | At least 60 seconds per tier; resource witnesses every five seconds plus the final measured window |
| `static-cache-clearance` | All supplemental sets above |

Run against a separately built production server after the optimized live scene
has established an opportunity. For example:

```bash
pnpm --filter garden exec node scripts/profile-game-scene.mjs --base-url http://localhost:3101 \
  --scenario-set static-cache-depth --out-dir .game-profile-results/cache-depth
```

Run the complete production-build supplemental matrix with
`pnpm --filter garden profile:game:static-cache-clearance`. It contains 240 runs
across the five resolved profiles; it retains the existing budgets and paired
limits and records failed savings comparisons separately from safe live no-ops.
The lifecycle readiness barrier binds each supplemental scenario's resolved
quality tier, including resume and restoration; canonical garden-switch and
lifecycle scenarios retain their High requirement. Fixture cardinality checks
are unchanged. Lifecycle screenshots retain browser DPR 2 independently of the
quality-capped Canvas backing buffer. Resource captures wait for a resolved
decision and retry if their render receipt crosses a cooldown boundary into a
fresh probe; an unmeasured probe still cannot pass clearance.

The visual pairs, the depth scenarios and the `high-target-static-scene-cache`
benchmark load the garden without the cache and the depth fixture, and switch
both on through the app's router after the warmup. The warmup must outlast the
garden's loading waves, about three seconds: every late wave makes the cache
capture again. While the cache started with the page, such a capture could fail
the depth fixture, which runs once per page, or count as a recapture after its
transition. It could also cost the cache its first trial and the next 30
seconds. An uncached run waits as long as the trial takes, so both pictures of a
pair show the animals, the water and the leaves at the same age. Lifecycle,
layer and soak scenarios start the cache with the page, as players do.

Every invocation also writes a uniquely named `.runs.jsonl`
checkpoint file before sampling and appends each completed run outside its timed
window. Later setup failures preserve earlier raw evidence. Checkpoints are
partial evidence, not a passing acceptance report.

Fixed-time scenes seed each snow field independently from their fixed scene time.
Particle capacity, density, motion and normal live-scene randomness are unchanged;
paired captures compare identical flakes rather than unrelated random layouts.

The supplemental profiler observes the cache's own render-pass queries without
claiming the WebGL query slot. Its explicit `cache-owned-render-pass-v1` mode
uses the same timer/render boundary for legacy and cached frames and records
capture, hit and live-probe samples together. Only paired runs using that mode
can provide supplemental GPU comparisons. Absent, disjoint, invalid or undrained
queries stay inconclusive. The unchanged paired limits require five GPU pairs,
median GPU ratio ≤0.95 and maximum individual ratio ≤1.05, CPU median ≤1.05,
draw/triangle ratios ≤0.9, no program beyond those of the cache's own three
passes, at most four additional textures, visual mismatch ≤0.01 and P99 byte
error ≤8. Depth keeps match ≥0.96, leak ≤0.04 and three verified hits. A program
counts as the cache's when every cached run holds its sources and no uncached
run does: two runs of the same garden already differ by up to five programs. A
failed savings comparison remains a negative result even when the safe live
no-op passes its ownership checks. High rain and Medium snow pass since wet and
snowy ground is cached, with a median GPU ratio of 0.55 and 0.79 (Apple M4 Pro,
2026-12-23). A failure there can mean that this ground is drawn live again.

The observer also times cold, shadow-refresh and layer-change live renders,
but those diagnostic samples carry window `-1` and cannot enter admission or
advance its probe cadence. A legacy row polls the same timer and renders once
without registry, lighting, geometry or material signature scans. Its disabled
decision/replay metadata is reset while actual query/live counts and the resource
peak remain visible. Switching cache preference off releases both targets;
restarting keeps a monotonic benefit generation so pending pre-disable queries
cannot become evidence for a later probe.

`staticCacheEvidence` stores decision, budget, current/peak bytes, independent
terrain/prop layer states, weather values and resource receipts outside timed
windows. The target byte estimate already includes the 72 bytes of the two
replay triangles; do not add them again. All snapshots must fit the reported
per-device budget, and rejected probes must release their targets. Soak resource
growth is bounded to one program, four textures and two geometries after warmup.
Soak runs first retain a separate 60-second resource warmup, including lazy
first-use actor uploads. Every warmup witness must still satisfy cache role,
quality, weather, GPU decision and device memory checks. Its final fresh receipt
is the first measured soak receipt. The following full 60-second soak retains
the same resource-growth limits; warmup allocations are preserved in
`staticCacheEvidence.resourceWarmup`, rather than discarded or counted as leaks.
Lifecycle retains the canonical suspension/context requirements and adds cache
admission and resource witnesses before suspension and after restoration.
Every supplemental witness binds the original URL's cache role, quality setting
and scene mode to the committed scene and renderer diagnostics. Automatic
resolving to Medium must still prove the Automatic setting. Explicit legacy visual rows
must remain legacy; every cache row and weather phase must prove measured
admission with replay ready or a diagnosed live no-op with released targets.
A measured phase followed by a no-op still requires valid cache-owned GPU
queries. These local decisions do not themselves establish paired GPU savings.

Only supplemental URLs enable `staticCacheWitness=1`. Their hidden React
receipt records the exact weather inputs passed to `GameScene`, the accepted
transition request and its increasing revision. Each weather event must commit
that receipt before sampling; a non-cancelled dispatch is insufficient. Weather
visual rows additionally require actual cloud/rain/snow effect counters. Layer
rows require integrated snow to enter and return to sparse snow: high keeps the
dusting on the same ground pieces and in prop shells, and the other tiers draw
none. Frost must follow the resolved tier policy and clear. An admitted cache
must hold all terrain (`cached`), except in frost: the tops are then live
because of their sparkles, and the banks below them wear none and stay cached
(`mixed`). Without an admitted cache all terrain must be `live`. Low and
constrained frost's deliberate zero still needs the fresh cold input receipt.
Ignored events, stale receipts, wrong modes, legacy cache rows and missing
rendered effects fail clearance.
Automatic hardware witnesses are deterministic browser overrides for coverage;
they do not replace physical-device memory, thermal or GPU clearance.

Low disables grounding shadows, so its shadow registry has no registrations.
Supplemental resource snapshots reuse the canonical absent-registry policy only
when both the requested tier and the freshly observed runtime disable shadows.
The recorded `shadowPopulationPolicy` names that boundary; an empty shadow
exposure does not claim zero fauna. Enabled, unknown or mismatched shadow modes
still require valid population telemetry, and malformed counts always fail.
Actual fixture blocks/plants and fauna trajectories have separate witnesses.

The retained compiler copies source arrays and independently owned transform
buffers for each dispatched job. The optional versioned source-residency proposal
[#5068](https://github.com/gredice/gredice/issues/5068) was measured and rejected
without a production merge. Stock singleton packets borrow immutable source
geometry; multi-source aggregates own their compiled geometry and release it on
replacement or unmount. Layered caching owns its render targets and never
detaches or disposes live GLTF geometry.
