# API scheduled job cadences

All schedule expressions in `apps/api/vercel.json` are UTC. The hourly maintenance
jobs share nominal minute zero to avoid introducing extra wake windows. Each run
can start up to one minute later because of the explicit Schedules jitter window;
the polling-delay estimates below exclude this additional minute. This preserves
the approved first cadence reduction in #5090. The due-work dispatcher in #5085 removes the
remaining idle minute/five-minute PostgreSQL polling from these workers.

## Vercel Schedules

API, Status, and News declare their production jobs in static `schedules` in their
respective `vercel.json` files. Each entry has a stable name, a path and cron expression, `requestMethod: "GET"`, and `jitter: 1`. The default timezone
remains UTC. GET is explicit because path schedules otherwise default to POST;
existing handlers and their `CRON_SECRET` checks continue to apply. No SDK or
queue migration is needed. See [Vercel's migration guide](https://vercel.com/docs/schedules/migrate-from-cron-jobs).

Schedules is currently beta. Gredice's Pro plan supports the minute dispatcher
and five-minute payment recovery. Runs can overlap or be delivered more than
once, so existing durable claims, idempotency, provider-submission fences, batch
limits and recovery scans remain required. The minute dispatcher can take up to
two minutes to discover newly eligible work, before worker processing time.

Status flushes its system activity buffer and runs retention at minute zero.
Domain activity arrives through the API dispatcher. Between flushes,
the five-minute pressure check reads Redis and drains the buffer early only
when needed. See [Status buffering](../apps/status/README.md#buffered-ingestion).

The [farm weather cron](weather-history.md) shares minute zero and the
public farm projection with the current weather and alert endpoints.
Weather history has a separate, opt-in Azure cutover. Farm snow changes and
notification state stay in PostgreSQL.

New production schedules start active; new Preview schedules start inactive.
Keep previews inactive unless explicitly testing their isolated environment.
Enabled/disabled state persists across deployments. Keep schedule names stable
to retain state and execution history. A promotion or rollback reconciles static
schedules to that deployment's configuration. Never retain a legacy `crons`
entry alongside its replacement: that would run the job twice.

Use a Schedules-capable Vercel CLI (validated with `65.16.0`), with the intended
app already linked to its matching project under the `gredice` team:

```bash
pnpm dlx vercel@65.16.0 schedules list --cwd apps/api --scope gredice --json
pnpm dlx vercel@65.16.0 schedules inspect work-dispatch --cwd apps/api --scope gredice
pnpm dlx vercel@65.16.0 schedules executions list work-dispatch --cwd apps/api --scope gredice
```

After release, match each production schedule to its configured path and expression.
Verify GET delivery, one-minute jitter, active state, execution receipts, and the removal
of legacy Cron Job definitions in each project. Verify preview schedules remain
inactive. Invoke a schedule manually only when its business side effects are
appropriate; a deployment's READY state alone does not prove worker success.

| Job | Schedule | Delay and recovery |
| --- | --- | --- |
| Advent reminders | Hourly at minute 59 during the Advent reminder window | The worker checks for due reminders for the current door. A run that reaches the midnight Zagreb cutoff or later can no longer send reminders for the previous door. |
| Web Push | Hourly, minute 0 | Up to an hour of polling delay; existing quiet-hours eligibility, retry claims and expired-message checks apply. |
| Farm weather | Hourly, minute 0 | Fetches DHMZ over verified HTTPS. On failure it can use a verified forecast fetched less than two hours ago, provided the issue time is still fresh and there is a forecast entry within 90 minutes of the run. Without a usable forecast the run fails before writing history or changing snow. The weather-alert scan runs independently. |
| Delivery-ready email | Hourly, minute 0 | Existing ten-minute batching delay remains; total delay is approximately 10–70 minutes. Delivery-lifecycle email remains separate. |
| Delivery notification health | Hourly, minute 0 | Explicit 135-minute failure window covers one missed hourly run and 15 minutes of jitter. Feature flag, failure-rate thresholds and ten-minute stale/ambiguous queue age remain unchanged. |
| Social publishing | Hourly, minute 0 | Up to an hour of publishing delay; committed queue/schedule edits publish Redis hints. The hourly recovery preflight checks eligibility before any Admin request. Empty passes do not call Admin or revalidate its page. |
| Social confirmation | Minute dispatcher, Redis gate | Check only submitted receipts that are due. The hourly recovery preflight also discovers recent submissions with missing hints. |
| Outlet lifecycle cleanup | Hourly, minute 0 | Read-time offer expiry and hold availability remain authoritative; active checkout reservations stay protected. |
| Stripe checkout orphan recovery | Every five minutes, Redis gate | Created/bound attempt events publish hints. Outstanding attempts retain five-minute discovery/recovery; empty polling avoids PostgreSQL after hourly recovery. Maintenance always forces the existing aggregate drain preflight. |
| Account erasure | Minute dispatcher, Redis gate | Check up to 12 due PostHog erasures. The hourly recovery scan catches missed signals and expired claims. Garden preview cleanup uses its separate outbox. |
| Preview Blob deletion outbox | Daily at 03:00 UTC | Immediate unpublish/delete attempts remain in the garden mutation routes. Failed attempts remain durable for daily recovery. |
| Garden preview orphan scan | Daily at 03:00 UTC | Shares the maintenance window. Only the scan lists `garden-previews/` and advances its saved cursor. |

Hourly push, delivery-ready and social workers process up to twelve of their
previous five-minute batches per invocation (up to 1,200 push attempts, 2,400
ready requests and 240 social posts). They start no new batch after four minutes
and have a five-minute function maximum. A short/empty batch ends the pass;
retries, partial recipient failures and lack of progress stop repeated immediate
provider attempts. Capacity exhaustion returns non-success rather than silently
claiming the queue drained. The accepted polling delay assumes the worker is
within that capacity; monitor burst/backlog counts as well as average traffic.

The Blob outbox worker claims at most 100 rows per batch with eight delete
workers, at most ten batches per invocation, and starts no further batch after
45 seconds. Every batch shares a ten-second Blob abort deadline, and the function maximum
is 120 seconds, leaving at least 75 seconds after the final batch starts for
provider cancellation and durable result persistence. Claim expiry and exponential
retry backoff remain unchanged. Partial failure and potential leftover backlog
return a non-success status; the aggregate capacity warning identifies a daily
window that requires attention. Unclaimed rows and interrupted claims remain
durable. A read-only production query at 2026-10-02 02:53 UTC found zero pending,
due or previously failed rows. Completed rows are deleted, so this snapshot
does not establish historical creation throughput; compare subsequent daily
claimed/deleted counts and capacity warnings before treating capacity as proven.

### Garden preview cleanup

`garden-preview-blobs` and `garden-preview-blob-deletions` have independent
one-minute jitter and can start in either order. The orphan scan reads public
references and all deletion outbox paths in one PostgreSQL statement. A preview
replaced or removed during this read is protected on either side of the
transaction. The scan skips queued paths even during a claim or retry backoff.
Only the outbox worker and immediate deletion attempts manage those claims.

After authorization, the scan atomically claims its existing cursor row using
the [scheduled time](https://vercel.com/docs/schedules/handling-runs#request-headers)
(`ce-vssscheduledat`, before jitter). Duplicate deliveries skip the listing.
Calls without schedule metadata use the 40-second work window since the last
cursor update. The scan keeps the 24-hour minimum age, 500-item pages, 5,000-blob
limit and 100-URL delete batches. It saves progress after each page and clears
the cursor at the end or on a listing error with a cursor. A budget stop keeps
the last saved cursor for the next daily scan.

The preview scan and hourly `wallpaper-blobs` cleanup each give Blob requests
a shared 40-second deadline from the start of the run. At the deadline the
handler aborts the active list or delete, stops waiting for the SDK and starts
no more requests. It logs the operation and returns `stoppedForTimeBudget`
with partial counts. Only confirmed deletions count toward `deleted`. A later
scan can rediscover files left behind. Verify the schedules and execution
history with the read-only commands above, without triggering a cleanup.

## Prompt work and idle recovery

`/api/internal/cron/work-dispatch` replaces five separate minute schedules
with one minute invocation. It checks the existing Silo Redis service before
running the existing workers concurrently. PostgreSQL remains authoritative;
Redis stores only a job generation, due timestamp and recovery timestamp.

| Worker | Signal / next due time | Normal delay / recovery |
| --- | --- | --- |
| Status domain activity | Committed marker or future release in `live_domain_outbox` | Production API dispatches within a minute when configured. Hourly recovery checks pending work for legacy writes and missed hints. |
| Automations | Definition edits, committed new runs and retries; remaining runnable event backlog and stale run locks | Eligible events/runs within one minute plus the existing bounded processing time. Calendar schedule discovery and missed signals recover each UTC hour. |
| Order-confirmation email | Paid-cart outbox commit, safe retry and provider-reconciliation transitions | Within one minute after enqueue/retry eligibility. Claim expiry and uncertain-provider reconciliation remain scheduled; uncertainty never causes a resend. |
| Checkout notification | Durable operation/delivery outbox commit and safe retry | Within one minute after eligibility; existing claims, recipient ordering, idempotency and uncertain-send fences apply. |
| Delivery-lifecycle email | Notification commit and retryable failures; deferred quiet-hours time and pre-send lease expiry | Within one minute after eligibility. Preference checks, notification expiry, quiet hours and provider-submission fences apply. Disabled rollout workers do not query the queue. |
| Delivery-lifecycle reconciliation | Committed delivery domain events, with processed/decision markers excluded | Within one minute for new source events when both rollout flags and the canonical rollout timestamp enable the worker. Source reconciliation is bounded; remaining source work retains its hint. |
| Tracking retention | Shared minute-zero maintenance; no minute poll | Hourly physical cleanup. Delivery tracking, customer projection and rerouting continue enforcing the existing two-minute exact-location expiry at read time. |

All workers retain their existing batch, time and claim limits. Backlog beyond
those limits remains due for another pass; the delay assumes sufficient worker
capacity and healthy providers. The minute dispatcher still costs one Vercel
invocation each minute, even when every worker is idle. It removes four other
minute invocations and makes its own empty pass Redis-only. Hourly retention
removes a further 1,416 scheduled invocations per day: together 7,176 per day
(215,280 per 30 days), relative to the cadence-only configuration in #5090.

Signals publish after transaction commit. Nested savepoint rollback discards
its hints; outer rollback discards all hints. Publication failure is logged with
job/error name and never changes a committed business response. Each publication
increments a Redis generation and keeps the earliest due timestamp. The worker
acknowledges only its observed generation, so an enqueue/retry racing with its
final projection cannot be cleared. An interrupted worker never acknowledges
its hint; existing durable claims handle subsequent retries safely.

The first poll in each UTC hour runs bounded recovery against PostgreSQL,
including after signal eviction or an older producer missed publication. A
healthy empty hour then avoids database reads until work arrives or the next
hour. Redis configuration/transport failure fails open to the original worker
polling behavior and emits sanitized diagnostics for transport errors; it does
not provide idle database savings. Missing producer credentials instead fall
back to hourly recovery, so configure every producer before rollout.

Disabled delivery workers still read the signal and return their rollout
response without querying the queue. After a successful check they skip the
Redis acknowledgement only when the signal is empty and already checked in
the current UTC hour. Workers still acknowledge the observed generation
on hourly recovery and forced runs, when a hint is pending or scheduled for
later, or when the last check is ahead of the worker clock.

## Social publishing confirmation

The Admin worker saves the provider receipt and signals `social-confirmation`.
The API minute dispatcher calls Admin's `POST /api/social-publishing/confirm`
with `SOCIAL_PUBLISHING_QUEUE_SECRET` when work is due. It uses the same
Admin base URL as the publishing worker. Outside production, set
`GREDICE_ADMIN_APP_URL` explicitly. This endpoint only reads provider status.
The separate hourly publishing queue still owns post creation.

Each pass takes up to 12 submitted posts, with four concurrent lookups and
an eight-second timeout per lookup. The first check is due after one minute.
Further delays are 2, 5, 15, 45, 120 and 360 minutes from the previous check.
A claim consumes one attempt before the network call and expires after two
minutes. A later worker can recover it. The saved version and receipt must
still match before any result is applied. The dispatcher projects the next
due time from PostgreSQL after each successful pass.

Checks stop after seven attempts or 24 hours from submission, whichever comes
first. Recent eligible submissions from before rollout use the same window.
An unavailable or contradictory result never permits automatic resubmission.
Only a confirmed retryable rejection offers a manual retry for that placement.

- [Buffer](https://developers.buffer.com/types/Post.html) reads the original
  automatic post by ID and verifies its channel, including older Meta receipts.
- Direct Facebook checks the Page post, Story or video publication phase.
  Instagram and Threads check the final media ID. A ready upload alone
  cannot establish publication.
- [TikTok](https://developers.tiktok.com/docs/en/content-posting-api-track-post-status)
  reports completion for the selected privacy setting. This does not imply
  public visibility. [Google Business](https://developers.google.com/my-business/reference/rest/v4/accounts.locations.localPosts)
  and [LinkedIn](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api)
  require a live or published state. LinkedIn needs read access to the author.
- X and Reddit already return post creation evidence. They need no polling.
- WhatsApp uses [signed Meta webhooks](https://developers.facebook.com/docs/graph-api/webhooks/getting-started).
  To enable receipts, configure Admin's server-only
  `SOCIAL_PROVIDER_WHATSAPP_APP_SECRET` and
  `SOCIAL_PROVIDER_WHATSAPP_WEBHOOK_VERIFY_TOKEN`. Subscribe the WhatsApp
  Business Account to `messages` at `/api/social-publishing/whatsapp`
  on the Admin origin. Use the same verify token in Meta. Delivery and read
  receipts must match the sender phone ID, recipient and message ID.
  An early receipt for an in-flight send gets HTTP 503 so Meta can redeliver
  it after the send response is saved. Repeated receipts are idempotent.
  Without the callback, check the destination manually. No polling job runs.

## Configuration and rollout

API, Admin, Garden, Farm and Delivery must share the same **server-only**
`GREDICE_SILO_KV_REST_API_URL` and `GREDICE_SILO_KV_REST_API_TOKEN`. Production
uses a shared stable `due-work:v1:production` namespace; previews include the
deployment source SHA and do not consume production hints. The Silo Redis service
must support atomic `EVAL`. No new database schema or paid service is required.

Deploy producer credentials and source before depending on hints. Confirm the
managed-definition synchronization in #5083 is also deployed: an older runner
that rewrites defaults every pass can keep publishing automation hints.
Consumers remain compatible with old producers through bounded hourly recovery.
For rollback of the dispatcher, restore the five original minute schedule paths
and minute retention in the same deployment as the old consumer source. Retain the separate
five-minute payment recovery and all checkout maintenance/drain requirements.

Identical empty checkout reconciliation resets now append no event, including
concurrent reset calls. Actual cursor advancement and nonempty-to-empty resets
remain append-only under the shared transaction advisory lock.

Status runs `status-probes` every 30 minutes at :00 and :30 UTC, independently
of page visits. It checks the public WWW, Garden, Farm, Storybook and API roots
for 200 and `https://app.gredice.com/admin` for an unauthenticated 401.
These requests and customer traffic can wake the database. Keep equivalent
outage and authentication coverage when evaluating lighter endpoints.
The [status runbook](../apps/status/README.md#availability-rollout) describes
Azure history, the 45-minute freshness limit and independent alerts.

After merge, verify the exact production deployment SHA and deployed schedule
configuration and shared producer credentials without logging their values.
Compare scheduled invocation counts, Redis-only skips, recovery scans, retry
latency and Neon active CU-hours over a matching 72-hour window. Include availability probes,
status ingestion, maintenance and real traffic in the remaining wake sources.
That production measurement remains pending; local tests and empty backlog
snapshots establish neither the monthly infrastructure budget nor database sleep.

## Optional dispatcher attribution

Set server-only `DUE_WORK_ATTRIBUTION=1` on API for a short production measurement
window, then unset it. It is disabled by default and adds no Redis or PostgreSQL
operations. Each authorized `runDueWork` pass emits one `due-work-dispatch`
record with a fixed job name and these fields:

- `reason`: `idle-signal` for a Redis-only skip, `recovery-preflight` for a
  durable-queue projection that skipped its worker, or a worker run caused by
  `due-signal`, `hourly-recovery`, `forced`, `disabled`, or `redis-unavailable`.
- `signalAvailable`, `recoveryDue`, and `workerStarted`: distinguish missing or
  failed Redis from healthy hints, recovery scans and actual worker invocations.
  A recovery preflight accesses PostgreSQL even if its worker was skipped. A
  disabled worker keeps its existing rollout response without a due projection.
- `durationMs`: elapsed time for the signal check, optional preflight, worker and
  acknowledgement. It is wall time, not billed CPU or database time.
- `signalLatenessMs`: the nonnegative interval from the observed Redis due hint
  to worker start, or `null` when no due hint exists, no worker starts, or the
  worker is disabled. It includes time spent checking Redis. This is a
  due-signal-to-start proxy; it does not measure each business enqueue, provider
  acceptance, recipient delivery or the latency of every item in a batch.
- `status` and `success`: worker HTTP status and the existing response success
  policy, including HTTP 200 with `success: false`. Skips report 200/true. A
  thrown worker or malformed successful response retains its original exception;
  `thrownPhase` distinguishes `worker` from `response`, and `success` is `null`.
- `acknowledgement`: `acknowledged`, `raced`, `error`, `missing-signal`, or
  `not-attempted`. Worker failure never clears its hint. A successful worker
  with a raced or failed acknowledgement retains its successful response.

Records contain no request/account/queue IDs, raw timestamps, URLs, headers,
payloads, error text or response bodies. Logging failures never affect business
results. The Vercel log's deployment/time metadata supplies the measurement
window; group by job and reason and inspect acknowledgement failures separately.
Only `idle-signal` establishes a Redis-only skip. Missing-signal fail-open runs,
recovery preflight skips and disabled worker responses do not establish database
savings. Combine these records with durable queue/backlog and provider evidence,
exact deployment readback, traffic and costs; attribution alone does not prove
end-to-end notification latency or the infrastructure budget. Exclude attribution
overhead when comparing normal operating costs.
