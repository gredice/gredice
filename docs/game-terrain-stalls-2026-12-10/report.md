# Dense cold Ready and synchronous ramp stalls

Measured on 10 December 2026 on the isolated `feat/garden-terrain-stalls` branch.

| Build | Source revision |
| --- | --- |
| Replayed production control | `f5583e5bd94e92a658f46257726846eb2c513fbf` |
| Previous five-packet candidate | `e6200d21cc764ee251c744a05a04e0caa8539607` |
| Coverage lookup and cold color-link trial | `5002995152b8182ef590375d2a0cdb2ecab287ce` |
| Three-packet candidate | `a67da7347c58e31220399f1a671c0ccb6795313f` |

## Decision

**Improvement on the matched production fixtures.** The three-packet candidate finished all ten timed ramp edits below the 50 ms Long Tasks threshold, kept edit compilation synchronous, and reduced median time to the first geometry revision and to settlement. Median dense cold Ready was 44.7 ms earlier, with one late outlier. Usability improved in every dense cold opening, cold shore opening and warm switch. The switch and cold shore paired gains were 63.7 and 158.8 ms. The candidate is ready for review on the evidence below.

## Ramp stall trace

The previous five-pair run produced three edit long tasks of 50–51 ms on the candidate and none in the control. Two new pairs of separate Chrome traces reproduced three of four candidate edit tasks over 50 ms. The candidate's longest tasks were 54.05, 51.80 and 64.92 ms with 9.18, 9.50 and 16.25 ms of sampled terrain work within those tasks. The paired control tasks were 40.82, 43.92 and 41.78 ms with 2.57, 2.22 and 2.50 ms sampled in terrain. The task started 11–16 ms after the command on both builds. R3F layout/render work included coverage and face hiding in `GreedyBlockMesh`; the compile and unpack stages completed within the task. Candidate edit commit notifications fell from 11–12 to 9–10 across the measured window. The stalled tasks ended before the only reproduced ≥2 ms edit driver wait on cold, and the warm reproductions had no measured ≥2 ms edit driver waits. The evidence points to more work per early React/R3F task.

The first prior cold trace had already identified the same path. Its 56.19 ms candidate task contained 12.31 ms of sampled surface work, including 9.76 ms of neighbor removal and 6.13 ms in `isBlockFaceHidden`. The prior warm candidate task contained 8.15 ms of surface mesh analysis, including opaque and water work. The separate 13.5 ms warm grass program log happened after the longest task.

## Dense cold Ready trace

In the previous five clean pairs, first drawable receipt moved 24.0 ms earlier and first receipt to the Ready poll grew 36.9 ms. Receipts immediately before and after the poll shifted 52.1 ms and 43.8 ms later. Four of five candidate runs had a 50–94 ms main-thread task that ended on the receipt immediately before Ready. The Ready observation was 52.7 ms later at the paired median, range −89.7 to +156.8 ms. Dense cold usability improved 47.7 ms at the paired median. The visibility and completion markers describe different events.

In the archived late-Ready trace, confirmation was requested at +1933.4 ms. Its next renderer receipt was the exact Ready frame at +2036.1 ms, and the poll appeared 8.7 ms later. The renderer task from +1941.9 to +2035.9 ms included about 32 ms of first-use shader status/log work in the shadow pass and 41 ms in the color pass. ANGLE linked those programs during the same draw. Observed buffer uploads were around 0.3 ms. No substantial terrain compile ran in that interval. The control had no exact Ready telemetry.

Two fresh dense cold traces and an expanded shader-ID probe gave previous candidate minus control Ready deltas of −6.1, −16.0 and −40.7 ms. The original timing regression did not reproduce under the tracing workload. First-use waits still appeared for bird body/belly color variants, instanced stock planks and palette variants, and depth shaders. The stock and bird variants also waited in the control. The expanded run observed all eight planned models resident at the first qualifying candidate frame. The timing regression is therefore attributed to confirmation-frame shader work in the archived long case, with variable startup and pass composition across runs. The diagnostic does not establish a fixed cost unique to the previous candidate.

## Candidate

