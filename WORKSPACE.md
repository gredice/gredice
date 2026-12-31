# Workspace Guide

Use this guide for repo layout, setup, commands, package boundaries, and local development servers.

## Repository layout

- `apps/api`: Next.js app exposing API routes, OpenAPI documentation, Stripe cron routes, internal cron routes, and API Playwright tests.
- `apps/www`: public marketing and commerce site. It owns SEO-heavy public pages, sitemap generation, accessibility tests, and public route tests.
- `apps/news`: public Novosti app served through `www.gredice.com/novosti` for CMS-backed blog posts and changelog updates.
- `apps/garden`: customer garden experience and game-facing UI.
- `apps/farm`: farm back-office application.
- `apps/delivery`: driver route execution and customer delivery tracking.
- `apps/app`: internal operations/admin application.
- `apps/desktop`: Electron desktop release shells for `garden`, `farm`, and `app`.
- `apps/storybook`: public Storybook documentation for shared and app-adjacent UI.
- `apps/status`: public status page. It is not started by the default root dev command.
- `packages/*`: shared libraries such as `@gredice/ui`, `@gredice/auth`, `@gredice/client`, `@gredice/storage`, `@gredice/email`, `@gredice/transactional`, `@gredice/stripe`, `@gredice/game`, and integration helpers.
- `assets`: source files for brand and 3D/game assets.
- `scripts`: repo automation for development proxy, environment pull, Vercel linking, and generated assets.

## Tooling

- Runtime: Node.js 26, starting at `26.15.1`. Run `nvm install` and `nvm use` at the repository root. CI and release jobs read the same version from `.nvmrc`.
- Package manager: pnpm, pinned by the root `packageManager` field.
- Task runner: Turborepo.
- Formatting and linting: Biome per app/package.
- Framework: Next.js 16 with React 19 and TypeScript 7.
- Styling: Tailwind CSS 3 where applicable.
- Browser tests: Playwright.
- Node tests: Node's built-in test runner through `node --test` with `tsx` where needed.

### Playwright runner compatibility

The component-test apps (`app`, `delivery`, `farm`, `garden`, and `www`) keep
`@playwright/test` and `@playwright/experimental-ct-react` on `1.62.1`, the final
experimental React component-test release. WWW and Farm accessibility tests pass
that runner's `Page` objects to Axe, so the scoped
`@axe-core/playwright>playwright-core` override must stay on `1.62.1` too. Renovate
protects both the app manifests and that workspace override until the component
suites migrate to stories. Update these compatibility rules together when
removing the legacy runner.

`apps/api` uses `@playwright/test` `1.63.0` independently. Do not apply a global
Playwright core override or downgrade the API runner to align component tests.

## Package boundaries

- Use `workspace:*` versions for internal dependencies.
- Add shared code to an existing package when the behavior is reused by more than one app.
- Keep app-only behavior inside the app that owns the workflow.
- Check existing exports before adding a new package export.
- If you add a new workspace package or script, update the relevant `package.json`, `pnpm-workspace.yaml`, and Turbo task only when needed.

## Commands

Run commands from the repo root unless an app/package script explicitly requires its own directory.

```bash
# Install dependencies
pnpm install

# Link every app to its Vercel project
pnpm vercel:link

# Pull Vercel environment variables for all apps
pnpm env:pull

# Start the default development stack with the local HTTPS proxy
pnpm dev

# Build Electron desktop artifacts for garden, farm, and app
pnpm desktop:dist

# Lint the full workspace
pnpm lint

# Lint one workspace
pnpm lint --filter @gredice/storage
pnpm lint --filter garden

# Typecheck one workspace
pnpm typecheck --filter garden
pnpm typecheck --filter www

# Run tests (keep `run`: pnpm 12 applies `pnpm test --filter` as its own
# workspace filter and skips the root turbo script and its build dependency)
pnpm test
pnpm run test --filter garden

# Build
pnpm build
pnpm build --filter garden

# Generate Drizzle migrations after storage schema changes
pnpm db-generate

# Regenerate OpenAPI-derived or generated package outputs
pnpm regenerate
```

Many package lint scripts run `biome check --write`, so linting may modify files. Review the diff after linting.

### Heavy local checks

The main checkout and its linked Git worktrees share one slot for heavy commands. Root `pnpm build`, `pnpm run test`, `pnpm typecheck` and `pnpm check:game` take it automatically. So do direct Game, Garden and WWW typechecks and the isolated Game `test` suite. Each invocation runs against its own checkout. Nested commands inherit the slot.

Use `pnpm run heavy` followed by the usual pnpm arguments for other expensive commands. Keep focused unit and browser tests direct so they can run while the slot is busy.

```bash
pnpm run heavy --filter garden test:webgl
pnpm run heavy --filter app test:component
pnpm run heavy --filter garden exec playwright test --config playwright.ci-components.config.ts --project=chromium-webgl-block-options
```

