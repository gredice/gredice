# API production migration checks

[The API build command](../infra/vercel/projects.tf) runs
`pnpm --filter @gredice/storage migrate:deploy` after the API build succeeds
and before activation. A full run executes `migrate:verify` in order.

1. [Index builds](#index-builds) prepare pending migrations.
2. Drizzle applies pending migrations from `src/migrations`.
3. The [Stripe 0078 readback](stripe-checkout-processing-claims.md) verifies
   the journal and claim schema.
4. The [garden-pack 0094 readback](garden-packs.md) verifies the journal,
   readiness, functions, triggers and indexes.

A failure stops the sequence and fails the build. The isolated preview
[host checks](../apps/api/scripts/migratePreviewDatabase.mjs) still run before
any opted-in preview migration. Preview and manual invocations always run
the complete sequence and cannot seed production evidence.

## Index builds

Drizzle applies all pending migrations in one transaction. An index that is
created or dropped there blocks requests to its table until the transaction
ends, and several tables can deadlock with live requests. For a table in use,
write the migration like
[0104](../packages/storage/src/migrations/0104_cursor_pagination_indexes.sql).
It puts each `CREATE INDEX` between `$index$` marks and only runs it if the
index is missing.

Before Drizzle starts, the [build step](../packages/storage/scripts/migrationIndexes.ts)
reads the marked indexes of all pending migrations. It creates each one with
`CREATE INDEX CONCURRENTLY`, and then drops what those migrations drop with
`DROP INDEX IF EXISTS "name"`. Requests continue meanwhile, and the migration
finds the work done.

When you write such a migration:

- Give a changed index a new name. Under its old name, the step would take the
  existing index for the new one and then drop it.
- Use `DROP INDEX IF EXISTS` only if the replacement is marked and its columns
  exist already. The step ignores a plain `DROP INDEX "name"`, which then runs
  in the migration.
- The migration itself builds an index whose table or column it adds. That
  blocks the table. If the table is in use, add the index in the next
  deployment. An empty database gets all its indexes from the migrations.

When it runs:

- A concurrent build needs its own session, so the step connects to Neon's
  direct host instead of the pooler.
- A failed or cancelled build leaves an index that PostgreSQL never reads. The
  next attempt replaces it. Old indexes are only dropped once all new ones are
  usable.
- After three failed attempts the deployment fails before Drizzle starts. The
  last log line before the error names the index. Redeploy to continue where it
  stopped.
- Overlapping deployments build one after the other.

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
after all four commands pass. Overlapping attempts run full checks and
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