The first trial retained the five-packet immediate publication budget and synchronous edit compilation. It projects boundary triangles using scalar components and one set of bin bounds. It shares queries across faces against the same immutable neighborhood snapshot, including misses. The existing blocker order, polygon subtraction and epsilon are preserved. Weak ownership releases the lookup when the snapshot retires.

For a first reveal, when required model assets and suspensions settle, start up to eight pending color links on an already scheduled covered draw. Borrow real draw objects through the existing startup prewarm path. Skip material slots where an earlier asynchronous compile is still polling. The final confirmation still draws the whole scene with the existing shadow pass, shader diagnostics and fallback deadline. The change starts links before first use inside the existing confirmation cycle. Default depth programs continue linking through Three’s shadow pass. The retained-canvas switch continues through its existing shadow-verified confirmation.

The five-packet trial advanced the dense cold Ready median by 82.3 ms and the first receipt-to-Ready interval by 30.0 ms across its five pairs against the control. Control timings varied between sessions, so the two trial gains are not a direct comparison. One pair still took 154.7 ms longer to become usable despite reporting Ready 145.8 ms earlier. Cold/warm edit settling improved 8.8/10.8 ms, with 50–53 ms tasks in three of ten candidate edits and none in the control. The cold and warm source-mapped candidate edit tasks were 54.9 and 49.8 ms. The candidate had no measured driver waits in those edit windows, despite on-time synchronous compilation. The original stall mechanism remained.

The first trial’s dense diagnostic showed a `Material.ColorPaletteMain` program link on covered frame 16, 36.0 ms before first binding on confirmation frame 17. Its program-log call took 0.3 ms. The matching control shader linked and entered the program-log call together, with 8.5 ms in that call. One `BirdSmall.Body` variant also gained 56.7 ms of link lead. Other bird and planks variants still linked on first use and cost about 8 ms each. The covered draw opens useful lead time for some exact color variants. Material arrival and pending scene work still affect each reveal.

The second trial keeps both changes and reduces immediate publication from five packets to three. On this seven-packet ramp, the other four fit the normal one-frame batch ceiling. Every eligible packet still compiles synchronously. The per-packet 4,096 and cumulative immediate 8,192 source triangle ceilings are retained. The renderer receipt reports geometry revision advancement. The fixed camera check assesses actual terrain and water appearance separately.

## Matched production profiles

Five production pairs used the retained control bundle on port 3181 and the final candidate on port 3182. Build order alternated. The byte-identical timing harness used a new browser instance per subject and a new context for cold starts. Warm runs reloaded in the same context. The medium-quality run fixed the camera, fixture, clock, viewport and network shaping. Both builds had the same variant fixtures and loading contract. The warm dense page switched to the high-target garden on the retained canvas and exercised picking. The shore profile rotated the grass ramp immediately beside the x=0 chunk seam and shallow water channel.

Each cell shows control → candidate medians with the median of the five within-pair changes in parentheses. A complete matching frame has idle compiler and geometry queues, zero packet fallbacks and current shadows. Usability also requires an uncovered canvas with picking active. Ready is the harness’s animation-frame observation of the canvas marker. A qualifying renderer receipt can precede that observation. Draws and triangles come from the qualifying frame and can include different shadow and cache passes.

