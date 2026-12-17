# API production migration checks

[The API build command](../infra/vercel/projects.tf) runs
`pnpm --filter @gredice/storage migrate:deploy` after the API build succeeds
and before activation. A full run executes `migrate:verify` in order.

1. Drizzle applies pending migrations from `src/migrations`.
2. The [Stripe 0078 readback](stripe-checkout-processing-claims.md) verifies
   the journal and claim schema.
3. The [garden-pack 0094 readback](garden-packs.md) verifies the journal,
   readiness, functions, triggers and indexes.

A failure stops the sequence and fails the build. The isolated preview
[host checks](../apps/api/scripts/migratePreviewDatabase.mjs) still run before
any opted-in preview migration. Preview and manual invocations always run
the complete sequence and cannot seed production evidence.

## When a build can skip PostgreSQL

Only the production Vercel API project on `main` can reuse a result. The
[runner](../packages/storage/scripts/migrationEvidence.ts) requires all of
the following.

- The checked-out HEAD matches the build SHA. Its first parent, read directly
  from the commit even in a shallow checkout, matches Vercel's
  [last successful deployment SHA](https://vercel.com/docs/environment-variables/system-environment-variables#vercel_git_previous_sha).
  Keep the existing API ignored build step and system variables enabled.
- The existing non-evicting Gredice Redis store has a matching, unexpired
  success record for that SHA. An HMAC binds the complete `POSTGRES_URL`,
  production project ID and inputs. Redis receives opaque digests and attempt
  identifiers. No additional settings or credentials are required.
- The deployed inputs match byte for byte, including file names, migration
  SQL and metadata, schema, runner, readback commands and helpers. The digest
  includes the storage source and scripts, internal JS and directory-types
  sources, manifests, Drizzle and TypeScript configuration, workspace file,
  lockfile and Node version. This deliberately rechecks some unrelated shared
  source edits. Include any new external verification inputs in the digest.

Redis atomically advances a matching record to the new SHA without extending
its 24-hour lifetime. Otherwise it replaces the previous record with an
attempt identifier **before** migration. Only that attempt can record success
after all three commands pass. Overlapping attempts run full checks and
disable reuse until an hour passes without another overlap. The marker
coordinates evidence only. PostgreSQL retains its existing transaction and
locking behavior.

A missing or unreadable record, Redis outage, unverified checkout, deployment
gap, rerun or rollback takes the full path. A build that fails after recording
success cannot supply the required successful predecessor SHA for the next
commit. Redis errors never turn a failed migration into a pass or block an
otherwise successful full run.

## Operations

Check the production build log for `Recorded verified migration inputs.` after
both readbacks, or `Migration and both readbacks already verified. Skipping PostgreSQL.`
on reuse. The latter skips only the migration command's database work.

A database restore or manual schema change behind an unchanged connection
URL is invisible to a build without a database read. Before resuming deployment
after such maintenance, invalidate `gredice:api:production:migrate:deploy` in
the Gredice Redis store or redeploy the current successful SHA for full
verification. Reuse never extends the original expiry.

Run the isolated tests from the repository root with
`pnpm --filter @gredice/storage exec node --import tsx --test --conditions=react-server tests/deployMigrations.node.spec.ts`.
They stub the PostgreSQL command. The Lua test uses local `redis-server` and
`redis-cli` with a disposable Unix socket.
