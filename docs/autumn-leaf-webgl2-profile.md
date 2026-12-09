# Autumn leaf motion on WebGL 2

**Keep the autumn-leaf shader candidate for review.** It reduced the leaf callback's median paired time by 83% and its upload volume by 99%. The repeated runs showed no consistent whole-scene CPU or frame-pacing change. Measured on 9 December 2026.

## Revisions and workload

- Baseline `f5583e5bd94e92a658f46257726846eb2c513fbf`, the fetched `origin/main`.
- Candidate `f27d5b3f8bdf96ef0398cdda54ba4f0c67da4b9c`, on `feat/webgl2-autumn-leaf-motion`.
- Both were optimized Next.js 16.5.0 production builds. They included the same local-only observation patch and the profile route reported each commit with `sourceDirty=true`. Next.js build IDs were `rzWKJBRtd8G81nCUYy7cn` and `QZYaseYgNmdV2EMIrTERF`. The branch contains the renderer implementation and fixture updates.
- The windy `dense-autumn` synthetic Garden used 31 Trees, 8 Bushes, wind class 2.4 at 235°, 2 November 2026, High, 1280 × 720 canvas and DPR 1. Adaptive High was off and the legacy static-scene path was selected in both builds.
- Each fresh browser context warmed for 100 rendered frames. Each run then measured 300 rendered frames with leaf time `8.5 + frame / 60` seconds, starting at frame zero. World-space camera and target translations were `[0,0,0]`, `[2,0,0]`, `[4,0,-2]`, `[-3,0,2]`, and `[0,0,0]` at frames 0, 75, 135, 210, and 255. The recorder compared the exact per-frame times, camera path phases, active leaf counts and gust counts. Every run drew 160 autumn leaves, with 84 gust frames and four gust leaves at the peak. The settled camera zoom was 50. All ten timings ended at 503 draws and 129,506 triangles. Nine also started there. The fifth candidate started at 504 draws and 129,706 triangles. The fixture also had an independent `fauna:birds` render lease.
- Run order alternated baseline–candidate and candidate–baseline. Timing sessions and separate upload/visual sessions acquired the shared `/private/tmp/gredice-garden-profile.lock`, recorded the owner, and released it when done.

## What changed

The vertex shader evaluates the authored fall and gust equations, including drift, height, tumble, size fades and the existing double-sided leaf lighting. The packed buffer contains emitters' spawn positions, seeded motion parameters and colors. Time, wind and gust progress are uniforms. The CPU still determines which emitters are in view, assigns the tier capacity between fall and gust leaves, and schedules live gust deadlines. A changed visible set, emitter origin, gust event or packed inputs can trigger one buffer upload.

## Device and metrics

Mac16,11 with Apple M4 Pro, 12 CPU cores, 16 GPU cores and 24 GB RAM. macOS 27.2.1 (26B131), Playwright 1.62.1, headless Chrome 158.0.8127.37 with native Apple Metal through ANGLE and WebGL 2. Both runs used the same display-independent canvas size and physical host with no CDP CPU throttle. Network-backed API and ingest paths were blocked for the synthetic fixture.

- **Effect CPU** is mean synchronous `AutumnLeaves` callback elapsed time. The wrapper starts after choosing the deterministic time and ends before Three.js submits the draw. Individual measurements are quantized by the browser timer.
- **Renderer main CPU** is the CDP `TaskDuration` thread-tick delta divided by rendered frames. It includes the rest of the scene and renderer-main work in the sample window.
- **Frame p95** is the nearest-rank p95 of consecutive frame callback start intervals. This is a pacing measure on this host. GPU execution time and display presentation latency were outside the capture.
- **Uploads** count typed data passed to WebGL `bufferData` and `bufferSubData` in a separate replay. The effect counts use the actual autumn-leaf buffer identity. Scene totals cover the same observed WebGL context.

The capture covers one hardware-accelerated desktop configuration. Mobile GPUs, Safari, battery behavior and GPU emulation were outside the device coverage. Component verification, when noted below, uses the repository's separate software-WebGL configuration.

## Matched timing

Each cell shows baseline → candidate in milliseconds per frame, except frame p95, which is an interval in milliseconds.

