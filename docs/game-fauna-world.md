# Fauna world

`packages/game/src/entities/animals/faunaWorld.ts` owns fauna presence and
debug state for one game root. Each `GameStateStore` creates one `faunaWorld`
and disposes it with the store, so two Canvas roots never share actors.

## Presence

Actors still report presence at their existing cadence
(`animalPresenceUpdateIntervalSeconds`, or the beach ball's 0.2 s cadence).
The report now writes into slot-stable packed storage (`x`, `y`, `z`,
`updatedAt`), not into the zustand store. Removed slots go on a free list, so
mount/unmount churn reuses storage and capacity grows only with the live actor
count.

Readers use one of two queries:

- `getSpeciesPresences(species)` returns cached, id-sorted membership with
  read-only live entries owned by the world. Reports update position,
  behavior, and freshness timestamps in place. The array is rebuilt only
  when an actor joins, leaves, or changes species, so even moving herds and
  settled-actor heartbeats do not allocate and sort a new herd per reader.
  Do not retain it as a historical sample: use `queryPresences` for detached
  point-in-time copies. A removed/reassigned actor's retained entry stops
  updating, and slot reuse never retargets that old entry to another actor.
- `queryPresences({ species, behavior, center, radius, now, maxAgeSeconds })`
  resolves spatial queries through a four-unit X/Z grid, then applies the
  exact 3D distance check. Avatar petting and beach-ball kicks use it.

Both keep the previous id ordering and freshness rules
(`freshAnimalPresences`, 3.5 s petting and 0.6 s beach-ball windows), so the
seeded target choices stay the same.

Cats and dogs no longer subscribe to presence or debug arrays through React.
They read dog, cat, and ground-bird state from the world only when they choose
a target, so a report from another animal no longer re-renders every cat and
dog.

## Debug snapshots

`reportDebug` keeps the latest entry per actor. While something observes them
(`observeDebugEntries()`, which the debug HUD calls), the world publishes
`animalDebugEntries` to the store in one sorted batch at most every
`faunaDebugPublishIntervalSeconds` (0.5 s), and only when an entry changed
semantically. Players without the debug HUD get no store writes. A report that
changes only the timestamp does not publish.
Removals during unmounts coalesce into one trailing write. Previously every
actor copied and sorted the shared array with its own store write.

`getDebugEntries()` exposes the live entries for in-scene consumers that must
not wait for the HUD batch.

## Instrumentation

`window.__grediceGameProfile.faunaWorld` receives coalesced counters after
membership changes, debug publications, and at most once per scene second of
reports: actor count, presence capacity, presence reports and queries,
membership snapshot rebuilds, presence read-view allocations
(`presenceViewBuildCount`), debug reports, published versus skipped debug batches, and
actors whose last record was removed.

`pnpm --filter @gredice/game benchmark:fauna` runs a CPU/allocation diagnostic
with 16, 128, and 1,024 actors, 600 simulation steps at 30 Hz, reports every
0.4 seconds, and interleaved per-actor herd reads. Input objects are reused to
isolate allocations inside the world. Read-view allocations must follow actor
lifetimes and membership arrays must follow membership changes; neither follows
the report or reader count. Timings are diagnostic, not browser/GPU or complete
simulation measurements. Cow herd readers also pass presence entries directly
to spacing helpers instead of allocating a second mapped object per neighbor.

The 2026-10-31 diagnostic used the identical benchmark against
`b2fb3af933197c4091ee75deec363af9aeebd0b0` and this implementation. Both produced
identical position/freshness checksums and report counts:

| Actors | Herd reads | Baseline membership array builds | Retained membership array builds | Retained entry builds |
| --- | ---: | ---: | ---: | ---: |
| 16 | 9,600 | 801 | 1 | 16 |
| 128 | 76,800 | 6,401 | 1 | 128 |
| 1,024 | 614,400 | 51,201 | 1 | 1,024 |

These counters establish allocation scaling for presence reads, not complete
simulation cost: herd filtering, neighbor-distance scans, species decisions,
renderer work, and allocations made by report callers are outside this probe.

Synthetic `/debug/profile/game` scenes disable authenticated garden queries
for every profile. The initial cross-tier/fauna capture otherwise made two
account requests per scene (current account and sunflower balance), producing
401/API/console failures even though the scene uses mock garden data. The
zero-request and zero-error profile gates remain unchanged.
`useCurrentAccount` enforces the scene flag centrally, including interaction
callers that omit an explicit enable option. An explicit caller disable still
wins; consumers outside a game scene retain their previous enabled default.

## Offscreen actors

Species previously disabled frustum culling on actor meshes (or relied on
bounds computed lazily from whatever pose the first test saw). Every actor was
therefore drawn and re-skinned even when far outside the camera.

`configureFaunaActorCulling` (through `useFaunaActorCulling`) re-enables
renderer culling for every non-instanced actor mesh. Each mesh gets an
object-level bounding sphere: its bind-pose geometry bounds scaled by
`faunaCullingBoundsScale` (1.75), so walking, hopping, and flapping poses stay
inside the sphere. An actor drawn as one skin has one such sphere around its
whole rest pose, so an actor at the edge of the view is drawn whole. The
furthest pose of any animation clip reaches 57% of that radius (the sitting
squirrel). Shared geometry bounds stay exact for raycasting. Three
applies the test to every camera and render pass, including outline masks and
static-cache captures, so there is no second visibility model to keep in sync.
Actor meshes do not cast shadow-map shadows; projected grounding shadows are
registered separately and are unaffected.

The helper also chains `onBeforeRender` to record whether the actor was
submitted. Cows, farm animals, rabbits, dogs, and birds call the returned check
once per frame and skip their rig pose functions while the actor was not
rendered. Behavior, pathing, movement, presence, and debug reports keep
running on absolute scene time, so an actor that returns to view is where its
simulation says it is. It shows its last pose for at most one frame inside the
culling margin, then resumes posing. The pose functions skipped are pure rig
writes, with no sounds, random draws, or runtime mutations. Species whose pose
work is interleaved with behavior or animation-mixer events keep posing and get
the render culling only.

`actorPoseUpdateCount` and `actorPoseSkipCount` in the `faunaWorld` profile
stats show how much pose work slept.

Hidden documents and offscreen canvases are still suspended by the runtime
scheduler, which consumes the clock gap on resume. Fauna therefore never
fast-forwards after a hidden period.


### Shadow membership reporting

The grounding-shadow registry tracks membership separately from frequent transform
updates. Registrations, removals and overflow changes publish their structural
counts with the current instance-buffer update; motion statistics keep their
250 ms reporting interval. Simulation, shadow matrices and frame ownership retain
their existing clocks. This prevents the garden-switch readiness check from waiting
for stale species counts after the new buffer is already rendering.

A real WebGL regression holds only its isolated reporting-test clock inside that
interval. It requires matching first-submitted instance counts, triangles, matrices
and published species through additions, removals and slot reuse, while motion-only
statistics remain throttled. Before the correction, the positive two-instance draw
still reported one species. Canonical performance captures continue using their
original clocks, settle period, sample windows and numerical gates.

## Shared simulation and rendered poses

### One draw per animal

An animal model has 15 to 37 rigid parts. On WebGL `acquireRigidFaunaSkin`
(`animals/rigidFaunaSkin.ts`) draws all its opaque parts as one skinned mesh.
`useFaunaActorCulling` does this for every species that passes its glTF scene
as `rigidSource`:

- Every part keeps its node and becomes one bone. The rig code, the animation
  mixers and lookups by name pose the same nodes as before. The part itself
  is hidden, and the skin reads its transform when it is drawn. Hiding a
  pivot still hides the parts below it.
- Colour, roughness and metalness are stored per vertex. Parts that differ in
  another material value, in received shadows, render order or layers get a
  skin of their own. The butterfly has two, because its wings receive no
  shadow.
- Transparent wings, mirrored parts, textures, vertex colours, custom
  shaders, shadow casters, parts with child nodes and parts with their own
  render or raycast callback keep their own draw.
- Pivots scale unevenly while an animal breathes. Three transforms skinned
  normals like directions, so the skin's shader uses the cofactor matrix.
- The pointer still hits the authored parts. The skin's raycast asks each of
  them, and the hidden parts do not answer on their own, so every hit is
  reported once. `Box3.setFromObject` also reads only the parts.
- The skin joins the detail tiers of its parts and fades as one model. Parts
  of up to 60 triangles keep their authored shape there, because a glint that
  is thinned on its own sinks into the eye it sits on.
- Live actors of one model and colouring share a geometry, and equal surfaces
  share a material. The last lease disposes both. The glTF stays borrowed.
  Cleanup restores visibility and raycasts before a StrictMode replay.
- A drawn skin marks the culling observer, so pose sleeping still follows
  what was submitted.

Set materials and visibility before the hook's layout effect runs. A part
that later changes its own material, geometry or visibility must stay out of
the skin: give it a render or raycast callback, or toggle a pivot above it.

Native WebGPU, the opaque renderer comparison and the previews that copy or
fade an entity (`EntityPreviewContext`) keep `acquireRigidFaunaBatches`. It
joins opaque siblings with equal materials below named pivots. The dog, frog
and bat name none and draw part by part there. Slugs always do, since each
one fades its own materials.

Measured on 2026-12-23 on an Apple silicon Mac with headless Chromium (ANGLE
Metal), before → after. Both production builds ran in one browser and rendered
the main pass in turns, because the time of a light view measured on its own
depends on the processor clock. Frame is the time per frame while the GPU stays
busy:

| Scene | Draws | Animal draws | Render on the CPU | Frame |
| --- | ---: | ---: | ---: | ---: |
| Default garden, phone view, 390 × 844 | 137 → 47 | 96 → 6 | 0.32 → 0.20 ms | 0.84 → 0.48 ms |
| `high-target` High, 2560 × 1440 | 274 → 141 | 148 → 15 | 0.91 → 0.63 ms | 8.67 → 8.17 ms |
| `fauna-heavy` High, 2560 × 1440 | 545 → 167 | 402 → 24 | 1.47 → 0.69 ms | 7.14 → 6.03 ms |

These scenes draw everything (`staticSceneCache=legacy`). A frame that reuses
the static scene cache goes from 217 to 66 draws in `high-target` High and from
510 to 132 in `fauna-heavy` High.

Triangles rise by 3 to 10%. An animal at the edge of the view is drawn whole,
and its smallest parts keep their authored shape at every tier. Three uploads
the bones between two draws. Uploading them before the pass gave no consistent
gain.

The unit tests load every animal, pose it with uneven scales and compare each
drawn corner with the authored part. `rigid-fauna-batches.spec.tsx` compares
authored and merged pixels in Low, Medium, High and Automatic through
articulated poses, uneven pivot scales and day and night light. Its four
animals go from 97 draws to 5 with the same triangles and a largest channel
difference of 1. A skinned vertex rounds differently, so on CI's software
renderer one pixel moves where two parts cross. Run it with
`playwright.webgpu.config.ts` as well to cover the batches.

### Simulation and poses

`FaunaRuntimeProvider` owns one retained dispatcher per Canvas. All current
species and the beach ball register their existing behavior/path/movement
callbacks with `useFaunaFrame`. Registration order stays stable across React
updates, and unmount removes the callback and its retained transform buffers.
The existing semantic fauna owners and SceneTime visibility policy admit frames.

Garden route searches use a shared, dedicated Web Worker in the browser. The
first ambient request starts it during idle time. Queued interactions go ahead
of ambient work. Squirrel habitat preparation also yields between candidate
searches to let an interaction run or a canceled preparation stop. Squirrel
runtime searches can reuse the worker's most recent immutable blocked-cell and
surface snapshot. A new pair of arrays or a new worker replaces the snapshot.

Actors apply completed routes on a simulation step. A terrain revision cancels
pending work and prompts followers to stop or replan from their current
positions. Habitat and inspection requests retry transient worker failures with
bounded backoff. Manual avatar movement and collision checks run with input and
rendering.

Simulation uses the existing 30 Hz ambient cadence in every quality profile.
It has one stopped clock facade per root, exposing each fixed step's absolute
scene time without changing R3F's render clock. A dropped frame has bounded
movement work while absolute cooldowns and deadlines remain current. Resume
discards accumulated movement work; SceneTime already excludes hidden wall
clock gaps and bounds the first resumed frame.

Actor root position, quaternion, scale, and exact Euler representation/order have retained previous/current
simulation snapshots. Rendered frames interpolate them with at most one
simulation step of latency. Simulation restores its authoritative transform
before making the next decision. Preserving Euler state keeps yaw-only species
updates correct through turns past 90 degrees. Interpolation never feeds back into
pathfinding, herd spacing, random choices, or collision physics. Placement and
external effect changes reset the snapshots; first mounts and large teleports
snap to their destination. The ball retains its motion and rolling-child
transforms separately.

`useFaunaAnimations` keeps lazy clip bindings and disposable mixers in a
central animation phase. The squirrel retained mixer joins this same phase.
Every registered mixer runs before every manual pose, including actors mounted
after the scene starts. `useFaunaRenderFrame` keeps rig posing, projected
grounding shadows, and visual/debug consumers on the actual rendered cadence,
including 60 Hz interaction. Simulation runs at R3F priority -100, the central
mixer/manual-pose phase at -25, and the grounding-shadow batch at -10. These
negative priorities preserve automatic rendering. Cow and farm gait distances
use the same interpolation fraction as their root transforms. Their manual
poses retain time, damping delta, behavior, locomotion and gait together; the
visual sample advances monotonically with the presented root, while decisions
and deadlines keep absolute scene time. Mounts, placement teleports and resume
snap root, gait and pose together with bounded deltas. A moving-path restart
keeps the old gait at the old presentation sample and blends the shortest cycle
phase toward the new path. Presence is
published from authoritative fixed-step transforms; debug and shadow views use
rendered transforms. Renderer culling and the existing pure-pose sleep checks stay
in place. Population deadlines, spawn functions, species counts, sounds,
weather policies, homes, and behavior helpers are unchanged.

The profiler exposes `faunaSimulation`: registered simulation/visual callback
counts, fixed-step count, and rendered-frame count. Reporting is coalesced to
one update per scene second. Each active Canvas owns a snapshot; profile
counts sum the active roots, expose `rootCount`, remove a root's counters on
unmount and clear the snapshot when the last root leaves.

## Validation contract

`faunaSimulation.unit.ts` verifies 30/60 cadence independence, smooth transform
interpolation, authoritative simulation inputs, semantic placement updates,
root isolation, registration cleanup, bounded dropped frames, and resume.
`faunaBehaviorParity.unit.ts` compares six-minute seeded decision/deadline
traces from the existing species behavior functions against direct legacy
30 Hz callbacks at both render cadences. The witnesses cover all animal
families, each farm species, day/night and bad-weather behavior, and avatar
attention/following. These domain traces do not substitute for real WebGL
movement/interaction/visual captures and the unchanged cross-tier performance
comparison. Existing species spawn, navigation, pose and lifecycle tests remain
required.

The Chromium WebGL `fauna-runtime.spec.tsx` witness uses a real moving clip,
then applies a manual bone pose and reads the grounding-shadow instance matrix
after the root submits a frame. It checks initial and late mounts, garden and
detail-toggle remounts, smooth gait/root samples, and suspension/resume of one
of two independent roots. The focused witness passed against the production
Scene providers. Local validation for this migration also passed the complete
2,051-test game suite, game and garden typechecks, and changed-file Biome checks.
The integrated production capture remains the evidence for performance; the
phase fixture does not claim those measurements.

BeachBall is a separate interactive prop, outside the 17-species trajectory
matrix. The same normal CI spec mounts its real GLTF component and checks both
the avatar kick command and an actual pointer raycast. After submitted frames it
reads the moving root, rolling rotation and grounding-shadow instance matrix;
the ball must visibly move, roll and reverse at the garden boundary while its
shadow follows in the same frame. Offscreen suspension retains the full sample,
resume keeps each observed displacement below 0.25 m, natural rest releases the
motion lease, and removal clears presence before final root cleanup. This is
actual Scene lifecycle and interaction coverage, separate from the bounce unit
tests for normalized kicks, collision/tunneling, bounds and terrain heights.

`fauna-trajectory.spec.tsx` separately mounts the real production actor
components, habitats and model assets in day, night and autumn post-rain
scenarios. Its manual frame driver records each submitted WebGL frame over
24 seconds at 30 and 60 Hz, including actual model transforms, joint samples,
visible species counts, stable actor identities and mounted species debug
transitions. Model readiness requires the actual expected initial model
population. Every Bone/Pivot records local position, quaternion and scale;
there is no joint truncation. A ten-second hidden interval checks manual replay
gating, timer/store stability and no elapsed-time backlog on resume. This
manual driver suppresses automatic frames, so canonical production lifecycle
captures remain the authority for scheduler suspension and resume. The fixture releases
one fixed preparation interval for Canvas measurement and waits for the
post-rain slug population to mount before starting its replay.

Both baseline and candidate capture the complete three-scenario × 30/60 Hz
matrix using the identical fixture/driver SHA-256 and record each checkout's
source commit. The old 30 Hz schedule is the behavior and population reference:
candidate 30 Hz must preserve its actor identities, counts, behavior/target/path
transitions, root transforms and complete joint poses. Root trajectories account
for the designed one-step presentation delay; each joint component has only its
own local one-step baseline motion allowance. Static channels stay exact even
when another axis or later phase moves. Mounts and large semantic teleports snap
immediately, and antipodal quaternions describe the same orientation.
Native action command plans are also bound directly to the normative 30 Hz
reference. Executed manual pose inputs are compared at their corresponding
presentation sample. When legacy culling never invoked a helper on that sample,
there is no legacy argument object to compare; the report names that input
coverage boundary. It does not infer arguments from a later call or run the old
helper before culling. Complete joint poses, frozen source bodies and the
independent clock/recurrence checks still apply to those frames.

Candidate 60 Hz uses that same authoritative 30 Hz seeded schedule. Endpoints,
presence and action commands match candidate 30 Hz; render midpoints interpolate
roots and retain the same fixed-step behavior targets. A population timer may
mount a new actor between steps, but its first authoritative movement/presence
waits for the next simulation boundary. A newborn butterfly retains its authored
zero root scale while its runtime is still null; its rig can already apply the
initial flight pose at the current render clock. The witness records the actual
actor ref, local transform and world matrix, and reads world scale from matrix
basis lengths. Three r186's singular-matrix decomposition otherwise reports unit
scale for this collapsed, hidden root. The newborn boundary requires zero scale
and no simulation/presence receipt; it never substitutes a later flight runtime
for the actual null input. The legacy 60 Hz replay remains an
explicit diagnostic of the previous cadence-sensitive decisions and births.
Preserving those different legacy 60 Hz schedules is not the fixed-step migration
claim. Interactive 60 Hz leases are supported by the production scene scheduler.

The supplemental Vite plugin runs only with an explicit reference replay. It
loads the original 13 manual pose functions and their dependency bytes from
commit `54278326213053ce318c7ea071c8bb94cb6d5257`, checks their hashes, and executes
them on persistent independent cloned rigs. It also replays native GLTF action
commands and mixer phases on separate cloned rigs. Every observed model root,
bone, pivot and immutable Dog/Rabbit visual wrapper has complete position,
quaternion and scale checks, enumerated coverage and a digest binding the checked
poses to the output frames. The manual recurrence precision is `1e-10`.
Recorded pose inputs, fixed-step/presence receipts, action commands and clock
policies make the 60 Hz target and phase boundary auditable. Cow/Farm poses use
the coherent delayed time/state/gait sample; other manual poses and GLTF mixers
use render time and render delta. The Butterfly nullable initial-flight adapter
is the sole intentional manual body change; its independent calculation is the
original nonnullable flight body. The `design/party-game-style` branch also
changes three manual poses on purpose: the butterfly flaps its wings about
`rotation.z` instead of `rotation.y` (the redesigned wing panels hinge along
the body), and the cow and rabbit breathe with the shared volume-preserving
stretch from `scene/idleBreathing.ts`. The cow's graze pose changed on
purpose again in #5922: `updateCowPose` pitches the neck and head less and
also moves the neck pivot down and forward (`cowGrazePose`). A reference
replay against the commit above should flag those poses; it has not been
run on either change. #5921 changes the actor scales of the cow, chicken,
goat, sheep, cat and rabbit, so the recorded actor and `@visual` world
matrices change; their gait cycle distances, so the walking poses per
distance travelled change; the cat's walk clip ceiling; and the dog's night
rest, 0.07 nearer the door. A reference replay would flag these too. It was
not run; the ordinary mode skips all six captures. World transforms come from each authoritative
actor group, with fixed wrappers recorded separately as `@visual` and all GLTF
roots as `@model`.
It does not alter canonical profiler thresholds or report production FPS.
The receipt freezes the initial checkout commit, tracked Game/JS source bytes,
all eight witness files, browser configuration and asset-server environment,
then checks them again after capture. The candidate must be clean; an isolated
legacy reference permits only the named witness files and browser configuration
addition. Source edits during capture invalidate the report.
The dedicated configuration isolates oracle-enabled Vite output from ordinary
component tests and uninstrumented runs. Playwright's source-timestamp cache
does not include the plugin environment; sharing that cache can otherwise run
unwrapped pose functions and correctly fail the independent pose witness.

Run the same fixture files in isolated baseline and candidate checkouts with
an existing production asset server; keep the canonical profiling checkout
untouched:

```bash
GREDICE_GARDEN_BASE_URL=http://localhost:3917 GREDICE_PLAYWRIGHT_REUSE_SERVER=true FAUNA_TRAJECTORY_MODE=baseline FAUNA_TRAJECTORY_OUTPUT=/tmp/fauna-baseline.json pnpm --filter garden exec playwright test --config=playwright/fauna-trajectory.config.ts --project=chromium-webgl --workers=1
GREDICE_GARDEN_BASE_URL=http://localhost:3917 GREDICE_PLAYWRIGHT_REUSE_SERVER=true FAUNA_TRAJECTORY_REFERENCE=/tmp/fauna-baseline.json FAUNA_TRAJECTORY_OUTPUT=/tmp/fauna-candidate.json pnpm --filter garden exec playwright test --config=playwright/fauna-trajectory.config.ts --project=chromium-webgl --workers=1
node --test apps/garden/scripts/fauna-trajectory-contract.unit.mjs
```

The full trajectory replay is explicitly enabled by baseline mode or a matching
`FAUNA_TRAJECTORY_REFERENCE`. Ordinary CI skips those six supplemental captures,
because an unreferenced candidate cannot establish the frozen behavior and pose
source provenance.
CI still runs the real mixer/pose/two-root lifecycle fixture and the negative
trajectory-contract cases through Garden's `test:profile` command.

The contract tests reject population loss, nonfinite transforms, missing GPU
receipts, incomplete scenario/cadence grids, fixture drift, changed targets,
stepped interactive movement, common wrong orientation/scale, nonfinite or
altered joints, missing independent joint coverage, wrong pose clock phase/rate,
changed midpoint targets, altered native action plans, and hidden elapsed-time
replay. The hidden timer/store replay has the explicitly limited manual-driver
scope; canonical production lifecycle captures prove real suspension scheduling.

Each actor is one draw on WebGL (see
[One draw per animal](#one-draw-per-animal)). Instancing the skins of one
species would only help a scene with many actors of the same species and needs
its own measured justification.

## Integrated fauna acceptance, 2026-11-02

The complete canonical symmetric 2×2 comparison passes for rigid fauna batching:
344 measured comparisons and 42 invariants, zero reproduced regressions,
zero unresolved replications, and `diagnostic: false`. Each of the four bundles
contains all 39 canonical runs. The public comparator uses its existing clocks,
windows, scene/quality controls and numerical gates without partial, same-source
or legacy-scheduler waivers. Early switching screenings remain in the reports;
they did not reproduce under the unchanged confirmation contract.

| Profile | Steady draws before, two bundle medians | After, two bundle medians |
| --- | ---: | ---: |
| Low | 281.3 / 283.9 | 239.8 / 240.2 |
| Medium | 288.4 / 287.9 | 246.8 / 246.3 |
| High | 284.7 / 285.1 | 244.1 / 244.2 |
| Automatic standard | 287.9 / 287.9 | 246.8 / 246.8 |
| Automatic constrained | 278.7 / 279.0 | 241.5 / 241.5 |
| Fauna-heavy High | 599.1 / 599.2 | 564.2 / 564.1 |

The current-renderer control is `62b0635eb9b42baeab6058aa90c51f2b0c057e2a`;
the candidate and common profiler are
`ca6627d9e5147d5dd19911c3253aca4f0915be80`. Both use Node 26.12.1,
pnpm 12.16.1 and the same installed 30-workspace dependency graph,
environment-file hashes and production assets. Native Chromium uses ANGLE Metal
on an AC-powered Mac16,11. The later observer-exception guard changes only
failure handling for optional diagnostics; its regression test preserves deadline
delivery, counters and reconciliation. The measured rendering path is unchanged.

The independent legacy witness covers all 17 species across six 24-second
day/night/post-rain captures at 30/60 Hz: 40,934 actor samples, 257 decisions and
1,286,523 joint samples. Root-position error is below `1e-12`; existing per-joint
phase budgets and independent frozen-helper precision remain unchanged. Five
resolved-profile paired pixel cases preserve articulated poses and projected
shadows. Manual hidden replay and real canonical lifecycle evidence retain
their separate scopes.

The canonical lifecycle active/restored GPU metrics and seven switching
ScriptDuration metrics remain equally unavailable in both subjects: nine metric
groups, 27 sample identities and 108 availability entries across the four pairs.
They are retained as unavailable; no measurement is invented. The native raw
bundles, full comparisons, source guards, plans and trajectory reports are
retained outside Playwright scratch output under
`~/.local/state/gredice/issue-4715/2026-11-02/`.

This clears fauna integration in #4720. The separate authored-material comparison
still rejects first-fauna visibility latency and final-High GPU p95 in #4721;
it does not clear #4715. Physical-device clearance remains separate in #4344.