| Opening or switch | Longest task, ms | Ready marker, ms | Complete, ms | Usable, ms | Draw calls | Triangles |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Dense cold | 139 → 140 (+1) | 1988.8 → 1944.1 (−44.7) | 2185 → 2080.5 (−77.3) | 2185.7 → 2093 (−70) | 430 → 426 (−6) | 113326 → 113462 (+138) |
| Dense warm | 82 → 84 (+1) | 928.6 → 919.1 (−8.7) | 930.9 → 917.7 (−14.8) | 933 → 920.1 (−15) | 422 → 422 (0) | 114800 → 114658 (−70) |
| Warm dense to high-target | 100 → 103 (+4) | 669.2 → 683 (−3) | 743.8 → 675.5 (−63.4) | 750.5 → 685.4 (−63.7) | 355 → 378 (+22) | 97786 → 101752 (+2970) |
| Fauna-heavy cold | 132 → 135 (+1) | 2302.7 → 2265.3 (−62.8) | 2299.5 → 2261.4 (−56.4) | 2303 → 2265.5 (−62.7) | 673 → 672 (0) | 168388 → 168456 (+1716) |
| Fauna-heavy warm | 139 → 141 (+6) | 1040.8 → 1031 (−9.8) | 1089.4 → 1077.3 (−12.1) | 1090.4 → 1079.4 (−11) | 696 → 695 (0) | 168196 → 168434 (+2) |
| Shore fixture cold | 137 → 137 (+1) | 1976.2 → 1919.2 (−44.4) | 2196.2 → 2046.5 (−149.7) | 2210.6 → 2050.4 (−158.8) | 131 → 125 (−5) | 10706 → 10390 (−316) |
| Shore fixture warm | 74 → 74 (0) | 913.4 → 899.2 (−9.6) | 1014.4 → 999 (−20.2) | 1018.7 → 1010.4 (−20.1) | 125 → 126 (0) | 12822 → 12888 (0) |

| Ramp edit after | First edited-sequence frame, ms | First advanced geometry, ms | Settled, ms | Longest task, ms | Largest frame gap, ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Cold opening | 74.1 → 65 (−9.1) | 85.6 → 65 (−26.6) | 99.2 → 91 (−6.5) | 0 → 0 (0) | 40 → 35.4 (−5.1) |
| Warm opening | 62.1 → 59.2 (−2.9) | 75.9 → 59.2 (−16.7) | 86.3 → 70 (−13.1) | 0 → 0 (0) | 35 → 41.1 (+1.2) |

The dense cold Ready median improved 44.7 ms in four of five pairs (−57.8 to +173.0 ms). First drawable receipt moved 35.5 ms earlier at the paired median and first receipt-to-Ready moved 13.4 ms earlier. In the late pair the first receipt already trailed by 109.7 ms and the post-receipt interval added 63.3 ms. Usability was still 82.9 ms sooner in that pair and improved 3.4–163.4 ms across all five. Switch usability improved 40.2–103.1 ms in all pairs. The first target receipt rose 10.1 ms and the longest switch task rose 4.0 ms at the paired median. The earlier settlement more than offset those changes for usability. Fauna warm longest task rose 6.0 ms and usable time improved 11.0 ms at the paired median.

First advanced geometry improved in all five cold edits (1.7–34.3 ms), and in four of five warm edits. Cold settling ranged from 32.0 ms sooner to 7.0 ms later, with a 6.5 ms paired gain. Warm settling improved 3.7–31.6 ms across all five. The largest warm edit frame gap rose 1.2 ms at the paired median, range −10.6 to +22.7 ms. The Long Tasks API reported zero tasks of 50 ms or more in both builds across the twenty edits. The complete edit frame drew a median 127 → 131 calls cold and 130 → 130 warm. All 60 measured page navigations completed with zero captured browser exceptions or compiler worker failures.

[Per-pair timing and ranges](./timing-summary.json) · [Five-packet trial](./five-packet-timing-summary.json).

## Reveal, edit, and visual checks

The final dense cold diagnostic submitted Ready on frame 20 at +2019.9 ms with geometry and shadow revisions both 85 and no shadow update pending. That exact frame still had 90 optional geometry updates queued. The poll observed Ready at +2028.9 ms versus +2048.9 ms on the control. `Material.ColorPaletteMain` linked at +1950.5 ms during a covered frame and first bound at +2006.2 ms. Its program-log call was 0.4 ms. The same control variant linked at +2022.6 ms and immediately waited 8.3 ms in the log call. These are native renderer-thread wall times, distinct from GPU execution.

The retained-canvas switch prepared confirmation after frame 50. Its next receipt was exact Ready on frame 51, 6.6 ms after the first attempt, with geometry and shadow revisions 266/266, nine optional updates pending and no pending shadow refresh. DOM exposure followed that receipt by 11.0 ms and the Ready poll by 11.1 ms. The switch receipts immediately before the Ready poll had current shadows in five of five final timed pairs, versus zero on the control. The nearest later receipt was current in four of five, versus zero on the control. Optional geometry commits can advance the revision after exposure. All exact candidate opening witnesses also showed current shadows and no shadow update pending.