| Pair | Order | Leaf callback mean | Renderer main CPU mean | Frame p95 |
| --- | --- | ---: | ---: | ---: |
| 1 | Baseline → candidate | 0.0673 → 0.0100 | 3.238 → 3.245 | 18.4 → 18.5 |
| 2 | Candidate → baseline | 0.0653 → 0.0113 | 3.543 → 2.912 | 18.6 → 18.3 |
| 3 | Baseline → candidate | 0.0657 → 0.0133 | 3.504 → 3.555 | 18.4 → 18.6 |
| 4 | Candidate → baseline | 0.0627 → 0.0107 | 3.523 → 3.110 | 18.5 → 18.4 |
| 5 | Baseline → candidate | 0.0647 → 0.0133 | 3.485 → 3.679 | 18.4 → 18.5 |

The leaf callback was faster in all five pairs. The median paired saving was **0.0523 ms/frame (82.7%)**. Renderer main CPU had a median paired change of **+0.0077 ms/frame** (range −0.631 to +0.195). Frame p95 had a median paired change of **+0.1 ms** (range −0.3 to +0.2). The whole-scene measurements did not resolve a consistent change at this effect's size.

## Buffer uploads

Three additional 300-frame A/B pairs replayed the same workload with WebGL upload counters. Rows for the leaf pass were identical across repetitions.

| Per rendered frame | Baseline | Candidate | Median paired change |
| --- | ---: | ---: | ---: |
| Autumn leaf upload calls | 2.000 | 0.0167 | −99.17% |
| Autumn leaf bytes | 12,160 | 128 | −98.95% |
| Total scene upload calls | 9.273 | 7.283 | −1.990 |
| Total scene upload bytes | 19,655.73 | 7,617.55 | −12,036.27 |

In each 300-frame replay, the baseline submitted 600 leaf `bufferSubData` calls and 3,648,000 bytes. The candidate submitted one 7,680-byte update each at frames 0, 90, 135, 174 and 210, totaling 38,400 bytes. These frames correspond to the first replay pose, gust start, a camera move during the gust, gust end and a camera move after it. The other 295 frames uploaded zero leaf buffer bytes. Both builds had already allocated their leaf buffers during warm-up.

## Visual and behavioral verification

Native canvas images were taken at the 8.5 s quiet pose, 10.08 s gust entry, 10.7 s peak, 11.32 s fade, and 22.7 s in the next gust. High drew 160 leaves and four gust leaves in each active window. The Low check at 10.7 s drew 24 leaves with two gust leaves. Browser and GL error checks passed for the matched captures.

The fade pair was identical at 1280 × 720. The gust entry and second-window pairs differed in 27 and 28 pixels respectively. The initial peak images captured several tree crowns before their appearance had settled. After a 4.2 s settle, two repeat pairs differed in 231 and 201 pixels of 921,600, with 37 and 35 pixels exceeding eight RGB levels. The original candidate and its settled repeats differed in approximately 7,800 pixels, concentrated in crown patches. The settled side-by-side views show the same leaf placement, size and color at the captured gust phases.

The initial query-only reduced-motion check still drew four gust leaves on the baseline. Chromium's emulated reduced-motion preference preserved 160 falling leaves and suppressed gusts in both builds. A camera translation to target `[100, 0, 100]` reduced both leaf counts to zero. Both pairs were pixel-identical. Fixed-time poses held no autumn render lease, while the independent bird effect continued to request frames.

At a frozen 43,200 s, both builds drew 160 falling leaves and no gusts. The images differed in 244 pixels, with an average absolute channel delta of 0.0022 on the 0–255 scale. Shader time and seed inputs use GPU Float32 precision. The long-time witness covers a duration already used by a Garden viewer.

## Steam and wind leaves

Hold both shader migrations. At their maximum active populations, the existing callbacks averaged roughly 8–12 µs for steam and 0.3–2 µs for wind leaves. Those measurements include emitter visibility or view setup that a shader implementation would still need. Both effects have small, repeatable buffer traffic. The screen measured the existing loops, so it establishes the work available to remove before accounting for replacement GPU work.