The runner reports when it has to wait. Ctrl+C cancels your command. Node holds a SQLite write lock on `gredice-heavy-check.sqlite` in Git's common directory until the check finishes. Leave that file in place. The OS releases the lock if the runner exits. CI, Vercel and source archives without Git metadata skip coordination.

### Local unit tests

Use `unit` in Game and API to run Node tests without a Next.js build. Paths are relative to the selected workspace. Quote globs so the runner can reject unmatched selectors and deduplicate overlapping ones.

```bash
pnpm --filter @gredice/game unit src/scene/litSurfaceShaderChunks.unit.ts 'src/scene/weather/*.unit.ts'
pnpm --filter api unit 'lib/auth/temporary*.node.spec.ts'
pnpm --filter @gredice/game unit
```

Explicit selections run each file in its own process with normal test output. Without paths, `unit` runs the whole workspace's Node suite and prints failures and totals. Check the skipped count. API keeps per-file isolation and its database-dependent cases still require a disposable test database.

Game prints two summaries. Most files share a Node process. Tests that need fresh React renderers, module hooks or Three.js shader state run separately, alongside the expensive mulch checks. When debugging shared state or changing test infrastructure, use `pnpm --filter @gredice/game test` for the same per-file isolation as CI.

### Local component tests

Admin, Farm and Garden can run Chromium `.spec.tsx` tests that mount components without starting Next.js. Use a file and an optional title filter. Garden WebGL and block options use separate projects. Route tests still need the app server.

```bash
pnpm --filter app test:component tests/social-integrations-overview.spec.tsx -g 'long account key'
pnpm --filter farm exec playwright test --config=playwright.components.config.ts app/FarmTodayView.spec.tsx
pnpm --filter garden test:component tests/items-hud.spec.tsx -g 'phone dock'
```

For parallel Garden runs in one checkout, give each run its own
`GREDICE_GARDEN_CT_PORT` and Playwright `--output` directory. Garden stores
each port's bundle under `apps/garden/playwright/.cache/<port>`.

### Garden WebGL checks

`pnpm --filter garden test:webgl tests/stars-depth.spec.tsx` runs one Chromium worker without starting Next.js. Routes and block options have their own Playwright projects.

Local functional checks and visual previews request GPU acceleration. Chromium uses ANGLE Metal on macOS and chooses the GPU backend on other platforms. CI and reference image comparisons and updates use SwiftShader. To reproduce CI rendering locally or run without a GPU, set `GREDICE_TEST_SWIFTSHADER=1`.

```bash
pnpm --filter garden test:webgl tests/webgl-renderer.spec.tsx
GREDICE_TEST_SWIFTSHADER=1 pnpm --filter garden test:webgl tests/stars-depth.spec.tsx
```

In WebGL component specs, import `test` and `snapshotTest` from `./webglComponentTest`. Use `snapshotTest` for cases that call `toHaveScreenshot` or `toMatchSnapshot` against a reference image. Use `test` for other cases, including comparisons between two frames from the same run. Standalone documentation captures that maintain reference images import `test` from `./webglSnapshotTest`. Keep review-only captures on the local backend.

### Garden debug tools

Open Garden at `/debug` to configure the weather, rendering quality, garden
profile and optional controls. **Kopiraj poveznicu** copies the complete scene
URL. **Vrati zadano** in the launcher clears the scene options. In a sandbox
it resets that sandbox's locally saved state. Use **Odaberi prizor** on
`/debug/animals` to load a different animal preset.

`/debug/entities` and `/debug/entities/<Name>` start with each block’s placement
rotation. Compare `/debug/entities/LemonadeStand` with
`/debug/entities/LemonadeStand?rotation=0` to check the original orientation.
Use **Vrati zadano** if a saved sandbox hides the initial view.

### Feature flag overrides

Sign in with a Gredice admin account and open `/debug/flags` in Garden, Farm
or WWW, or `/novosti/debug/flags` in News. Set a flag to a declared value or
restore its normal evaluation. Overrides expire one hour after saving and
apply to this app in the current browser. Use **Otvori aplikaciju** after
saving, or reload a tab where the app is already open. Garden's isolated
Advent testing mode still requires its preview environment opt-in.

In Garden, search by flag key or description. **Spremi** saves all changed
values, including those hidden by the search. **Vrati sve na zadano** clears
all overrides for this app.

Each app needs a server-only `FLAGS_SECRET` with a base64url-encoded 32-byte
key in the environment where overrides are used. Reuse an existing Flags SDK
secret on that project. The tool uses the Gredice API to check the current
administrator session.

#### Winter gardens

Open `/debug/winter` for seven editable gardens, `/debug/winter/lake` for the
interactive lake or `/debug/winter/models` to try a single model. See the
[winter review guide](./docs/winter-collection-2026.md) for local saves,
weather controls and checks.

#### Testing the Garden WebGPU renderer

