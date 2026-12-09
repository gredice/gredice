# Garden Ready and synchronous ramp latency

Measured 9 December 2026 on the isolated `feat/garden-terrain-ready` branch.

| Build | Source revision |
| --- | --- |
| Matched production control | `f5583e5bd94e92a658f46257726846eb2c513fbf` |
| Previous switch and shadow candidate | `44d88711611a584964eeb89251f815c7b9aaa9c1` |
| Eight-packet trial | `ab2b0aedb50f97a44c7655345810b9a7c6b8cb40` |
| Five-packet candidate | `e6200d21cc764ee251c744a05a04e0caa8539607` |

## Decision

**Hold for review.** The five-packet candidate advanced the median switch Ready marker by 14.1 ms and made all five switches usable sooner (paired median 84.5 ms). It exposed current shadows on the exact measured switch frames and kept the cold shore opening gain (145.6 ms sooner). Ramp edits stayed synchronous and settled 5.9 ms sooner cold and 11.7 ms sooner warm. Three of ten still added a 50–51 ms main-thread task, compared with zero in the control. Dense cold usability improved at the median, while its Ready marker remained variable and moved 52.7 ms later at the median.

## Trace from the previous candidate

In the preceding five pairs the first new-garden receipt moved +0.9 ms, while first receipt to the observed Ready marker moved +12.6 ms. The raw Ready marker moved +12.8 ms and the first fully current, usable switch became 81.0 ms faster. The timing harness observes Ready on an animation frame. In three separate traces it observed the marker 3–10 ms after the exact painted Ready frame. The DOM was uncovered and input enabled 2–3 ms after that paint. The pristine control does not publish an exact painted Ready witness. Its Ready marker was bracketed by DOM and renderer observations.

In one diagnostic switch the exact Ready frame arrived +676.2 ms from the command, 25.4 ms after the preceding rendered receipt, and drew 380 calls. It included 7.6 ms in shader program log calls. Source mapping attributed approximately 7.5 ms of that call time to the color render path. In one composition pair the candidate had already submitted current shadows on the covered frame before Ready. In another it refreshed them on the Ready draw. A depth pass can coincide with the confirmation frame, but the sampled shader wait does not identify a shadow pass as the cause of the recurring Ready-marker delay.

The cold ramp edit's paired delay was concentrated after the first matching edited-sequence receipt. The interval from the first matching sequence to the first advanced geometry revision lengthened by 11.8 ms. The instrumented cold run finished seven candidate compiles synchronously around +51.5–53 ms, with 1.2 ms of aggregate compile work. The first four payloads unpacked around +56.6–57.5 ms. Three shader-status waits totaled 23.3 ms before the other three payloads unpacked around +94 ms. The comparable control had one 6.5 ms shader-status call and reached its last unpack around +70 ms. Warm diagnostic unpack also followed a driver wait. The trace separates compile work from additional frame-queue wait and native calls. A geometry revision receipt measures renderer submission. Crop-level visibility was checked separately in the settled frames.

## Candidate

A reused canvas can prepare its confirmation draw before the next scheduled frame, once the new garden has rendered a nonempty, unmasked covered frame and the usual assets and prerequisites are ready. The prepared confirmation draw uses the existing full-render and shadow paths. Before exposure, the receipt verifies that enabled shadows used the same geometry revision as the color draw. A shader mask, invalid prerequisites or missing proof keeps the cover in place, and the existing degraded deadline remains. First openings keep the ordinary confirmation sequence.

Small edits retain the existing per-packet synchronous compile eligibility. Within one retained scene edit, up to five packets and 8,192 source triangles can publish their compiled geometry in the same layout update. The per-packet ceiling is still 4,096 triangles. Eligible overflow still compiles synchronously and uses the existing frame queue. Cold and switch commits continue to use their guarded frame budgets. Placement shadow ownership remains with the displayed garden.

The eight-packet trial published all seven affected packets together. In five clean pairs, first geometry arrived 10.8 ms earlier cold and 6.6 ms earlier warm. The edit settled 28.5 ms earlier cold and 21.4 ms earlier warm. Each candidate edit also introduced one 52–58 ms main-thread task, and none of the control edits crossed 50 ms. In the separate traces the longest edit tasks were 59.4/55.6 ms cold/warm on the trial and 41.4/41.7 ms on the control. Synchronous compile and immediate unpack together took under 1 ms. The diagnostic recorded zero driver waits during the trial edits. Within the longest task, sampled surface work rose from 1.3 to 9.0 ms cold and from 3.7 to 15.7 ms warm. The five-packet cap leaves the last two packets in the frame queue for this fixture.

## Matched production profiles

Replayed the retained control bundle on port 3181 and built the candidate on port 3182. Five production pairs alternated which build ran first. The timing harness is byte-for-byte identical to the previous comparison. The dense and fauna openings, dense→high-target canvas switch, and local grass ramp rotation beside the water channel use the same camera, quality, fixtures and cache configuration. The control route still uses frame-probed picking after each switch. Cold uses a fresh browser context and warm reloads it. Diagnostic and visual sessions ran separately under the shared profiling lock.

