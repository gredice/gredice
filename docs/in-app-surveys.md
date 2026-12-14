# In-App Surveys

## Summary

In-app surveys replace the delivery Typeform flow with auditable survey definitions, immutable versions, account/user assignments, sends, responses, and answers stored in `packages/storage`. Admins manage surveys in `apps/app/app/admin/surveys`, customers answer assignments in `apps/garden/app/ankete/[assignmentId]`, and the delivery survey cron sends assignment links from `apps/api/app/api/internal/cron/delivery-survey/route.ts`.

## Actors

- Internal admin: creates survey definitions, publishes versions, sends surveys, and reads response details.
- Customer: opens an assigned survey from email or in-app notification and submits answers.
- System cron: creates the monthly delivery satisfaction assignment and sends the link at the customer's local 08:00.

## Configuration

- `CRON_SECRET` authorizes the delivery survey cron.
- `GREDICE_GARDEN_APP_URL` sets the assignment link origin. The fallback origin is `https://vrt.gredice.com`.
- `GREDICE_DELIVERY_SURVEY_TYPEFORM_FALLBACK=true` temporarily re-enables the old Typeform destination for the delivery cron if the in-app flow must be bypassed.

## Entry Points

- Admin UI: `/admin/surveys`
- Runtime API: `/api/surveys/assignments`, `/api/surveys/assignments/:assignmentId`, `/start`, `/submit`
- Admin API: `/api/surveys/admin`, `/definitions`, `/sends`, `/:surveyId/results`
- Customer UI: `/ankete/:assignmentId`
- Delivery cron: `/api/internal/cron/delivery-survey`

## State Model

Survey definitions have draft, published, or archived status. Published survey versions are immutable; changing copy or questions creates a new version. Assignments are unique by version, target key, and context key, so a delivery account/month can only receive one assignment for a given version. Responses store the version/question IDs that the customer saw, preserving historical meaning even after a later version is published.

### Answering a questionnaire

The garden notification inbox lists actionable invitations for the signed-in user and account. Google and Facebook sign-in preserve a canonical local `/ankete/{uuid}` link. The server checks ownership again after login. Opening an invitation records `openedAt`. The first edit records `startedAt`. Answers stay in memory while the page is open, including after a failed submission. Reopening the link starts with blank fields.

The 0–10 scale has eleven numbered radio options. Expressions progress from a frown through neutral at 5 to a smile at 10. Arrow keys move the selection and optional ratings can be cleared. Delivery feedback needs at least one score or a nonblank comment. Zero is valid. The delivery form invites more detail after a score of 6 or below and keeps the general comment available at every score.

Question settings remain versioned JSON. Short answers, single choice, multiple choice, street, Croatian postal code and town use the existing `long_text` type with a `format` setting. Multiple choices travel as arrays and are stored as a JSON string in `textValue`. Use `displaySurveyText` for presentation. Contact groups support `requireAll`. A `showWhen` condition compares a previous single choice with `equals` or a rating with `atMost`. Hidden answers are ignored by the server, stored as skipped with empty values and exported as blank cells.

### Authoring and operations

Preview unsaved edits at phone and desktop widths from **Dizajn**. For an existing delivery or Advent questionnaire, **Novi nacrt iz predloška** creates a fresh draft from the current template. Review the differences and publish explicitly. Existing assignments keep their original definitions. These changes use existing columns and require no database migration. Deploy the API, Garden and admin changes together before publishing new formats.

For a manual send, choose a shared account response or individual responses. Search for members or paste IDs, select channels, then review counts before confirming. Every change invalidates the preview. Confirmation checks the current version, targeting and destinations again. One request ID covers the send, assignments and pending deliveries in a single transaction. Creating a send through the admin API only creates assignments. Future scheduling is unsupported.

