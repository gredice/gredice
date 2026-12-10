# Garden renderer benchmark

Benchmark the same dense opaque profile on a single Garden production build. Set
the renderer query parameter to webgl-opaque for the control or webgpu-opaque for
the candidate. The fixture contains 625 stacks and 661 blocks. Both paths use
the same projected opaque terrain and props, material eligibility, fixed scene
time, camera path, light, 1280 × 720 drawing buffer, and Medium quality. The
Garden input and picking canvas remains mounted for both.

After installing the repository dependencies and Garden's Playwright Chromium,
run from the repository root on an Apple Silicon Mac with native GPU support.

    NEXT_PUBLIC_GAME_PROFILE_SOURCE_COMMIT="$(git rev-parse HEAD)" \
      NEXT_PUBLIC_GAME_PROFILE_SOURCE_DIRTY=false \
      NEXT_TELEMETRY_DISABLED=1 pnpm --filter garden build
    NEXT_TELEMETRY_DISABLED=1 pnpm --filter garden exec next start -H 127.0.0.1 -p 3164

Use another shell for the capture. The one-pair smoke also exercises normal
WebGL 2, unavailable WebGPU, and device-loss fallback.

    GARDEN_BENCH_REVISION="$(git rev-parse HEAD)" \
      node packages/game/experiments/webgpu-culling/opaque-benchmark.mjs \
      http://127.0.0.1:3164 /tmp/garden-opaque-smoke --smoke

Omit the smoke argument for five interleaved pacing pairs, three separate GPU
timer pairs, and three GPU timer pairs with directional-light movement. Give
each capture its own output directory and keep other GPU-heavy work idle. Use
`--visual-only` for just the paired images and their scene census. Failed runs
retain the available raw samples and a diagnostic screenshot.

The pacing samples record browser main-thread task CPU through CDP and elapsed
intervals between submitted scene frames. These intervals describe browser
submission. They do not measure display scanout. GPU diagnostic runs use WebGL
disjoint timer queries around control renders and WebGPU timestamp writes at
compute, color, shadow, and other depth pass boundaries. WebGPU pass sums and timestamp spans
cover different work. Both exclude browser composition and display. GPU
diagnostic runs also include timing instrumentation on the CPU.

The output directory contains raw samples, per-run summaries, visible
projection counts, material and geometry census, the source revision, and
three full-resolution image pairs with difference heatmaps. Comparison panels
show WebGL 2, WebGPU, and the difference from left to right. The harness hides
the backend status badge during screenshot capture. Review the paired images
for color, texture, coverage, and shadow differences alongside the pixel
metrics.

## Animals and effects

Open the [live dense activity preview](http://127.0.0.1:3164/debug/profile/game?mode=details&profile=dense&quality=medium&controls=1&cameraProfile=1&fixedTimeSeconds=0&renderer=webgpu-opaque&activity=fauna-effects)
to see two resident birds, a butterfly and recurring leaf and water bursts. The
fixture selects two visible ground perches and real flower targets. It keeps
the dense board, camera, fixed June 21 noon lighting, authored actor rigs,
animation, grounding shadows and particle physics. Other Garden profiles can
project naturally occurring birds, butterflies and the six standard particle
pools through the same preview.

On a clean checkout, build with the source identity shown above and add
`--activity` to the capture command. Run `--smoke --activity` for fallback,
input and live-animation checks. For measured runs on the shared profiling Mac,
invoke the command through the existing `with-profile-lock.sh` wrapper with a
session name. It acquires `/private/tmp/gredice-garden-profile.lock`.

The measured activity fixture advances the real simulation in 1/60 s steps.
Every scored camera path visits the same steps on both renderers. The harness
records main-camera draw counts per actor and particle pool for each submitted
step, and compares endpoint transforms, geometry and instance counts. It also
counts calls to the source WebGL renderer over the entire scored interval.

The settled and moved screenshots use steps 72 and 96. The refreshed view
holds step 96 while moving the sun. At step 72, the harness hides each family
and individual bird, captures the result, restores the full scene and verifies
the restored pixels. Each detail panel shows WebGL 2, WebGPU and the two masks
of affected pixels. Yellow marks overlap, red marks WebGL-only pixels and green
marks WebGPU-only pixels. Signed contribution error compares the RGB change
from adding back that family on each backend.

### Dense activity measurements, December 10, 2026

Local production build `ac304cd87` ran on Apple M4 Pro, Chromium 151.0.7922.34.
The values are medians across the paired runs described above.

| Metric | WebGL 2 | Native WebGPU |
|---|---:|---:|
| Main-thread CPU per submitted frame | 3.16 ms | 3.44 ms |
| p95 frame submission interval | 31.90 ms | 31.00 ms |
| GPU p50, steady light | 5.57 ms | 4.86 ms |
| GPU p95, steady light | 14.05 ms | 11.20 ms |
| GPU p50, moving light | 5.98 ms | 5.21 ms |
| GPU p95, moving light | 14.02 ms | 11.63 ms |

Every scored native interval recorded zero source WebGL renders. Birds and
butterflies had approximately 98% pixel-mask overlap at the settled pose. The
contact shadows overlapped by 99.7%, and leaf and water particles by 92–93%.
The moved-light view retained visible differences in fine terrain shading.
The measured wildlife covers birds and butterflies. The other four particle
pools support the same projection but were outside this visual comparison.
A separate frozen-pose depth check kept each subject's own depth state and
removed the opaque scenery's depth writes. Both renderers fully hid a bird
behind the tree and partially hid both particle bursts. Restoring scene depth
reproduced the original masks pixel-for-pixel.

The full-resolution panels show WebGL 2, native WebGPU and the amplified RGB
pixel difference from left to right. The depth panels show WebGL 2 above WebGPU.

[Settled camera](evidence/fauna-effects/comparison-settled.webp) · [Moved camera](evidence/fauna-effects/comparison-moved.webp) · [Moved light](evidence/fauna-effects/comparison-refreshed.webp) · [Per-run results and pixel measurements](evidence/fauna-effects/audit.json)

| Subject | Isolated contribution | Depth cutaway |
|---|---|---|
| Birds | [First bird](evidence/fauna-effects/detail-Bird-1.png) · [Second bird](evidence/fauna-effects/detail-Bird-2.png) | [Tree canopy](evidence/fauna-effects/depth-bird.png) |
| Butterfly | [Wings and body](evidence/fauna-effects/detail-Butterfly.png) | |
| Grounding shadows | [Contact with ground](evidence/fauna-effects/detail-grounding.png) | |
| Leaves | [Leaf burst](evidence/fauna-effects/detail-leaf.png) | [Leaf occlusion](evidence/fauna-effects/depth-leaf.png) |
| Water | [Droplets](evidence/fauna-effects/detail-water.png) | [Water occlusion](evidence/fauna-effects/depth-water.png) |
