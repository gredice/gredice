# Security Guide

Use this guide for auth, secrets, validation, payments, private data, and unsafe rendering.

## Auth and authorization

- Use `@gredice/auth`, `@gredice/ui/auth`, and app-local `auth` wrappers.
- Enforce authorization on the server for pages, route handlers, and Server Actions.
- Do not rely on hidden UI, disabled buttons, or client checks for access control.
- Admin workflows must require the appropriate role before reading or mutating data.
- In `apps/app/app/admin`, start each page and layout with `await auth(['admin'])`.
  Next.js can render them concurrently. A layout can return a login screen while
  page data is still serialized in HTML or the React Server Component stream.
  Keep client UI in child components and check Server Actions separately.
- Start each Server Action in `apps/app` with `await auth([...])`, directly or
  through a helper. Anyone can call an action whose ID is in a public script
  without opening its page. `apps/app/lib/auth/serverActions.unit.mjs` enforces
  this and lists the exceptions.
- Preserve impersonation and session handling patterns where they already exist.

Use `verifyAccessJwt` for session cookies, bearer authentication, session refresh,
and OAuth session exchange. `verifyJwt` only checks signature, issuer, audience,
and expiration; callers for single-purpose flows must validate the purpose.
New access JWTs use `tokenUse: 'access'`, account-deletion links use
`'account_delete'`, and OAuth linking state uses `'oauth_state'`. Existing
unmarked sessions remain valid, but unmarked account-bound deletion links are
rejected by access verification. OAuth callbacks accept their dedicated purpose
and existing unmarked state tokens while rejecting deletion tokens.

## Admin page access logs

In PostHog Logs, filter on `service.name = gredice-app` and
`posthog.log_type = admin_access`. Each record identifies the page template
(`http.route`), `request.format` (`html` or `rsc`), and `request.id` (the opaque
Vercel request ID when available, otherwise a random UUID). Keep raw paths,
parameters, queries, headers, identities, and error messages out of these records.

Use `auth.outcome` to distinguish `allowed`, `unauthenticated` (401),
`forbidden` (403), and unexpected auth failures (`error`). A streamed denial may
have HTTP status 200. An allowed check alone cannot establish that the client
received data. Prefetches can trigger checks, and log delivery is best effort.

## Secrets and environment variables

- Never hardcode secrets, tokens, connection strings, webhook secrets, or private keys.
- Only expose variables with `NEXT_PUBLIC_` when the value is safe for the browser.
- Do not log secrets, auth headers, cookies, full webhook payloads, or payment credentials.
- Use `pnpm env:pull` to populate local env files instead of inventing placeholder production values.

## Input validation

- Validate request bodies, query params, route params, webhook metadata, and Server Action input at the server boundary.
- Use existing Zod, Valibot, or route-specific validation patterns.
- Treat external service metadata as untrusted.
- Prefer allowlists for enum-like values, entity types, statuses, and sort/filter keys.

## Data exposure

- Send the client only the data needed for the rendered view or interaction.
- Avoid exposing internal IDs when a route already uses public aliases or slugs.
- Be careful with account, user, address, delivery, invoice, transaction, and email data.
- Do not add broad `select *` style payloads to API or client helpers.

## Payments and webhooks

- Verify Stripe webhook signatures before processing.
- Keep payment amounts, currency, line items, customer IDs, and cart/account relationships consistent.
- Treat checkout processing as retryable and idempotent.
- Do not trust Stripe product metadata without validating required fields and reconciling with local cart/account data.

## Rendering and XSS

- Avoid `dangerouslySetInnerHTML`.
- If HTML or JSON-LD injection is required, keep it limited to trusted generated content and include a clear Biome ignore comment that explains why it is safe.
- Sanitize or structurally validate user-authored content before rendering.
- Do not render raw error objects or stack traces to users.

## Dependencies

- Prefer existing dependencies.
- Add new dependencies only to the workspace that uses them.
- Avoid packages that duplicate platform or existing helper behavior.
