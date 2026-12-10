# Opaque Garden renderer benchmark

Benchmark the same dense opaque profile on a single Garden production build. Set
the renderer query parameter to webgl-opaque for the control or webgpu-opaque for
the candidate. The fixture contains 625 stacks and 661 blocks. Both paths use
the same projected opaque terrain and props, material eligibility, fixed scene
time, camera path, light, 1280 × 720 drawing buffer, and Medium quality. The
Garden input and picking canvas remains mounted for both.

After installing the repository dependencies and Garden's Playwright Chromium,
run from the repository root on an Apple Silicon Mac with native GPU support.

    NEXT_PUBLIC_GAME_PROFILE_SOURCE_COMMIT="$(git rev-parse HEAD)" \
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
