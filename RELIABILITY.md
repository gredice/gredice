# Reliability Guide

Use this guide for database, storage, background jobs, payments, notifications, generated assets, and failure handling.

## Data ownership

- Database schema and repository code live in `packages/storage`.
- API route behavior lives mainly in `apps/api`.
- Shared API client behavior lives in `packages/client`.
- Payments live in `packages/stripe` and API checkout/Stripe processing code.
- Notifications live in `packages/notifications`, `packages/slack`, `packages/email`, and `packages/transactional`.
- Game and visual garden state live in `packages/game`, `apps/garden`, and generated assets.

## Database changes

- Edit schema under `packages/storage`.
- Run `pnpm db-generate` after modifying schema.
- Mark new indexes on tables in use for a [concurrent build](docs/production-migrations.md#index-builds). Otherwise the migration blocks requests.
- Do not run `pnpm db-push`.
- For shared PRs, leave new migration files out of version control unless explicitly requested.
- Coordinate with maintainers before merging schema work so migrations can be ordered manually.
- Repository changes should preserve existing event/history semantics and avoid silent data loss.

## Consistency and idempotency

- Payment, checkout, delivery, inventory, notification, and cron code must be safe to retry.
- Prefer idempotent updates keyed by durable IDs from Stripe, carts, operations, notifications, or events.
- Validate external metadata before trusting it.
- For new garden blocks, use `getDefaultGardenBlockRotation` when the request
  omits rotation. Validate and write the same footprint. Keep the original
  request for replay checks, including the distinction between omission and
  explicit zero. Never apply placement defaults when reading stored blocks.
- Log enough context to diagnose failures without logging secrets or unnecessary personal data.
- Keep partial failure behavior explicit: skipped, retryable, failed, or completed.
- Readers replay events by time, then ID. Write them with `createEvent` or
  `createEvents`, which date an event when it is saved. Writers that take turns
  on a lock then keep that order. A direct insert into `events` is dated when
  its transaction began, which can be before the wait for the lock.

Seasonal sowing waterings commit a `raisedBed.seasonalSowingOffer.granted` event
with their operations in one transaction under the raised-bed advisory lock.
The event records the originating UTC year/season, reference date, and newly
created operation IDs. Retries and later sowings in that season cannot mint a
second batch; rescheduling or execution dates crossing a boundary do not change
the entitlement. Historical waterings without a grant marker retain per-day
deduplication; their entitlement is recorded when this writer next runs. No
entitlement is inferred from arbitrary existing operation dates.

## Account deletion and refund evidence

Check eligibility before emailing a deletion link, when previewing it and again
under lock during deletion. Accounts with only known free sunflower rewards
(including daily rewards) may be deleted along with those events. Keep free
reward reasons in sync with their writers. Unknown credits, purchases, spending,
ledger entries, invoices, payment transactions, operations and submitted carts
require support review at `kontakt@gredice.com`, even with a zero balance.
Pending physical Advent gifts also require review. Active checkout attempts
must be resolved first.

Return `409` for blocked deletions and explain the next step. Keep all records
intact for review and possible refunds. A failed deletion must roll back all
writes, including the deletion marker, so the account stays usable.

The last membership removal deletes the profile, login credentials, user
submissions, signup and acquisition events, and account and notification mail
logs identified by account, user or a verified sole recipient. Keep another
member’s submission when only the reviewer leaves. Published directory content
survives. Queue public garden preview files for the normal blob cleanup worker
in the deletion transaction. Keep user-level data while another membership
remains. Keep payment evidence and delivery outboxes separate from this
cleanup. Do not log account email bodies or put new deletion credentials in
request URLs. Confirmation links expire after 72 hours.

Delete unassigned starter beds with no operational history. Keep physical
beds and required records, removing account-specific labels. Attempt preview
removal immediately after commit. The Blob outbox retries interrupted work.
Use opaque preview paths and send authentication links in fragments.

The transaction also adds the account ID and, only on the last membership,
the user ID to the private `posthog_erasures` queue. Production API deployments
need `POSTHOG_DELETION_PROJECT_ID` and a sensitive `POSTHOG_DELETION_KEY`
with person read/write access restricted to that EU project. The first attempt
runs after commit. The minute dispatcher uses a timestamp hint and hourly
recovery. Recheck a missing profile after two minutes to allow ingestion.
For a unique match, checkpoint the provider UUID, request deletion including
events and recordings, then discard the local identifier. A submitted job
needs a matching deletion status before removal. Every matching record must
be completed with a valid `delete_verified_at` timestamp. Never delete a merged
profile on a partial match or log identifiers, provider replies or tokens.

Failed attempts warn immediately. Investigate repeated retries and jobs still
awaiting submission after one day. Check deployment credentials and provider
status first. The claim count includes successful status polls. Backoff caps
at six hours.

[PostHog Cloud batches person deletions on weekends](https://posthog.com/docs/privacy/data-storage#asynchronous-data-deletion)
with a two-day cutoff. For alerting, allow a full UTC weekend. Starting
Monday at 00:00 UTC, investigate any still-pending request submitted by the
preceding Thursday at 00:00 UTC. Later submissions get the following weekend.
This threshold affects warnings only. Keep polling until verification.
Resolve ambiguous identities with the provider before retrying.
Do not clear the queue to silence an alert.

Previously sent signup alerts containing personal data need targeted removal
from Slack. New alerts carry no account details.
Provider log retention, backups and mail delivered to recipients are separate
from active storage and must be checked separately during privacy reviews.

Before rollout, check for interrupted deletions from the old flow. This
read-only count finds marked accounts without memberships. Also check for
non-temporary users with neither a membership nor a login. The old deletion
marker does not identify a user. Review those records against backups and
support history before repairing anything. An email address alone does not
establish which account belonged to a user.

```sql
SELECT count(*) AS marked_accounts_without_members
FROM accounts a
WHERE EXISTS (SELECT 1 FROM events e WHERE e.aggregate_id = a.id
              AND e.type = 'account.deletion.started')
  AND NOT EXISTS (SELECT 1 FROM account_users m WHERE m.account_id = a.id);

SELECT count(*) AS unassigned_users_without_logins
FROM users u
WHERE NOT u.is_temporary
  AND NOT EXISTS (SELECT 1 FROM account_users m WHERE m.user_id = u.id)
  AND NOT EXISTS (SELECT 1 FROM user_logins l WHERE l.user_id = u.id);
```

## Background and cron work

- Cron routes live in app route handlers and Vercel config where applicable.
- Protect cron/internal routes with the established auth or secret pattern for that route.
- Make cron work bounded and observable.
- Handle empty work as a successful no-op.
- Avoid making cron jobs depend on fragile client-side state.
- Configurable domain-event automations are documented in `docs/automations.md`.

## External services

- Stripe webhooks must verify signatures before processing events.
- Email and Slack sending should tolerate missing optional configuration by using existing skipped-result patterns when available.
- Vercel Blob, S3/R2, PostHog, OpenTelemetry, Redis, and external APIs should be called through existing helper packages or app-local wrappers.
- Network failures should not corrupt local state.

### Public CMS misses

WWW answers `/ads.txt` and `/app-ads.txt` with empty 404s before the CMS.
Other public paths still support nested and dotted slugs. The directories API
keeps 404s out of HTTP caches so a newly published slug is visible immediately.

On a published page cache miss, storage checks a single slug index under the
same `cms_pages` revision as the page. Only a complete index can rule out a
slug. Above 4,096 entries or 480 KiB of JSON, the cache stores an overflow
marker and storage uses exact lookups. Authorized draft reads bypass the index.

With local Redis binaries and a disposable PostgreSQL test database, run
`pnpm --filter @gredice/storage test:node publicReadCache.node.spec.ts`.
The CMS subtests count prepared queries and Redis keys across unique misses
and check publication changes, witness loss and overflow.

### Homepage public API challenge recovery

Featured gardens, plant statistics and Outlet offers each have three seconds
for the public API read and any recovery combined. Only an unredirected HTML
`403` or `429` with `x-vercel-mitigated: challenge` can trigger a server-only
storage read. Any `x-vercel-error`, `WWW-Authenticate`, featured handler trace
or `Server-Timing` header disqualifies the response. A bare status, explicit
denial, Deployment Protection error or timeout keeps the section's empty
state. Each response must qualify independently.

The API and WWW share the same public readers. Featured gardens recheck
garden and owner visibility and select only carousel fields. Plant statistics
use the published catalogue counts and planting events with the API's cache
invalidation rules. Both the homepage and `/outlet` request offers with
`no-store`. A challenge on any page discards all collected pages. Recovery
reads the whole public list once, evaluates holds and availability, joins
published plant sorts and checks expiry again after loading the catalogue.
The finished list is never cached or replayed.

WWW already has `POSTGRES_URL`. The readers also work without the optional
Redis credentials. The deadline stops waiting for a slow database read.
Already-started queries can still finish and late failures stay handled.
Recovery logs a warning with the API edge request ID. Failed local reads log
the error name, timing, phase and bounded response metadata.

On 23 December 2026 at 08:29:32 UTC, one crawler request to `/` on
`17ed3e001` returned HTTP 200 while both statistics and offers returned 403.
Only featured gardens recorded a confirmed challenge. The other responses
lacked diagnostic logs, and the available inventory at that time is unknown.

On 1 November 2026 at 12:06:12Z and 12:12:03Z, the API edge IDs
`fra1::1793534772-Rdrm9dPL373QPJtoGJcKyT84RcJIbL9O` and
`fra1::1793535123-qEmeA5vVs9HS1KvY1zc7ig1FOC3tdgQ8` returned challenge HTML
without API timing or matching handler traces. This identifies an edge security
challenge, separate from Deployment Protection. A read of
`vercel.firewall_action.count`, filtered to the summary endpoint for
12:00–12:15Z and grouped by `waf_action`, `waf_rule_id` and `rule_category`,
identified exactly two challenges from `sys_dos_mitigation` in the
`system_mitigation` category, one in each incident's five-minute bucket.
These are automatic DDoS mitigations; ordinary request metrics omit them.
The metric has no edge-request-ID dimension, so the correlation uses endpoint,
time, action and count rather than a direct request-ID lookup. A local
read-only production-database smoke with a simulated challenge returned ten
current summaries in 1.4 seconds without Redis credentials; this is one sample,
not a Vercel runtime latency guarantee.

Run `pnpm --filter www test:static-data` for all three loaders and
`pnpm --filter api unit 'lib/outlet/*.node.spec.ts'` for Outlet availability
and pagination. The storage regression
`pnpm --filter @gredice/storage test:node featuredPublicGardenSummaries.node.spec.ts`
checks visibility changes even when ranking invalidation is lost.

## Generated assets and models

- Use existing scripts for generated game assets and model types.
- Do not hand-edit generated model output unless the script output itself is broken and the fix is explicitly temporary.
- Keep generated files deterministic when possible.

## Observability

- Preserve existing PostHog, Vercel Analytics, and OpenTelemetry instrumentation patterns.
- Add event names and properties that match `apps/api/posthog-setup-report.md` or nearby analytics code.
- Use logs for operational diagnostics, not user-facing control flow.

## Logging

Production storage selects the `ws` WebSocket constructor on each Neon client,
without changing the global WebSocket or other pools. Node's native transport
emits a code-less `ErrorEvent` when TCP ends without a WebSocket close handshake,
including after the pool intentionally removes an idle client and sends Postgres
Terminate. `ws` lets the driver treat intentional teardown as normal while
unexpected idle disconnects still emit pool errors and active failures still
reject their queries. See [the transport investigation](./docs/neon-pool-disconnect-investigation.md)
for production evidence, the loopback reproduction, and its limits.

The production Neon pool reports background connection errors with the stable
`storage.neon.pool.error` event, error kind, safe SQLSTATE/transport code when
available, and total/idle/waiting pool counts. Every event is logged at error
level; raw errors, clients, URLs, messages, and stacks are omitted because Neon
attaches the client to the error. The driver removes the failed idle client;
the listener does not retry work, close the shared pool, or intercept query and
transaction failures. Repeated events warrant investigating database availability
and transport health even when the associated HTTP request succeeded.

A connection that is lost while a query or transaction holds it is not logged
here, because its caller gets an error. Inside a transaction that is usually the
failed `rollback`, which does not name the reason for the loss. A second listener
takes that connection out of the pool at once. Without it the loss would end the
process, and Drizzle would keep one place of the pool for every connection lost
at `begin`.

Run its isolated regression without a database:
`pnpm --filter @gredice/storage exec node --import tsx --test --conditions=react-server tests/neonStoragePool.node.spec.ts`.

The public-garden operation-history read retries one page once when an awaited
query fails with a Neon `ErrorEvent`, a transport code, or a PostgreSQL
connection exception. It is reported as `hydrate-garden-operation-events`
(or `hydrate-garden-operation-scene-events` for the compact scene read) with
bounded query counts and the garden ID. The pool discards the failed active
connection and the retry checks out a replacement; it does not reset the shared
pool. Stable `storage.database.read.retry`, `.recovered`, and `.failed` events
omit SQL, aggregate IDs, messages, URLs, stacks, clients, and causes. Other reads
are not retried, and this helper never repeats a write. The offer of a paid
transaction has its own second try: `ensureInvoiceForTransaction` starts again
after any error and logs `Retrying the invoice of a paid transaction`. Its lock
and its search for an existing offer keep it at one offer.

- Keep console messages stable and action-oriented; put request, account, garden, operation, and entity IDs in the second argument object.
- Include the caught `error` in that context object when logging failed critical-path work, except for the explicitly sanitized Neon diagnostics above.
- Do not interpolate IDs or secrets into log messages. Never log tokens; use booleans like `hasToken` when presence is enough for diagnosis.
- Use `console.error` for aborted or corrupt critical-path work, `console.warn` for recovered anomalies, and avoid `console.log` in server paths.
