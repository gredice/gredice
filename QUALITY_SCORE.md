# Quality Score

Use this as the handoff bar.

## Readiness

- `0`: Does not run or leaves known broken behavior.
- `1`: Narrow happy path only.
- `2`: Request is implemented with meaningful edge/test gaps.
- `3`: Targeted implementation with relevant checks passing.
- `4`: Handles edge cases, failure states, accessibility, and cross-app/package impact.
- `5`: Production-ready for critical paths: verified behavior, migrations/observability considered, no unexplained risk.

Aim for `3` on small low-risk changes and `4+` for shared, public, payment, inventory, delivery, auth, or database work.

## Validation

Run from the repo root. During iteration, run the tests for the behavior you changed. Group related files in one invocation. A full app test through Turbo also builds the app.

```bash
pnpm --filter @gredice/game unit src/scene/weather/gardenFootprint.unit.ts
pnpm --filter api unit 'lib/auth/temporary*.node.spec.ts'
pnpm --filter @gredice/storage test:node accountsRepo.node.spec.ts
pnpm --filter www test:cms-pages
pnpm --filter app test:component tests/social-integrations-overview.spec.tsx -g 'long account key'
pnpm --filter garden test:component tests/items-hud.spec.tsx -g 'phone dock'
pnpm --filter garden test:webgl tests/stars-depth.spec.tsx
```

For Game and API, `unit` accepts workspace-relative paths and quoted globs. Explicit selections run in isolated processes. With no paths it runs all [local units](./WORKSPACE.md#local-unit-tests). Use the existing package scripts for other suites.

For Admin and Garden [component tests](./WORKSPACE.md#local-component-tests), start with the affected cases. Rerun failures with `--last-failed` before widening coverage. Keep the same config and output directory for the retry.

For broader checks, choose the relevant commands below.

```bash
pnpm lint --filter <workspace>
pnpm typecheck --filter <workspace>
pnpm run test --filter <workspace>
pnpm build --filter <workspace>
```

Shared package changes need checks for the package and relevant consumers. For ordinary `@gredice/game` updates, run the focused units and then `pnpm check:game` once for Game, Garden and WWW. Reserve app builds and Playwright suites for routing, static assets, bundling, production behavior, visual changes, or user flows. Use the [shared local check runner](./WORKSPACE.md#heavy-local-checks) for large suites.

Docs-only changes: `git diff --check`.

If a required check cannot run, report the command and concrete reason.

## Testing

- Unit-test pure domain logic, parsing, validation, and repositories.
- Use Playwright for app flows, accessibility, and visible regressions.
- Preserve `apps/www` sitemap-driven route, accessibility, and metadata tests for public page work.
- Storage/API changes should cover validation, auth, success, failure, and relevant repository behavior.
- Shared UI changes need Storybook coverage and a consuming-app check when behavior changes.

## Review

- Scope matches the request and preserves existing user changes.
- Types come from shared contracts where possible; no avoidable `any`, non-null assertion, or `as`.
- Relevant loading, empty, error, disabled, and success states are handled.
- Mutations invalidate or revalidate the right data.
- Public pages preserve metadata, structured data, accessibility, and responsive layout.
- Secrets/private data are not logged, rendered, or sent to the client.
- New dependencies are justified and added to the right workspace.

## Docs

Update docs when behavior, setup, scripts, architecture, or contributor expectations change. Keep them repo-specific and remove stale guidance.