The placement probe switched with two outgoing shadow casters active. The first incoming receipt reported zero active displayed-garden placements. Exact Ready frame 57 had geometry and shadow revisions 282/282, idle geometry and no pending shadow work. The probe retained the canvas, then became usable at +700.0 ms. Picking reported five queries and zero stale-version rejections.

The edit diagnostic recorded seven synchronous compiles in both cache states, three immediate materializations (1,256 source triangles total) and four queued unpacks. No edit used the worker. Compile stage totals were 0.8 ms cold and 0.9 ms warm. The longest traced edit tasks were 46.40 and 45.83 ms cold/warm, versus 42.31 and 42.68 ms on the control. Sampled terrain work inside those tasks was 5.13 and 4.97 ms, versus 2.51 and 3.02 ms on the control. The traced stalls in these tasks were main-thread work. Native calls were timed separately. The cold trace still recorded 28.2 ms of native driver calls and 7.0 ms of uploads before edit settlement, including first use of instanced grass after the immediate materializations. The warm trace recorded no driver calls at the profiler’s reporting threshold and about 0.2 ms of upload work. The render-window results and trace tasks are reported separately because the diagnostic instrumentation can alter frame timing.

The dense opening did not dispatch fused terrain jobs in the diagnostic. The switch dispatched one. Its fused terrain job used 0.1 ms packing, below timer resolution posting, 6.0 ms worker compute, 13.0 ms queue wait and 0.3 ms materializing. Surface analysis and meshing accounted for 3.2 and 2.2 ms of that worker job. The cold shore opening returned nine fused jobs and committed eight, with 1.7 ms packing, 0.3 ms posting, 29.9 ms worker compute, and 0.8 ms materializing. This preserved the fused cold-open path.

Fixed-camera dry, sparse-snow and full-snow terrain and water were checked before and after the edit. The six pairs showed 21–293 of 921,600 pixels differing by more than 12 values in a channel. I inspected the dry post-edit pair, including the ramp, terrain edge and seam at the water channel. The switched frames preserved visible terrain boundaries and shadow positions. The settled after-switch mean RGB difference was 0.384 on an 8-bit channel, with differences concentrated in moving rain, ripples and fauna.

[Exact frame witnesses](./painted-ready.json) · [Shader links and first use](./shader-link-checkpoints.json) · [Edit and worker stages](./stage-summary.jsonl) · [Shore frame differences](./visual-differences.jsonl) · [Switched frame differences](./switch-visual-differences.jsonl).

## Validation and replay

The final Garden production build and 97 focused tests passed. The focused set covers coverage indexing, neighbor changes, terrain and water seams, snow, synchronous edit limits, commit queue behavior, compiler teardown, shader prewarm and shadow/reveal scheduling. Targeted Biome lint and Game, Garden and WWW typechecks passed. The held and final candidates used clean source revisions. The primary timing script is byte-for-byte identical to the previous run (SHA-256 `637075e587a7713fc1a567bc9be5434c729df8fb552c2dab2927ba4f06efa98a`). Other captures used separate instrumented and fixed-camera sessions with the shared profile lock. The evidence bundle includes raw timings from both trials, fresh traces of the prior candidate, Chromium CPU and trace archives, exact Ready and placement receipts, and matched PNGs.

Runs used headless Chromium 151.0.7922.34 with ANGLE Metal on an Apple M4 Pro Mac with 24 GiB RAM. Timing used 1,280 × 720, DPR 1 and medium quality. CDP used 1× CPU, 55 ms latency, 3.75 MB/s downstream and 1 MB/s upstream. Service workers and external hosts were blocked. Headless output, fresh contexts and these emulated network settings differ from real devices, and browser process or GPU-driver state can carry across scenarios. The evidence measures renderer submission and native call wall time. Physical display scanout, direct GPU execution, native mobile performance, overlapping ramp operations and context restore during confirmation were outside this capture.