Each cell shows control → candidate medians with the median of the five within-pair changes in parentheses. A complete frame has idle compiler and geometry queues, zero packet fallbacks and current shadows when enabled. Usability also requires an uncovered canvas with picking active. The Ready column measures the harness’s animation-frame observation of the canvas marker. A qualifying renderer receipt can precede that observation. Draws and triangles come from the qualifying frame and include any shadow or cache population work on that frame.

| Opening or switch | Longest task, ms | Ready marker, ms | Complete, ms | Usable, ms | Draw calls | Triangles |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Dense cold | 141 → 142 (−2) | 1934.2 → 1973.9 (+52.7) | 2065.1 → 2055.4 (−51.1) | 2068.2 → 2065.1 (−47.7) | 429 → 426 (−1) | 114228 → 113348 (−2504) |
| Dense warm | 85 → 83 (+1) | 938.9 → 944.9 (+5.2) | 943.4 → 942.6 (+6) | 946.6 → 945.1 (+5.2) | 426 → 422 (−6) | 115018 → 114658 (−504) |
| Warm dense to high-target | 104 → 104 (0) | 683.8 → 675.5 (−14.1) | 745.6 → 679.5 (−75.8) | 759.3 → 684.9 (−84.5) | 362 → 378 (+23) | 97948 → 101752 (+3908) |
| Fauna-heavy cold | 133 → 134 (−2) | 2273 → 2225.5 (−45.6) | 2270.1 → 2223 (−45.8) | 2273.3 → 2225.7 (−45.6) | 698 → 698 (−6) | 170406 → 168816 (−1564) |
| Fauna-heavy warm | 140 → 142 (+2) | 1036.5 → 1042 (+5.3) | 1083.7 → 1086.1 (+3.4) | 1084.8 → 1088.3 (+3.4) | 697 → 695 (−1) | 168492 → 168176 (+42) |
| Shore fixture cold | 141 → 137 (−4) | 1938.8 → 1907.3 (−27.5) | 2147.7 → 1999.5 (−146) | 2147.9 → 2014.5 (−145.6) | 132 → 125 (−6) | 13036 → 10390 (−2580) |
| Shore fixture warm | 78 → 73 (−4) | 903.4 → 908.8 (+1.2) | 1031.8 → 1009.6 (−16.8) | 1034.2 → 1010 (−17.5) | 127 → 126 (−1) | 12954 → 12888 (−66) |

| Ramp edit after | First edited-sequence frame, ms | First advanced geometry, ms | Settled, ms | Longest task, ms | Largest frame gap, ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Cold opening | 65 → 70.4 (+4.8) | 67.7 → 70.4 (+2.1) | 91.3 → 77.5 (−5.9) | 0 → 0 (0) | 35.9 → 42.3 (+0.3) |
| Warm opening | 61.7 → 64.1 (+2.4) | 75.2 → 64.1 (−11.7) | 81.5 → 74.1 (−11.7) | 0 → 0 (0) | 33.3 → 34.2 (+8.1) |

The first incoming switch receipt moved −0.3 ms. The Ready marker moved −14.1 ms, with a range of −26.7 to +34.0 ms and an improvement in three pairs. Switch usability improved in five of five pairs by 11.7–99.2 ms. The largest switch frame gap moved +10.4 ms at the paired median, with a range of −71.4 to +80.5 ms. Longest-task median was unchanged. All five cold shore and fauna openings became usable sooner. The dense cold Ready marker moved +52.7 ms, with a wide range of −89.7 to +156.8 ms. Dense cold usability moved −47.7 ms, with improvements in three of five pairs. One control cold dense run recorded a worker failure and recovered. Its pair is retained. All 60 navigations completed with zero captured browser exceptions and zero candidate worker failures.

Cold ramp edits settled sooner in three of five pairs (−15.1 to +13.4 ms), and warm edits in four of five (−18.3 to +8.1 ms). The first advanced cold receipt moved +2.1 ms. The first advanced warm receipt moved −11.7 ms. The Long Tasks API reported three candidate edit stalls of 50–51 ms, one cold and two warm. The control reported none across ten edits. Zero in the table means below the API’s 50 ms reporting threshold.

[Per-pair timing and ranges](./timing-summary.json) · [Eight-packet trial timing](./eight-packet-timing-summary.json).

## Reveal, edit, and visual checks

The timed switch frames immediately before the Ready poll had current shadows in five of five candidate runs and zero of five controls. After the poll, the count was four of five and zero of five. The exact Ready checks below use the renderer frame ID. Later optional optimization can advance the geometry revision while a follow-up shadow refresh is queued.