In Garden, set `enableGardenWebGpu` to **On** in `/debug/flags`, save and
reload the 3D garden or `/debug/sandbox`. Inspect the garden canvas's
`data-garden-native-renderer` attribute. It reports `webgpu` on native WebGPU,
`webgl-fallback` if the request fell back and `webgl2` on the default path.
Restore **Zadana vrijednost** and reload to end the override early.
The [renderer checks](./docs/game-scene-performance.md#native-webgpu-testing)
also cover the flag without changing the environment default.

#### Testing the static cache in Safari, Firefox or on a phone

Without a GPU timer these browsers draw a still garden anew in every frame. In
Garden, set `enableGardenStaticCacheEverywhere` and `enableDebugHud` to **On**
in `/debug/flags`, save and reload the 3D garden. Expand the Debug HUD, leave
the camera alone for about six seconds and read **Static cache** under
Performance: **on** with the time it saves, or **off** with the reason. The
garden must look the same either way; outlines, water and shadows show a mistake
first. Restore **Zadana vrijednost** for both after testing.

For a fixed garden without the flag, open
`/debug/profile/game?mode=details&profile=high-target&controls=1&debugHud=1&legend=0&staticSceneCache=everywhere`.
The [cache guide](./docs/game-layered-static-cache.md#browsers-without-timer-queries)
explains how it measures.

#### Comparing 3D terrain and plants on a device

The Garden flag `enableGardenMeadow` defaults to **Off**. As an administrator,
change it in `/debug/flags`, save and reload the 3D garden or `/debug/sandbox`.
Restore **Zadana vrijednost** after testing. Low quality skips ground decorations.

For a repeatable comparison, use **Livada** in the `/debug` scene launcher
or open these two paths on the same device. The profiler uses its own
`meadow=1` opt-in independent of the flag and browser overrides.

- `/debug/profile/game?mode=details&profile=dense&quality=high&date=2026-06-15&zoom=100&controls=1&debugHud=1&legend=0&meadow=0`
- `/debug/profile/game?mode=details&profile=dense&quality=high&date=2026-06-15&zoom=100&controls=1&debugHud=1&legend=0&meadow=1`

For all five surfaces select **Teren** in the launcher or open
`/debug/profile/game?mode=details&profile=terrain&quality=high&date=2026-06-15&zoom=106&controls=1&debugHud=1&legend=0&meadow=1&swamp=1&sand=1&soil=1&stone=1`.
The fixed garden includes a pond, a sandy bank, a worn path, dry ground,
gravel and stone beside a meadow. Omit a parameter to start that layer off.

| Expanded Debug HUD → Performance | Garden flag | Default | Profiler override |
| --- | --- | --- | --- |
| Meadow grass | `enableGardenMeadow` | Off | `meadow=1` |
| Swamp | `enableGardenSwampDetails` | Off | `swamp=1` |
| Sand | `enableGardenSandDetails` | Off | `sand=1` |
| Soil | `enableGardenSoilDetails` | Off | `soil=1` |
| Stone & gravel | `enableGardenStoneDetails` | Off | `stone=1` |
| Trees & shrubs | `enableGardenTreeDetails` | On | `trees=0` |
| Plant leaves | `enableGardenPlantDetails` | Off | `plants=1` |

For a fixed garden with flowers, trees and a planted bed, open
`/debug/profile/game?mode=details&profile=foliage&quality=high&date=2026-06-15&zoom=125&controls=1&cameraProfile=1&debugHud=1&legend=0&plants=1`.
Trees and shrubs use leafy crowns by default at every quality level.
Set `trees=0` to compare smooth deciduous crowns. Pines keep their layered
sprays. Use Medium or High to compare plant leaves. Planted sunflowers and
collectibles always use the layered sunflower head with zoom-based detail.
Plant leaves affect decorative plants and 3D crops. Distant crop cards stay the same.
With the art picker visible, **D · Clusters** enables both foliage options by default.
An explicit `0` or `1` in the URL overrides the preset for that layer.

Let the scene settle for a few seconds. Switch one layer and compare live
scene FPS with the last one-second sample just before the switch. The second
column names the changed layer and its previous state. Browser FPS measures
animation callbacks separately. Surface details counts draw calls and
triangles for the four new layers together. Collapsing the HUD hides all
switches and keeps the selected combination. Reloading restores the URL or
flag settings. The switches only affect this runtime.

Let the scene settle, then repeat the same pan, rotation and zoom. Compare
frame times and draw calls in the Debug HUD. The Meadow row counts the
clumps and triangles submitted to the renderer. In the WebGL overview
on High, when the shorter side is at most 640 CSS pixels, nearby chunks
share a draw and the renderer skips grass and solid details on tiles
entirely outside the view. Bounds include space for wind and tall plants.
Zoom in and back out to check that the counts fall and recover. The
original placements and blade density stay the same at each zoom.
Repeat at `quality=medium` to test the lighter mesh with chunk culling.

#### Comparing foliage styles

Open the comparison grove on the Garden dev server at
`/debug/profile/game?mode=details&profile=foliage&quality=high&date=2026-06-15&zoom=145&controls=1&meadow=1&soil=1&foliage=clusters`.
Switch between **Current**, **A · Sprigs**,
**B · Layers**, **C · Lush** and **D · Clusters** without moving the camera.
Clusters builds the full crowns entirely from leaves, with smaller groups at
the top and four overlapping tiers on the pine. The selector
updates the profiler URL. Use `legend=0` to hide it for a clean capture.
Use **Current** for the default leafy crowns. Leave `trees` out of the URL
to compare the other styles. The styles are local previews and do not
change the default garden or any remote flags.

#### Looking at crops up close

Crops have one look, direction B of the plant style mock-up: few, big,
smooth leaves that cup and droop, and round-capped stems. To see it in the
profiler, zoom in until crops switch from cards to 3D:

- `/debug/profile/game?mode=details&profile=plant-heavy&quality=high&date=2026-06-15&zoom=420&controls=1&debugHud=1&legend=0`

`/debug/plants?catalog=1` shows every species side by side; add `dead=1`
for the dead variants.

#### Looking at the New Year fireworks

- `/debug/profile/game?mode=baseline&date=2026-12-31&controls=1&hud=1&legend=0&zoom=100&newYear=1`

This offers the show without an account or the API. `newYearAt=65` starts it
at that second, `fixedTimeSeconds=0` holds it there for a picture and `sound=1`
turns the sound on. The [guide](./docs/new-year-fireworks.md) has the timeline
and the test on production.

#### Garden flags managed in Vercel

Before shipping a Garden flag that uses `vercelAdapter`, register its exact key
and type in the `gredice/garden` Vercel project. If the Boolean flag starts off,
create it with an explicit `false` default for all three environments.
[Garden flag declarations](./apps/garden/app/flags.ts)

Use a Vercel CLI version that lists `--default-variant` in
`vercel flags create --help`.

```bash
vercel --scope gredice flags create '<flag-key>' --project garden \
  --kind boolean --description '<description from source>' --default-variant false
```

If the key already exists, inspect its settings before making any changes.
Run the command below for `production`, `preview`, and `development` to confirm
what the SDK receives. [Vercel Flags CLI reference](https://vercel.com/docs/cli/flags#reading-the-current-flag-configuration)

```bash
vercel --scope gredice flags datafile --project garden --environment production --json
```

On the Garden `/debug/flags` page, an administrator can confirm the current
value with the override set to **Zadana vrijednost**. A successful response
can still log a missing definition warning when the SDK uses the code fallback.

### Pull request CI

The path filters in `.github/workflows/ci.yml` and `scripts/ci-select.mjs`
select app and package jobs. A single lint job runs the selected app scripts.
The public site builds once per group for accessibility and other browser tests.
Garden runs the Outlet project together, with separate servers for the two
seasonal routes. The WebGL routes that need a built Garden server run in a
separate Chromium job. Ordinary routes run on their own server. Two Chromium
shards each use two workers for mount-only tests without a Next.js build.
The WebGL component groups use observed spec durations and a catch-all
group so new component specs stay covered.

Changes limited to Garden profiling tools run lint and the unit suite, including
the profiler checks. Changes limited to Garden app TypeScript and route specs
keep the built browser suites and skip the isolated WebGL components. Changes
to shared game code, styles, assets, test fixtures or Garden dependencies keep
the full Garden matrix. Changes to release workflows select their owning apps.

Run `pnpm lint:ci-filters` and
`node --test scripts/ci-lockfile-scope.test.mjs scripts/ci-select.test.mjs`
when changing selection rules.

### Full release CI

Manually dispatching the `CI` workflow runs every configured app/package suite,
including Next.js lint/tests and storage, Game/JS and email tests. It does not
depend on changed-file filters; ordinary PR and push filtering is preserved.
PR dependency updates select affected workspaces from the pnpm lockfile, with
full CI for shared configuration or changes the selector cannot scope.

```bash
gh workflow run ci.yml --ref main
```

Record the dispatched commit SHA and final job results. A successful aggregate
from a filtered docs/dependency run does not replace a full release run.

### API routes

Next.js resolves the URL and method from the TypeScript route handlers in
`apps/api/app/api`. Routes reuse the handlers in `apps/api/app/api/_handlers`.

For documented and typed API endpoints, update
[`routeManifest.ts`](./apps/api/app/api/_handlers/routeManifest.ts) alongside the
route. It supplies the OpenAPI group definitions and the types exported from
`api/routes`. Directory and CMS schemas come from the existing database-backed
OpenAPI generator.

### Directory type generation

`packages/directory-types` contains generated public directory API and CMS entity type helpers. Run this after CMS entity types or attribute definitions change:

```bash
pnpm --filter @gredice/directory-types regenerate
```

This refreshes the OpenAPI-derived `src/v1.d.ts` from the directory API docs, then regenerates deterministic CMS entity aliases in `src/cms.ts`.
Use `pnpm --filter @gredice/directory-types regenerate:cms-types` only when `src/v1.d.ts` is already current and only the alias file needs to be refreshed.

## Type checking

Use `pnpm typecheck --filter <workspace>` for workspaces with a `typecheck` script. Turbo can run upstream checks even when the target has no such script. For a Next.js app without one, run `pnpm --filter <workspace> exec next typegen` followed by `pnpm --filter <workspace> exec tsc --noEmit --pretty false`. This checks route, page and layout types without a production build.

Storybook 11 uses the TypeScript 6 compiler API to generate component documentation and Controls. In `apps/storybook/package.json`, `typescript` points to `@typescript/typescript6`, and `@typescript/native` supplies the TypeScript 7 `tsc` binary for type checking.

`openapi-typescript` also uses the TypeScript 6 compiler API. Its compatibility package and patch are configured in `pnpm-workspace.yaml`.

For ordinary `@gredice/game` changes, run Game, Garden and WWW in sequence under one shared slot. All three reuse TypeScript build information within the worktree. Use the root Turbo command when changes also require checks in upstream packages.

```bash
pnpm check:game
```

To limit compiler parallelism further on a busy machine, use the following command.

```bash
GOMAXPROCS=3 pnpm check:game
```

Run `pnpm build --filter garden` or `pnpm build --filter www` only when the change affects Next.js configuration, routing, static assets, bundling behavior, production-only code paths, or when a release/sign-off requires the full build output.

## Development servers

`pnpm dev` starts the default app stack and a Dockerized Caddy HTTPS proxy.
The app names, paths, local domains, ports, and Vercel project names live in
`scripts/app-registry.ts`; update that registry when adding or renaming an app.
The dev proxy writes its Caddyfile from the registry at startup.

- `www`: <https://www.gredice.test>
- `news`: <https://novosti.gredice.test>
- `garden`: <https://vrt.gredice.test>
- `farm`: <https://farma.gredice.test>
- `delivery`: <https://dostava.gredice.test>
- `app`: <https://app.gredice.test>
- `storybook`: <https://storybook.dev.gredice.test>
- `api`: <https://api.gredice.test>
- `status`: <https://status.gredice.test> with `pnpm --filter=status dev`

Dev server ports are worktree-aware. App ports use the registry base port plus
the current worktree's deterministic offset, and linked Git worktrees use proxy
ports derived from the same offset instead of binding `80` and `443`. This lets
a feature/Codex worktree run the same app beside a normal local checkout. The
dev script prints the effective URL for each app; when the HTTPS proxy port is
not `443`, use the printed port-qualified form such as
`https://vrt.gredice.test:8001`. Override the derived slot with
`GREDICE_PORT_OFFSET`, or force proxy ports with `GREDICE_PROXY_HTTP_PORT` and
`GREDICE_PROXY_HTTPS_PORT`.

The dev script verifies the hosts entries for the local `gredice.test` domains and attempts to add missing entries automatically. If it cannot modify the hosts file, add this entry manually and rerun the command:

```text
127.0.0.1 www.gredice.test novosti.gredice.test vrt.gredice.test farma.gredice.test dostava.gredice.test app.gredice.test storybook.dev.gredice.test api.gredice.test status.gredice.test
```

Docker must be running for the proxy. Use `SKIP_DEV_PROXY=1 pnpm dev` only when the local proxy is not needed.

Only one default Caddy proxy can bind ports `80` and `443` at a time. Starting
`pnpm dev` from another worktree stops older `gredice-dev-caddy*` containers
that are holding those ports, then starts the proxy for the current worktree. To
run another proxy concurrently, set `GREDICE_PROXY_HTTP_PORT` and
`GREDICE_PROXY_HTTPS_PORT` and include the HTTPS port in local URLs.

### Development HTTPS certificates

The local Caddy proxy terminates HTTPS. Its internal certificate authority is
stored in `~/.gredice/dev-caddy/<worktree-slug>` unless
`GREDICE_DEV_CADDY_DATA_DIR` points somewhere else. The dev script attempts to
trust the certificate authority automatically for the current OS.

If automatic trust fails, import `root.crt` manually from the Caddy data directory:

- macOS: import `root.crt` into Keychain Access and mark it as trusted for SSL.
- Windows: open `certmgr.msc`, then import `root.crt` into Trusted Root Certification Authorities.
- Linux: run `trust anchor ~/.gredice/dev-caddy/<worktree-slug>/caddy/pki/authorities/local/root.crt`, or use the distribution's certificate tooling.

After the certificate is trusted, browsers should accept the local `gredice.test` HTTPS domains.

## UIer interface reviews

UIer is opt-in. In Admin, use the **Povratne informacije** megaphone button
in the sidebar. Farm has a switch in `/settings` and Delivery has one in the
authenticated app header. Public review links for WWW,
Novosti, Vrt, API documentation, Status, and Storybook are available from
[the development center](https://www.gredice.com/development).

Open a page with `?review=true` to enable its review toolbar, or
`?review=false` to disable it. The switches reload the page when changing review
mode so disabling also removes the vendor script and event handlers. Review
state uses `sessionStorage` scoped to the browser tab and app project; normal
visitors do not load the script. WWW and Novosti keep separate project sessions
even though their public routes share an origin. UIer's **Exit** control also
ends review mode.

| App | Production address | UIer project |
| --- | --- | --- |
| WWW | <https://www.gredice.com> | [Gredice WWW](https://uier.io/app/projects/05lb2p3clzi9) |
| Admin | <https://app.gredice.com/admin> | [Gredice Admin](https://uier.io/app/projects/5uauxu25b2es) |
| Farm | <https://farma.gredice.com> | [Gredice Farm](https://uier.io/app/projects/u0ivn447swyj) |
| Delivery | <https://dostava.gredice.com> | [Gredice Delivery](https://uier.io/app/projects/9lpfhdv02wr6) |
| Garden | <https://vrt.gredice.com> | [Gredice Garden](https://uier.io/app/projects/gsa1vycznbo9) |
| News | <https://www.gredice.com/novosti> | [Gredice News](https://uier.io/app/projects/9yzihw3xk5xq) |
| Status | <https://status.gredice.com> | [Gredice Status](https://uier.io/app/projects/wl3q4fzid2uh) |
| API documentation | <https://api.gredice.com> | [Gredice API](https://uier.io/app/projects/r74n9nr3hokr) |
| Storybook | <https://storybook.dev.gredice.com> | [Gredice Storybook](https://uier.io/app/projects/a8isw8pjmxtj) |

Allow each project its production address and the matching local host from
`scripts/app-registry.ts`. Novosti also runs at
`https://novosti.gredice.com/novosti`; its project must stay distinct from WWW
when reviewing the shared public host. Desktop and Android wrappers reuse the
projects of the web apps they open.

Projects use private reviews with invited reviewers. Public install identifiers
in `packages/ui/src/UierReview/projects.ts` are browser configuration, not
credentials; keep account credentials and reviewer tokens out of source control.

## Environment setup

Use the Vercel CLI for local environment files. If the apps are not linked on the current machine, log in and run the repo script before pulling env vars:

```bash
vercel login
pnpm vercel:link
pnpm env:pull
```

`pnpm env:pull` runs `vercel env pull .env` in every app with a Vercel project in `scripts/app-registry.ts`, including `apps/www`, `apps/news`, `apps/garden`, `apps/farm`, `apps/delivery`, `apps/app`, `apps/storybook`, `apps/api`, and `apps/status`.

### Build validation and deployments

GitHub Actions runs the relevant app builds and tests for pull requests. Use
the local app from `scripts/app-registry.ts` for interactive review. The Vercel
projects deploy `main` to production and have Preview deployments disabled.
GitHub CI builds validate the branch without publishing a hosted environment.

The eight Git-deployed apps share [`scripts/vercel-ignore-build.mjs`](./scripts/vercel-ignore-build.mjs).
For `main`, it checks changes since the app's last successful Vercel deployment.
It ignores project guides, prose under `docs/`, and the repository-only files
listed in the script. With workspace changes in the same range, Turborepo
checks the app and its dependencies. Lockfiles, shared build inputs, release
evidence, and missing history leave the deployment eligible to build. Keep
files consumed by builds or release tooling outside the ignored paths.

#### Storybook production artifact

The `STORYBOOK_VERCEL_DEPLOY_MODE` repository variable controls the trusted
`main` workflow. `artifact` uploads `storybook-static-<sha>` only. `stage`
uploads it to a Vercel Production deployment and verifies the files while the
live domains stay on the current deployment. `promote` also assigns the
production domains after verification. The `stage` and `promote` modes exchange
GitHub's OIDC token for a short-lived Vercel CLI token. Set
`STORYBOOK_VERCEL_OIDC_POLICY_ID` in the `storybook-production` GitHub
environment. Scope the Vercel policy to the Storybook project and the
`storybook-production.yml` workflow on `main` in `gredice/gredice`.
See [Vercel CLI authentication with OIDC](https://vercel.com/docs/cli/oidc).

For automatic `promote` runs, the publisher can skip the Vercel upload when all
changes since the deployment on the live domain are repository-only. CI still
builds the artifact during rollout so a canceled run cannot drop a pending
Storybook change. Stage runs and manual release runs publish the artifact.

Verify `stage` successfully before disabling Storybook's Git production
deployments and setting `promote`. To return to Git builds, unset the variable
and re-enable Git as a Storybook Production deployment source.

### Turborepo remote cache

Turbo build/test results are cached remotely through Vercel for the `gredice` team, which speeds up cold builds locally and in CI.

- Local and worktrees: `pnpm bootstrap` runs `pnpm turbo link --yes --scope=gredice`, which writes `.turbo/config.json` for the current worktree. The link relies on Vercel CLI auth, so run `vercel login` first if it has not been done on the machine. Each linked worktree gets its own `.turbo/config.json` (the `.turbo` directory is gitignored).
- CI: only `TURBO_TEAM=gredice` is set in workflows by default. `TURBO_TOKEN` is intentionally not exported workflow-wide to avoid exposing secrets to pull-request code; remote cache auth must be provided only in tightly scoped trusted contexts.

`pnpm doctor` reports the link status under the optional "Turbo remote cache" check.

### Next.js build cache

Next.js 16.3 enables the Turbopack filesystem cache for development and
production builds by default. Vercel persists `.next/cache` automatically,
while the reusable GitHub Actions workflow persists it only when the caller
sets `nextBuildCache: true`. All eight Next.js apps opt in. On affected pushes
to `main`, CI builds each app once if its cache is missing. PR builds prefer
an exact lockfile match and fall back to the same app, OS, architecture, Node
version, Next.js version and Next.js config. Turbopack revalidates the inputs
on each build. Only the first shard uploads a cache, so place a server build
first in each matrix. PRs reuse a compatible fallback without uploading a
private copy for each lockfile change. Component-only and unit-only shards
skip this cache.

Admin and Farm run their mount-only tests and their remaining tests in parallel
with two Chromium workers per job. Delivery uses two workers for each of its
browser suites. API splits `test:node` across two disposable databases. Its
first job builds the app and runs the other test scripts once alongside the
first half of the Node tests. News and Delivery run `test:ci` after the
workflow builds the app. Use the regular test scripts locally to include the
build.

### Public page revalidation

`apps/app` triggers public `apps/www` ISR revalidation after admin changes to directory plants, plant sorts, and operations. Configure the same `GREDICE_WWW_REVALIDATE_SECRET` in both apps. In production the admin app calls `https://www.gredice.com/api/revalidate/directories`; for preview or custom environments, set `GREDICE_WWW_REVALIDATE_URL` in `apps/app` to the target `www` deployment URL.

### Codex environment setup

Use a lean Codex environment for routine code tasks. Set Node.js to a current `26.x` release when the environment UI asks for an exact version. The repo-owned setup scripts also bootstrap the version in `.nvmrc` if the base image uses an older patch or another major, install the repository-pinned Corepack when it is missing, then use it to install the pnpm version pinned by `packageManager`.

Recommended Codex setup script:

```bash
./scripts/codex-cloud-setup.sh
```

Recommended Codex maintenance script:

```bash
./scripts/codex-cloud-maintenance.sh
```

Override the setup-time Node.js installer with `GREDICE_CODEX_NODE_VERSION=<major-or-full-version>` only when the Codex base image does not already provide a supported Node.js version and a specific release is required.

`./scripts/codex-cloud-setup.sh` installs the `www` Playwright Chromium browser. By default it tries `playwright install --with-deps chromium`, then falls back to browser-only `playwright install chromium` if Codex Cloud's Ubuntu package mirror or apt proxy is unavailable. Set `GREDICE_CODEX_PLAYWRIGHT_WITH_DEPS=browser-only` to skip apt entirely, or `GREDICE_CODEX_PLAYWRIGHT_WITH_DEPS=required` when a task must fail fast unless OS-level Playwright dependencies install successfully.

Recommended Codex environment variables:

```bash
CI=true
NEXT_TELEMETRY_DISABLED=1
TURBO_TELEMETRY_DISABLED=1
PLAYWRIGHT_HTML_OPEN=never
```

Keep agent internet access off by default. Setup scripts already have internet access for dependency installation. If a task truly needs runtime internet access, prefer the common dependency allowlist and read-only HTTP methods.

Start Codex validation with the [focused checks](./QUALITY_SCORE.md#validation). `pnpm dev` starts the local HTTPS proxy and expects Docker, host entries, and Caddy certificate setup. A full app test through Turbo already runs the build dependency.

Avoid `pnpm bootstrap` in Codex unless Vercel auth and project access are configured. It links projects and pulls real environment variables. For most Codex tasks, the checked-in `.env.example` files provide enough safe smoke-test configuration.

For secret-backed integration tests, create a separate Codex environment with the required Vercel credentials, then run:

```bash
npm i -g vercel@latest
pnpm vercel:link
pnpm env:pull
```

## Storage test database (Docker, local Postgres, and PGlite)

`@gredice/storage` tests start a disposable Postgres database automatically through `pnpm --filter @gredice/storage test`.

- **Default path (Docker available):** uses a disposable Docker Postgres container.
- **Local Postgres fallback:** set `GREDICE_STORAGE_TEST_DB_ADMIN_URL` to a local Postgres admin connection URL (for example `postgres://postgres:postgres@127.0.0.1:5432/postgres`). The test scripts will create a unique per-run database, run migrations/tests, and drop that database during cleanup.
- **Embedded fallback:** when Docker is unavailable and no local Postgres admin URL is configured, the scripts use a temporary PGlite database so limited environments such as Codex can still run storage repository tests.

Use Docker or local Postgres when validating behavior that depends on exact Postgres server semantics. The embedded fallback is intended for routine repository tests in service-limited environments.

To run multiple storage-backed suites in one worktree, give each invocation a distinct absolute `GREDICE_STORAGE_TEST_ENV_FILE` path in an existing temporary directory. Database setup, migrations, test execution, and cleanup all use that file. The API checkout integration regression creates its own temporary configuration automatically.

### Local and test environment examples

Each app now includes a checked-in `.env.example` (or `.env.test.example` where needed) with safe local defaults for smoke tests. Copy the file to `.env` in each app when starting from a fresh worktree.

- Local smoke tests should run with placeholders for analytics, email, payment, and similar nonessential integrations.
- Integration tests that validate those providers still require real secrets pulled from Vercel (`pnpm env:pull`) or another secure secret source.
- Never commit real secrets; keep examples sanitized and use them as shape documentation only.

## Asset generation

Coordinate with teammates before editing shared game asset files. Only one person should export shared asset changes at a time.

### Game assets

Game asset source files live as one Blender file per asset under
`assets/game-assets`. The manifest `assets/game-assets.json` defines which
source file exports to each runtime GLB and which assets are preloaded first.

After changing a split Blender file or the asset manifest, regenerate the
exported GLBs and model types from the repo root:

```bash
pnpm generate:game-assets
```

This runs the platform export script from `assets`, writes one GLB per asset to
`apps/garden/public/assets/models`, then runs `pnpm generate:models-types` to
update `packages/game/src/data/gameAssetModels.generated.ts` and
`packages/game/src/models/GameAssets.tsx`. Type generation uses a temporary
combined GLB under `apps/garden/.tmp` and removes it after `gltfjsx` finishes.

Author the close-up model once. The garden derives medium and far geometry
from eligible GLB meshes as needed. A new model exported through this pipeline
picks up LOD through `useGameGLTF`. The rendering rules and geometry budgets
are in [game scene performance](./docs/game-scene-performance.md#model-detail).

Blender must be installed where the export scripts expect it:

- macOS: `/Applications/Blender.app`
- Windows: `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`
- Linux/other Unix-like systems: `blender` on `PATH`, or set `BLENDER_BINARY`.

Use the major and minor version in `assets/BLENDER_VERSION` (5.3; `pnpm
doctor` checks it). Files saved in 5.3 do not open in older versions. GLBs
exported with 5.1 or 5.2 stay until their source changes: the 5.3 exporter
writes the same geometry, node names and material names, and differs only in
the generator string, the order of root nodes (sorted by name) and the float
formatting of material factors. Re-export only the assets you change, so the
other asset hashes, and the copies players have cached, stay the same.

If the steps need to run separately, run `./export.sh` from `assets` on
Unix-like systems or `.\export.ps1` from `assets` on Windows, then run
`pnpm generate:models-types` from the repo root.

To recreate the split Blender files from an old monolithic source, run Blender
against `assets/split-game-assets.py` with `-- --source /path/to/GameAssets.blend`.

For the complete workflow that turns a model into a placeable and purchasable
game entity, including runtime component registration, public block screenshots,
and the directory CMS row, see [docs/game-entity-creation.md](./docs/game-entity-creation.md).

### Operation cover illustrations

Operation artwork lives in `apps/www/public/assets/operation-icons/illustrated`.
Keep the exact operation name as the filename and record generation prompts,
style references, and catalogue assignments in the corresponding batch under
`apps/www/generate/operation-cover-illustrations`.

```bash
pnpm --filter www exec tsx generate/package-operation-cover-illustration.ts <operation-name> <source.png>
pnpm --filter www operation-covers:verify
```

Existing URLs in `/assets/operation-icons/` use byte-for-byte copies of the
same-name approved illustrations. The liquid preparation bottle covers use the
canonical snapshots in `apps/www/public/assets/blocks`, repackaged as 640px
transparent WebPs with a 461px artwork edge. Refresh these compatibility assets
after updating their sources, then run `operation-covers:verify` to check them.

```bash
pnpm --filter www exec tsx generate/refresh-legacy-operation-cover-assets.ts
```

Deploy the new artwork before running `pnpm --filter www operation-covers:sync-urls --operation NAME`
to preview a batch of catalogue assignments. Repeat `--operation NAME` for each
entry and add `--apply` to save the verified assignments. Use
`pnpm --filter www operation-covers:verify-public` to check the published
assignments and rendered cover images.

### Decoration sprite atlas

The decoration atlas pipeline lives in `packages/cdn/scripts` and currently processes source sheets from `apps/garden/data/sriptes`. Regenerate the ground-cover atlas with:

```bash
pnpm --filter @gredice/cdn run regenerate-cdn:decoration-atlas
```

The script extracts source sprites, packs them into stable atlas pages, and writes PNG, WebP, and JSON manifest files under `apps/garden/public/assets/sprites/decorations`. The manifest is the runtime source of truth. Keep sprite names stable, because the manifest uses relative input paths as sprite IDs.

### Print assets

Leaflets and other printed pieces live in `assets/print/<name>` as an HTML source page, its illustrations, the generation prompts, and a committed print-ready PNG. Re-render after editing a page:

```bash
pnpm print:render [name]
```

See [assets/print/README.md](./assets/print/README.md) for page conventions, adding a new asset, and generating illustrations.

## Generated files

- Do not commit build output, caches, `.next`, coverage, Storybook static output, or `node_modules`.
- Generated TypeScript and assets may be committed only when the source change requires it and the generated file is an established tracked artifact.
- For database migrations, follow [RELIABILITY.md](./RELIABILITY.md).