| Effect | Active population | Mean callback time across three poses | Tagged uploads per frame |
| --- | ---: | ---: | ---: |
| Localized Steam | 8 emitters, 48 particles | 0.0083–0.0117 ms | 2 calls, 3,264 bytes |
| Wind Leaves | 10 leaves | 0.00033–0.0020 ms | 1 call, 896 bytes |

The secondary probe used the leaf candidate production build with the dense autumn-launch fixtures at High, with 1,280 × 720 WebGL 2, Chrome 158.0.8127.37 and ANGLE Metal. It set weather wind class to 4 in the local fixture response and held the test camera at zoom 17 to reach the eight-emitter cap. It warmed 60 frames at each of 6.7, 10.7 and 14.7 seconds of fixed scene time, timed 300 synchronous callbacks at each pose and then sampled 60 frames with WebGL upload tagging enabled. These batch timings estimate current callback cost on this host. Browser timer resolution is approximately 0.1 ms, so the means pool observations below a single tick. The batches supply no frame-pacing or mobile data. All three poses recorded the expected populations and zero WebGL or browser errors.

## Repository checks

- The matched Garden production builds compiled and passed their build-time TypeScript checks.
- Biome passed on the five changed source and test-fixture files. The game, Garden and WWW typechecks passed.
- `corepack pnpm --filter @gredice/game run test` passed all 3,572 unit tests. The first sandboxed attempt could not open the `tsx` IPC socket. The host rerun used the same package entry point.
- Nine existing autumn WebGL component tests passed on SwiftShader. They covered High and Low deterministic falling leaves, summer inactivity, shared gust caps, the live winter gust lease and deadline cycle, weather and reduced-motion suppressors, and bush spawn height in both rendering paths.
- `git diff --check` passed.

## Evidence and replay

The accompanying `autumn-leaf-webgl2-evidence.zip` contains per-frame JSON and CDP snapshots in `timing/` and `uploads/`, full-resolution matched images and scheduler receipts in `visual/`, `visual-calibration/` and `visual-resume/`, the smaller-loop measurements in `secondary-motion.json`, and the build and validation logs. The archived scripts reproduce the probe and summarize the raw samples. The branch includes this report and the runtime change.

To replay from a checkout with both revisions available, extract the evidence archive and export these paths and revisions. Use separate source directories for the two production builds.

```sh
export BASELINE_REVISION=f5583e5bd94e92a658f46257726846eb2c513fbf
export CANDIDATE_REVISION=f27d5b3f8bdf96ef0398cdda54ba4f0c67da4b9c
export PLAYWRIGHT_REPO=/path/to/baseline-source
export BASELINE_ORIGIN=http://127.0.0.1:3167
export CANDIDATE_ORIGIN=http://127.0.0.1:3168
```

Export each revision with `git archive`, apply `python3 instrument-autumn-leaves.py "$source_dir"` to each export and install with `corepack pnpm install --frozen-lockfile`. From each export, set `revision` to its commit and `port` to 3167 for the baseline or 3168 for the candidate, then build and start it.

```sh
env -u CI NEXT_PUBLIC_GAME_PROFILE_SOURCE_COMMIT="$revision" \
NEXT_PUBLIC_GAME_PROFILE_SOURCE_DIRTY=true \
NEXT_PUBLIC_GAME_PROFILE_COMPARISON_CONTRACT_VERSION=6 \
  corepack pnpm --filter garden build
corepack pnpm --filter garden exec next start --hostname 127.0.0.1 --port "$port"
```

Run the following from the extracted evidence directory, using a fresh output directory or keeping the original receipts separately.

```sh
./with-profile-lock.sh leaf-timing node capture-autumn-leaves.mjs timing 5
./with-profile-lock.sh leaf-uploads node capture-autumn-leaves.mjs uploads 3
./with-profile-lock.sh leaf-visual node capture-autumn-leaves.mjs visual
./with-profile-lock.sh secondary-motion node capture-secondary-motion.mjs
node summarize-autumn-leaves.mjs timing
node summarize-autumn-leaves.mjs uploads
node summarize-autumn-leaves.mjs visual
```
