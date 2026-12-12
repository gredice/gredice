# Delivery Android verification and recovery

Use this record for [#4358](https://github.com/gredice/gredice/issues/4358)
and [#4366](https://github.com/gredice/gredice/issues/4366). Link the sanitized
release record to [#4147](https://github.com/gredice/gredice/issues/4147) alongside
the [shared Delivery checks](./delivery-production-rollout.md). Keep the
[0.1.1 (2) feasibility result](https://github.com/gredice/gredice/issues/4359)
separate. That Play install displayed two fixture destinations in the car.
An integrated build must obtain a route through an authorized native session.

## Reproduce the local checks

From the repository root, use Node 26, the pinned pnpm, JDK 17, the Android SDK
packages in the [emulator workflow](../.github/workflows/delivery-android-emulator.yml)
and Docker. Use a clean test shell without deployment secrets.

```sh
pnpm --filter @gredice/delivery-android contract:validate
pnpm --filter @gredice/delivery-android store:validate
node --test scripts/digital-asset-links.test.mjs scripts/delivery-play-internal.test.mjs scripts/delivery-play-reviewer.test.mjs
pnpm --filter @gredice/delivery-android android:verify
pnpm --filter delivery test:unit
pnpm --filter api exec node --experimental-test-module-mocks --import tsx --test --conditions=react-server \
  'lib/delivery/*[Mm]obile*.node.spec.ts' lib/delivery/deliveryAndroidAutoFlag.node.spec.ts \
  lib/http/deliveryMobileAuthValidator.node.spec.ts 'lib/auth/*.node.spec.ts'
pnpm --filter @gredice/storage test:node deliveryNativeAuthRepo.node.spec.ts \
  ../../scripts/delivery-android.integration.ts
```

The [integration test](../scripts/delivery-android.integration.ts) requires
a disposable PostgreSQL database. The storage harness starts one. It seeds a driver,
one account and two public-place stops, issues a grant directly, then exercises
the mobile handlers. Check S256 exchange, single use, web audience rejection,
two rows, ETag 304, rotation, simulated phone progress, a new current stop,
disablement, revocation, rejection of the old refresh credential, re-pairing
and the completed run. Browser consent, real rate limiting and App Links need
separate testing. No reusable account survives the test.

Boot a fresh API 28 Google APIs emulator and an API 36 AOSP ATD emulator in turn.
Run the following on each with its own serial. The script installs both debug APKs,
changes notification permission and force-stops the app. Use disposable devices only.

```sh
adb devices
ANDROID_SERIAL=emulator-5554 bash scripts/test-delivery-android-emulator.sh
```

Require a positive instrumentation result for every invocation. The save and
restore phases use real Keystore storage and synthetic responses in separate
processes. API 33+ also exercises permission denial and grant. The test APK
contains the [two-stop projection](../apps/delivery-android/app/src/androidTest/assets/reviewer-route.json).
Never include it in a driver build. Library tests use a test host, so rendered
host layout and actual navigation still need the checks below.

## Reviewer isolation

**Block release to external reviewers with an ordinary production driver.**
The [driver dashboard](../apps/delivery/lib/deliveryDashboard.ts) loads unassigned
batches across accounts. This includes contact, address and notes even if the
current driver has an active synthetic run. The native route has narrower scope.
Do not issue reviewer credentials until server-side isolation covers the phone,
other reachable endpoints, mutations, notifications and the native projection.

The disposable drill checks the real dashboard and mobile projection against
the [reviewer fixture](../apps/delivery-android/store/google-play/hr-HR/review/app-access.md).
It requires `SNAPSHOT_MATCH` with the two intended stops and no dispatch batches.
It then inserts an unrelated synthetic order on another account. The ordinary
driver's phone result must trip the negative control (`DISPATCH_VISIBLE`).
The native response should remain unchanged. A passing drill confirms detection
of this risk. It cannot authorize reviewer access.

For a proposed isolated reviewer identity, repeat the unrelated-order test
with synthetic data. Pipe an in-memory JSON object containing `dashboard`
(the phone dashboard response) and `projection` (the native active-route
response) to `node scripts/delivery-play-reviewer.mjs` on a trusted test machine.
The tool accepts standard input and emits a fixed result code. Never save
payloads, credentials or cookies as files or CI artifacts. Require the same
two intended deliveries and no dispatch visibility even after the unrelated
order appears. Check session expiry, re-pairing, completion and reset. Verify
that the reviewer can neither read unrelated data nor affect real orders by
any phone action. This snapshot check covers only selected fields. Review the
remaining synthetic contents and authorization controls separately.

## Protected package and internal test

1. Reconcile the highest version ever uploaded, including inactive artifacts.
   Choose a higher code in [version.properties](../apps/delivery-android/version.properties)
   and the matching Croatian notes. Use the approved main commit containing the
   API and app changes. Verify the API deployment separately.
2. Follow [Android release](./android-play-release.md). For packaging alone select
   Delivery, `internal-test`, blank `deliveryInternalVersion` and disable GitHub
   release creation. Check the emulator jobs, signer, bundle identity, dependency
   report, mapping, provenance and SHA-256 manifest. The upload key and Play
   app-signing certificate serve different purposes.
3. Before authorizing an internal upload, check the tester list, deployment flag,
   [reviewer isolation and repeatable sign-in](../apps/delivery-android/store/google-play/hr-HR/review/app-access.md).
   Stop if any phone workflow can reach real customers or trigger real fulfillment.
   An upload requires an explicit new dispatch with the exact code, separately
   protected credentials and approval. Recheck that run's artifacts. Do not also
   upload manually. Verify the committed track, Console status and installation.
4. For a full handoff, check the [three genuine captures](../apps/delivery-android/store/google-play/hr-HR/graphics/screenshots/README.md)
   and run `node scripts/validate-android-store-listing.mjs apps/delivery-android`.
   Confirm the [listing declarations](../apps/delivery-android/store/google-play/hr-HR/review/listing-details.md)
   and [Data safety answers](../apps/delivery-android/store/google-play/hr-HR/review/data-safety.md)
   against the deployed TWA, API and Play build. Retest the full bundle internally.

## Integrated matrix

Use the [Desktop Head Unit](https://developer.android.com/training/cars/testing/dhu)
with an Android Auto host and the Play-installed candidate. A stock stub or a
sideloaded diagnostic APK cannot establish Play association. Use a synthetic
driver for captures. Have a passenger record observations during road tests.

| Area | Exercise and pass condition |
| --- | --- |
| [#4361](https://github.com/gredice/gredice/issues/4361) | Verify the Play certificate, verified HTTPS callback and full-screen TWA. Check the visible Custom Tab fallback on a separate unassociated install. From signed out, pair a driver and separately an admin choosing between accounts. Reject invalid callbacks and ineligible accounts. Expire access, rotate once, revoke, disconnect and re-pair. No old rows survive a user or account change. |
| [#4363](https://github.com/gredice/gredice/issues/4363) | Check signed out, loading, no run, current pickup, current delivery, bounded next rows, retry order, 304, reroute, completion, missing estimate, invalid coordinate, timeout and unsupported response. The current row stays first. Each action needs valid coordinates and metrics. Only a fresh paired snapshot may show actions offline, for at most two minutes with a warning. Verify recovery and no polling when stopped. |
| [#4364](https://github.com/gredice/gredice/issues/4364) | Test each row with Maps as default and then another eligible default where available. Confirm one destination and one launch per tap, including repeated taps. Test stale rows, no handler, host and security failure. Return after advancing the run on the phone and verify refresh before another launch. No inferred delivery progress. |
| [#4365](https://github.com/gredice/gredice/issues/4365) | Check one quiet, generic notification, denied permission, posting failure, tap after process recreation, launcher return, lock and app switch. Confirm cancellation on terminal or replaced sessions and routes. Record dashboard placement only as a host observation. |
| Host quality | Run portrait and wide layouts, light and dark, touch and rotary. Check Croatian clipping, focus order, accessibility, action count, template depth and driving restrictions. Verify that phone-only controls stay on the phone. |
| Privacy | Inspect synthetic network, storage, backup rules, logs, analytics, crash reports, outgoing intents and notification. Only the selected coordinate may leave in the navigation intent. Stop on exposed private data. Retain sanitized counts and observations only. |

For closed-track sign-off require integrated POI acceptance and authenticated
multi-stop drives by at least two representative testers using a physical phone
and real Android Auto head unit. Verify lost/weak network and recovery, lock,
return from Maps and changes made in the phone workflow. Record availability of
an alternative navigator. Coordinate battery and thermal observations with
[#4131](https://github.com/gredice/gredice/issues/4131). Do not add location sampling.

## Diagnostics and promotion

In the API project's private application logs, select the candidate deployment
and time window. Use the following grouping queries on structured event fields.
Keep counts only. Check HTTP status totals for the mobile route separately,
since the switch and auth middleware can reject a request before projection.

| Filter | Group and measure |
| --- | --- |
| `Delivery Android auth` | Count by operation, status and latency. Divide non-2xx exchange and refresh counts by attempts per operation. Track revoke separately. |
| `Delivery Android route` | Count by resultKind and latency. Compare active, no-route, not-modified and error totals. Sum omittedInvalidNodeCount and check unexpected increases. |
| `Delivery mobile route projection failed` or `Delivery native auth rate limit unavailable` | Investigate sustained errors against API health immediately. Do not count projection exceptions twice. |

For a controlled test window on a dedicated device, use only the app tag.
This example counts known events by result without copying raw log lines.

```sh
adb -s "$ANDROID_SERIAL" logcat -d -v raw -s GrediceDeliveryCar:I | awk '
/^event=(auth|car_session|route_transition|route_render|navigation_handoff|quick_return_notification) / {
  key=$1
  for (i=2;i<=NF;i++)
    if ($i ~ /^(app|android|host|car_api|library|action|state|to|rows|cache|latency|kind|result|error)=[A-Za-z0-9._-]+$/)
      key=key " " $i
  print key
}' | sort | uniq -c
```

Group by app, Android SDK, projected host class, car API and library. Review
screen state and displayed rows, auth outcome, cache transitions, generic
handoff failures and notification post/tap/cancel/failure counts. Measure
failed launches divided by attempted launches, excluding suppressed duplicates.
Local diagnostics cover observed testers only. There is no fleet-wide client
telemetry pipeline. Record sample size, period, failure rates and accepted limits
for a representative pre-release baseline. Missing evidence blocks promotion.
Do not export logcat, bodies, intent contents, tokens, codes, addresses,
coordinates or navigation, route, account, customer or user identifiers.

Check Android vitals crash and ANR rates by release against current Play
bad-behavior thresholds and the prior healthy build. Hold if either regresses
beyond the thresholds, auth or navigation exceeds the baseline, or policy,
privacy, security, distraction or wrong-route findings remain. Require separate
approval and readback at each step. After internal and closed validation,
hold production at 10% for at least 24 hours, then 50% for at least another
48 hours before 100%. The internal workflow cannot promote to these tracks.

## Incident and rollback drill

1. For a leak, auth bypass, wrong account or route, reproducible misrouting or
   distraction violation, immediately halt rollout in Console and disable
   `DELIVERY_ANDROID_AUTO_ENABLED` on the API. Redeploy and verify the exact
   deployment. Record rollout state and UTC timestamps. A halt leaves installed
   copies in place.
2. Verify token exchange, refresh and active route return 503 with
   `ANDROID_AUTO_DISABLED`. Verify the app clears navigation, the return shortcut
   and cached stops on receipt. An offline device cannot receive a switch
   immediately. Its last usable snapshot must expire within two minutes.
3. Disconnect the affected phone using the companion's revoke flow.
   `POST /api/delivery/mobile/v1/auth/revoke` remains available while disabled.
   For a lost device, use authorized private storage operations to identify the
   exact family by user, account and client. In a transaction lock and verify a
   single matching active row in `delivery_native_session_families`. Set
   `revoked_at` and `revocation_reason` only for that family if still unrevoked.
   Abort on ambiguity. Verify the change privately. Never paste credentials into
   a shell, ticket or report. Revoking rotation does not invalidate an issued
   access JWT immediately. Keep containment through its 15-minute lifetime.
4. Replay the disposable drill above. Verify re-enabling rejects the old refresh
   credential and allows a newly paired synthetic session. Rehearse deployment
   disablement and recovery separately in an authorized test environment.
5. For a binary regression restore known-good **integrated** source, assign a
   fresh higher code and matching notes, and repeat the protected checks,
   internal install, review and staged promotion. Never restore the demo fixture
   or reuse a Play code. If no safe integrated version exists, leave access off.
   Follow [key recovery](./android-play-release.md#recovery-and-rotation) for
   suspected upload-key compromise. Verify remediation before re-enabling access.

## Evidence per release

Record each item as pending, failed or passed with UTC time and private evidence.
Never infer one stage from another.

- Commit, CI and emulator jobs, protected run and attempt, package, name/code,
  signed bundle SHA-256, signer comparison and dependency/mapping artifact.
- Track, Play release name or ID, committed status and fraction, installation,
  association, tester access and POI review outcome.
- DHU matrix, two physical testers' aggregate outcomes, privacy and failure
  checks, baseline and vitals, halt/disable/revoke/restore drill.
- Separate approval and readback for each promotion, hold start/end, publication
  and final runtime verification. Copy approved evidence before CI artifacts
  expire after 30 days. Keep rejected or inconclusive results visible.
