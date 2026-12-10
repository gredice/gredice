# WebGPU static-packet culling

This opt-in experiment replays the mounted static packets from the production
Garden profiler. The compute pass selects complete packets or contiguous
source spans and writes indirect draws for a camera and a directional shadow
view. Garden uses its existing renderer and CPU picking.

## Live Garden preview

On a production build of Garden, open
[the dense profile with WebGPU enabled](http://127.0.0.1:3164/debug/profile/game?mode=details&profile=dense&quality=medium&controls=1&cameraProfile=1&fixedTimeSeconds=0&renderer=webgpu).
The opt-in is scoped to the profile route. The Garden scene supplies live
compiled opaque static packets, the game camera, the directional light, and CPU
picking. The preview uploads a snapshot when packet geometry or membership
changes, keeps indirect commands on the GPU, and reuses the shadow pass while
the light and packet set are unchanged. Both paths acknowledge submitted
frames through Garden's scheduler.
A status badge identifies the active preview or a WebGL 2 fallback.

The preview uses diagnostic colors and lighting for the compiled packets.
Terrain outside the packet compiler, textured and transparent materials, fauna,
weather, and other dynamic 3D layers still need the full renderer migration.
Normal Garden and profile URLs without the opt-in use the existing WebGL 2 path.
The profile disables WebGL's opaque-scene cache and deferred reveal in preview
mode. Use the same profile URL without the renderer query as the WebGL control.

Run the production-browser smoke on a Mac with native Chromium WebGPU.

```sh
node packages/game/experiments/webgpu-culling/preview-smoke.mjs http://127.0.0.1:3164 /tmp/garden-webgpu-preview
```

The smoke checks the default backend, indirect color and shadow passes, camera
movement, shadow refresh after moving the light, scheduler receipts on active WebGPU
frames, matching CPU picks on the
dense fixture, replacement of the garden packet set, and fallback after device
loss or with WebGPU disabled. It saves screenshots and JSON in the requested
directory.

## Run the replay

Use the repository's pinned Node and pnpm versions. From the repository root,
after dependency installation and Playwright's Garden Chromium installation,
build and start the production Garden app on loopback.

```sh
NEXT_PUBLIC_GAME_PROFILE_SOURCE_COMMIT="$(git rev-parse HEAD)" \
  NEXT_PUBLIC_GAME_PROFILE_SOURCE_DIRTY=false \
  NEXT_PUBLIC_GAME_PROFILE_COMPARISON_CONTRACT_VERSION=6 \
  pnpm --filter garden build
pnpm --filter garden exec next start -H 127.0.0.1 -p 3164
```

With the server running, use native Chromium WebGPU on macOS with ANGLE Metal.

```sh
node packages/game/experiments/webgpu-culling/run.mjs http://127.0.0.1:3164 --smoke
node packages/game/experiments/webgpu-culling/run.mjs http://127.0.0.1:3164
node packages/game/experiments/webgpu-culling/run.mjs http://127.0.0.1:3164 --confirmation
```

The smoke run performs the full parity check and one shorter timing round.
The full runs alternate backend order and write raw timing batches, fixture
identity, draw spans, depth and picking results under `.output/`. The
confirmation starts in reverse order. A parity mismatch, browser error, empty
depth pass or fallback GPU adapter fails the run.

## Reuse the compute pass

[staticPacketCuller.mjs](../../src/scene/webgpu/staticPacketCuller.mjs) owns the snapshot's GPU table and indirect buffers.
It takes a device, the [WGSL kernel](../../src/scene/webgpu/staticPacketCullShader.mjs), and the packed tables below.
A future renderer can bind its own geometry and submit indirect draws without
CPU readback. The depth replay flattens the production geometry so it can
compare both sets of commands with the same raster pipeline.

| Buffer   | Record                                                                                                                                        |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Packets  | Eight unsigned words per record. Sphere offset and count, range offset and count, first command slot, first vertex, vertex count, shadow flag |
| Spheres  | Four floats per world-space sphere. Centre and radius                                                                                         |
| Ranges   | Four unsigned words per range. First vertex, vertex count, packet-local sphere index, padding                                                 |
| Frusta   | Six four-float planes per view. Write the camera first and the optional shadow planes second                                                  |
| Commands | Two consecutive banks of 16-byte `drawIndirect` arguments. Use the same slot number in both banks                                             |

Each packet owns one full-draw slot followed by its source slots in their
original range order. A packet supports up to 32 source spheres. Empty
command slots have zero vertices. The shader keeps spheres close to a plane
boundary to avoid Float32 false rejection.

Submit one culling dispatch per queue submission because the passes share the
plane buffer. Populate the shadow bank with a two-view dispatch before reuse.
A camera-only dispatch updates the camera bank and preserves the shadow bank.
The renderer owns submission order and should destroy the snapshot's buffers
when it replaces the packet topology or geometry layout.

The replay observes real WebGL packet draws from a frozen production snapshot.
It checks the GPU's selected main and shadow spans across 62 poses, depth
pixels at six poses and the original CPU picks. The upload geometry also gets
its own triangle-picking check. A camera-only dispatch must preserve a
populated shadow command bank. Material translation and live
packet replacement need separate integration coverage in a Garden WebGPU
renderer. The replay's moved-light poses validate individual directional
shadow maps, and the snapshots keep packet membership fixed.

## Benchmark summary

On the original dense 625-stack, 661-block fixture, native Chromium on an
Apple M4 Pro used 2.7 µs of CPU time per pose for WebGPU upload, compute
encoding and submission. The merged WebGL 2 visibility callbacks used
39.4 µs for camera plus shadow and 27.6 µs for camera only. GPU execution
time and full-scene rendering are outside this measurement.