The diagnostic switch pre-armed after frame 55 (geometry revision 266, shadow revision 185, nine geometry jobs pending). The very next renderer receipt, frame 56, was the exact Ready frame. It used geometry and shadows at revision 275 with zero pending geometry and no pending shadow update. The candidate then exposed the DOM 2.8 ms after that receipt and the harness saw Ready 2.9 ms after it. In this instrumented pair, the control's poll was +693.1 ms from the command and the candidate's was +705.4 ms. The candidate submitted its exact Ready frame at +702.5 ms. The control offers only the polled marker and nearby frame and DOM timestamps. The next-frame Ready receipt confirms that pre-arming worked in this sample.

The active-placement probe switched with two outgoing shadow casters still active. The first incoming receipt reported zero active displayed-garden placements. Frame 66 was the first pre-armed draw after frame 65 and Ready with geometry and shadows at revision 288, zero pending geometry and no pending shadow update. The canvas was retained, the frame became usable at +730.5 ms and picking resumed. The six other diagnostic candidate openings and the placement probe's opening used normal confirmation, with current shadows at exact Ready. Dry, sparse-snow and full-snow terrain and water were checked before and after the edit. The six pairs showed 23–300 out of 921,600 pixels differing by more than 12 values in a channel. Visible banks, ramps, water seams and snow coverage were consistent. After the fixed-camera switch, mean RGB difference was 0.237 on an 8-bit channel, with 6,941 of 921,600 pixels differing by more than 12. The visible differences were concentrated in moving rain, ripples and fauna. Terrain, water boundaries, and the bed, fence and tree shadow positions matched.

The edit diagnostic observed seven synchronous compiles in each cache state, five immediate materializations and two existing queue unpacks, with zero edit worker jobs. The synchronous compile stage totaled 1.2/0.8 ms cold/warm. The five materializations covered 2,888/2,816 source triangles and each unpack hit the browser’s timer resolution. The materialization marker is emitted before React publishes the result and excludes React commit, remeshing, and GPU work. The ramp’s longest traced tasks were 47.7 → 56.2 ms cold and 54.0 → 55.9 ms warm. Cold WebGL status time moved 7.5 → 0.0 ms while the traced candidate task grew. The renderer reported 12 React commits in each control edit trace and nine in each candidate trace. These counts cover the full edit window. In the warm candidate trace an instanced, fogged grass shader with shadow sampling accounted for 13.5 ms in `getProgramInfoLog`, in a later frame after those five packets had materialized. Recorded edit uploads were at most 0.3 ms per trace. That sample shows the remaining latency can include both main-thread work and native waits. The clean timing run measures their end-to-end impact without Chrome tracing and WebGL-call instrumentation.

In the switch diagnostic, the fused terrain job spent 0.5 ms packing, under 0.1 ms posting, 7.1 ms in the worker, 2.3 ms waiting for the commit queue, and 0.3 ms materializing. Worker surface preparation and meshing accounted for 3.4 and 2.7 ms. The cold shore opening returned nine fused jobs and committed eight, with 34.9 ms of aggregate worker compute, 2.2 ms packing, 0.3 ms posting and 0.9 ms materializing. The edit path continued to share the same source revision guards, cancellation and ownership cleanup.

The behavioral runs exercised ordinary opens and switches, including a switch during placement. The browser probes covered a single ramp change and uninterrupted WebGL sessions. A code review found that resume marks shadows dirty while preserving the previous refresh witness. A context restore during a retried confirmation, with a matching numeric geometry revision and queued work still pending, remains unverified.

[Exact frame witnesses](./painted-ready.json) · [Edit and worker stages](./stage-summary.jsonl) · [Shore frame differences](./visual-differences.jsonl) · [Switched frame differences](./switch-visual-differences.jsonl).

## Validation and replay

The Garden production build, targeted Biome check, Game, Garden and WWW typechecks, and 88 focused tests passed. The focused tests cover reveal and shadow scheduling, terrain commit limits, compiler cancellation and mesh parity including water. The candidate metadata reported the source revision above and source dirty `false` in every measured navigation.

The unchanged timing harness has SHA-256 `637075e587a7713fc1a567bc9be5434c729df8fb552c2dab2927ba4f06efa98a`. The local evidence bundle contains replay commands, both trials’ paired and traced JSON, Chromium CPU and trace archives, exact Ready and placement witnesses, and matched PNGs. The branch includes compact per-run summaries. The 60 navigations are the five main timing pairs. Diagnostic and visual repetitions are kept separate.

Runs used headless Chromium 151.0.7922.34 and ANGLE Metal on an Apple M4 Pro Mac with 24 GiB RAM. The viewport was 1,280 × 720 at DPR 1 and medium quality. CDP used 1× CPU, 55 ms latency, 3.75 MB/s downstream, and 1 MB/s upstream. Service workers and external hosts were blocked. Browser and driver caches could persist across scenarios within one browser process. The receipts and API timers measure renderer submission and wall time. Native mobile performance, physical display scanout and direct GPU execution were outside the capture.