Use **Slanja** to review each channel. A queued delivery with `metadata.ready` has yet to be attempted. Claiming it removes that marker before contacting the provider. **Nastavi slanje** processes up to 100 untouched or explicitly failed destinations for still-open assignments. An attempted delivery without a confirmed outcome stays blocked until reconciled against provider records. Successful handoff does not establish that the recipient read a message. **Pošalji podsjetnik** sends one in-app reminder per open assignment, at least 24 hours after successful initial in-app delivery. Each action handles up to 100 eligible invitations.

Pause blocks new invitations and reminders. Closing outstanding invitations cancels pending and started assignments. Archiving preserves historical responses and existing invitations. Automatic delivery exits when the existing definition is paused, draft or archived.

### Advent 2026

The campaign opens for dispatch on 26 December 2026 at 00:00 in Zagreb. It targets earned, unfulfilled gifts through one shared in-app invitation per account. The template requires the recipient's first and last name. Home delivery requires a street, five-digit postal code and town. Pickup omits those fields. The gift list links to the response and shows only a recognized choice. Fulfillment removes the answers and closes outstanding invitations. Manual bulk closure is unavailable for this campaign.

## Delivery Survey Path

The cron keeps the existing 45-day lookback and account/month grouping from delivery request fulfillment events. It only processes groups when the account's timezone is at local 08:00. For each unsent account/month group it creates a survey send with context key `delivery:{accountId}:{monthKey}` and context fields for delivery request IDs, operation IDs, month key, fulfillment period, delivery count, and `sourceWorkflow=delivery_survey_cron`.

The generated customer URL is `/ankete/{assignmentId}` on the garden app. Email and in-app notifications both point to that assignment. When at least one channel succeeds, the cron writes the existing delivery survey sent events for every delivery request in the group so the month is not retried.

## Failure Handling

If a month was already marked as sent, the cron marks any remaining request IDs in the same account/month as sent without sending another survey. If assignment creation fails, the group is skipped and can retry on the next cron run. If email fails but notification succeeds, the month is marked sent, matching the previous partial-success behavior. Channel outcomes are recorded in `survey_send_deliveries` when the assignment has an associated send.

The customer API rejects unauthorized assignments, expired assignments, invalid answers, and duplicate submissions. Admin-only result endpoints include response details and contact fields; normal users can only load assignments scoped to their active account or user ID.

## Observability

Admin survey details show assignment counts, response counts, send history, duplicate skips, numeric aggregates, and recent response details. Delivery cron responses include delivery candidate count, email count, notification count, assignment created/skipped counts, Typeform fallback state, and timestamp.

Response filters and CSV use the same send, comment, score and follow-up criteria. The reduced export includes version number, source, ratings and configured choices. Full exports can contain personal data, including free text. Treat them as private.

Engagement is grouped by assignment creation date and version. Eligible assignments exclude canceled invitations. The report counts handoffs per assignment and responses with a populated answer. The first-answer completion rate uses only assignments marked with `context.startTrigger = "answer"` to separate older automatic starts. Response trends use submission dates.

## Validation

Recommended focused checks after survey changes:

- `pnpm --filter @gredice/storage test:node surveysRepo.node.spec.ts surveyAnalyticsRepo.node.spec.ts adventPhysicalGifts.node.spec.ts`
- `pnpm --filter api unit lib/surveys/surveyPayloadValidation.node.spec.ts lib/docs/openApiDocs.node.spec.ts`
- `pnpm --filter app exec node --conditions=react-server --import tsx --test 'app/admin/surveys/*.unit.ts'`
- `pnpm --filter garden exec playwright test tests/survey-response.spec.tsx tests/oauth-return-to.spec.tsx --project=chromium`
- `pnpm --filter app exec playwright test tests/survey-authoring.spec.tsx tests/survey-version-preview.spec.tsx --project=chromium`
- `pnpm --filter @gredice/storage exec tsc --noEmit --pretty false`
- `pnpm --filter api exec tsc --noEmit --pretty false`
- `pnpm --filter garden run typecheck`
- `pnpm --filter app exec tsc --noEmit --pretty false`
- `git diff --check`
