# Frontend Guide

Use this guide for React, Next.js, TypeScript, UI components, and frontend app structure.

## App ownership

- `apps/www`: public site and commerce flows. Treat SEO, accessibility, performance, and polish as core behavior.
- `apps/garden`: customer garden/game experience. Treat canvas/3D/game state, asset loading, touch input, and responsive layout as core behavior.
- `apps/farm`: farm operations. Optimize for dense, repeatable workflows and clear task status.
- `apps/app`: internal admin and operations. Optimize for data density, scanning, bulk actions, and reliable form workflows.
- `apps/status`: public status page. Keep it simple, fast, and resilient.
- `apps/storybook`: documentation surface for shared UI and reusable app components.

## Component rules

- Check `@gredice/ui`, `@gredice/game`, and existing app components before creating a new component.
- If a component is reusable across apps, add it to `packages/ui` or the appropriate shared package.
- Do not create multiple components in the same file. Split each component into its own file.
- Keep app-specific components inside their owning app unless reuse is real.
- When adding or changing a reusable UI component, add or update a Storybook story under `apps/storybook/stories` in the same change.
- When adding a new `@gredice/ui` component or a meaningful new variant/state, update the relevant showcase story under `apps/storybook/stories/packages/ui/Showcases` so contributors can see it in an appropriate product context.
- Prefer established `@gredice/*` primitives already used in the app before introducing a new dependency.

### Shared primitive boundary

Base UI is the headless implementation layer for interactive components owned
by `@gredice/ui`. Application code and other packages must import the shared
Gredice components rather than `@base-ui/react` directly. First-party Radix and
Vaul imports or dependency declarations are prohibited; the
`lint:ui-primitives` and `test:ui-primitives` checks enforce this boundary.

Pop-ups and dialogs enter and leave with CSS transitions, from the class
strings in `packages/ui/src/lib/popupMotion.ts`. Base UI keeps
`data-starting-style` for one frame only, so a keyframe animation scoped to
it (`data-[starting-style]:animate-in`) is cancelled before it shows. Style
the starting and ending states and let a transition run between them. The
`--motion-*` tokens in `@gredice/ui/utilities.css` hold the shared curves
and durations.

Third-party packages may carry their own primitive implementation internally.
In particular, `@mdxeditor/editor` currently brings Radix transitively for the
App and WWW editors; that does not make Radix part of the Gredice UI contract.
See [the Base UI migration record](./docs/base-ui-migration.md) for the portal,
compatibility, and dependency-audit decisions.

## Next.js and React

- Follow the App Router patterns already present in each app.
- Keep server-only code on the server. Use `server-only` where the package/app already uses it.
- Add client components only when interactivity, browser APIs, or client state require them.
- Prefer Server Components for data loading and page composition.
- Use Server Actions where the app already uses them for mutations, and revalidate the affected routes with `revalidatePath` or the established cache pattern.
- Keep client state scoped. Use React Query or existing state helpers where the local app already does.
- Preserve existing route, layout, error boundary, and loading conventions.
- `apps/garden` sets `cacheComponents`, so Next.js only hides the page a player
  leaves and runs its effect cleanups. When the player goes back, the same
  effects run again with the same state, refs and memos. A cleanup must not
  dispose something that outlives its effect unless the setup brings it back,
  as `SceneTimeProvider` and `useDisposeGameStateStore` do. Cover it with a test
  that hides and shows the component in React's `<Activity>`.
- WWW public profiles (`/korisnici/[publicId]`) read the API’s public response cache on the server. Keep the HTML and fetch request-scoped so a renamed gardener or an unpublished garden disappears on the next visit. Keep `loading.tsx` out of that route and its parent segment: the leaderboard's loading state lives in the `korisnici/(ljestvica)` route group so the profile response waits for its data, shows no loading text and answers a missing profile with a real `404`.
- Use `prefetch={false}` on links to individual public profiles. Next.js can request each visible gardener’s profile from the API while someone scrolls through a list. Keep the canonical `href` for keyboard navigation and crawlers. `UserAvatarLink` already handles this for avatars.
- Links between WWW and News cross a Next.js app boundary even on the same domain. Use native anchors (or `Button` with `navigation="document"`) across that boundary; keep Next.js links for routes within the same app. Disabling prefetch alone still allows an incompatible RSC navigation on click.
- Within News, use `NewsLink` with app-relative paths. Keep the WWW rewrites for `/novosti` and its children in `beforeFiles` so News receives the original path, query and Flight headers before Vercel resolves WWW's own RSC and segment files. Run the production navigation test with `NEWS_TEST_BROWSER=webkit` to check WebKit locally.
- WWW wallpaper previews, PNG downloads and Mac HEIC frames share the same
  capture path. The React Three Fiber scene and WebGL readback run in the page.
  Transfer the captured pixels to the wallpaper worker for composition and PNG
  encoding. The HTML canvas fallback handles browsers where the worker or
  OffscreenCanvas is unavailable. The Mac HEIC conversion remains server-side.

## TypeScript

- Reuse types from `@gredice/*`, generated OpenAPI types, Drizzle schema types, and existing domain modules.
- Do not create types that duplicate existing ones.
- Do not create types that TypeScript can infer.
- Use `unknown` instead of `any`.
- Avoid `as` assertions. If narrowing is needed, prefer validation, discriminated unions, or local type guards.
- Keep exported component props minimal and stable.

## Forms and data entry

- Validate user input at the boundary, not only in the UI.
- Preserve existing form action result shapes and error display patterns.
- Keep optimistic UI conservative for inventory, payment, delivery, account, and schedule workflows.
- After mutations, revalidate every page or query that can show stale data.
- `Button` and `IconButton` are `type="button"` unless they say `type="submit"`, so
  a button added to a form cannot save it by accident.
- Ask before an action that cannot be undone in the same app, moves money or a tax
  document, or messages a customer. Do not ask for a change people can reverse on
  the same page. Name the record, say what happens with real numbers, and repeat
  the verb on the confirm button. Use `ModalConfirm`; in the admin,
  `ConfirmActionButton` adds the waiting state and shows a failure on the page.
- When an admin action messages a customer, say so before it runs: "Kupac će dobiti
  obavijest."
- Admin forms with `<form action={…}>` use `SubmitButton`. It blocks a second click
  while saving. A form with its own `onSubmit` passes `loading`.
- Long admin forms ask before typed text is lost: put `UnsavedChangesGuard` inside
  the `<form>`, or call `useUnsavedChangesGuard` when the form keeps its own state.
  The guard sees links, Back and closing the tab, not `router.push`, so make
  "Odustani" a link.
- Admin forms read date and time with `DateTimeField`, which sends the exact moment,
  and server actions parse it with `formInstant` or `parseInstant`. The server may
  run in another time zone, so never parse text without a zone. Pass
  `timeZone: 'Europe/Zagreb'` when formatting a date on the server.
- Send `null` for an optional field that was emptied. Drizzle skips `undefined` in an
  update and the old value stays. `formOptionalText` does this.
- Automatic saves send the `updatedAt` they loaded and stop when the record has
  changed since. They never change a status that people change with its own button;
  the status on screen is sent only to be compared. `useRecordSaves` in
  `apps/app/app/admin/cms` does both for an open editor.
- A field that saves when it is left compares with the last value it sent, not with
  the loaded one. After a failed save it sends every value, because the server may
  have stored the last one and only its answer was lost. `createChangeSaver` in
  `apps/app/components/shared/attributes` does this, and `useChangeSaver` also says
  when a change was not saved.
- A field with a `defaultValue` keeps its old text when the page refreshes, so a later
  save would write that back. `useStoredText` in `apps/app/components/shared` takes
  over a newer stored text unless the admin has typed.

## Assets and media

- Use `next/image` where the app already expects optimized images.
- Use existing image and gallery components from `@gredice/ui` when possible.
- For game assets and generated model types, use the existing generation scripts instead of hand-editing generated model output.
- Avoid adding large assets unless the workflow explicitly needs them.

## Accessibility

- Interactive elements must be keyboard reachable and have clear labels.
- Prefer semantic buttons, links, headings, tables, and form labels.
- Keep heading levels sequential: card section titles directly under a page `h1` render as `h2` (the shared `CardTitle` is an `h3`).
- Keep focus management correct in dialogs, menus, drawers, and async forms.
- Public `www` changes should satisfy the existing Playwright accessibility tests.
- Profile avatar links include visible fallback initials in their accessible names; garden like buttons include the displayed count. Named garden member links derive their names from their content and use `UserAvatar decorativeImage` to avoid repeating the adjacent name through image alt text.
- In-page section links (`PageSectionNav`) end their accessible name with
  "– odjeljak ove stranice", so they differ from same-text links to a separate
  page (for example `#radnje` vs `/radnje` in the footer). Prefer visible text
  plus `sr-only` context over an `aria-label` that drops the visible text
  (WCAG 2.5.3), keep a positioned ancestor (`relative`) around `sr-only` text in
  scrolling rows, and start `sr-only` additions with a dash, not a comma
  (Chrome adds a space before them).

- Admin dashboard statistics use the page's selected Zagreb calendar date range.
  Registrations, operation durations and sunflowers share that range; charts show
  daily columns for up to seven days and at most seven contiguous date buckets
  for longer periods. The expandable chart tables expose each bucket's exact dates.
- Active users always show daily points, including for longer dashboard periods.
  Each point counts distinct users on accounts with a daily sunflower reward
  in the preceding 24 hours, 7 days and 30 days. Completed days end at Zagreb
  midnight. Today's point and the live percentages use the same snapshot.
  Future dates are omitted, and the expandable table lists exact daily counts.
- The dashboard period picker and custom date inputs sit in the page-level
  period control group, rendered as `AdminPageHeader` actions on the right of
  the breadcrumb row; they wrap below the breadcrumbs on narrow screens.
- Dashboard bucket descriptions include years throughout ranges spanning New Year.
- The exported dashboard analytics action requires admin access before cache lookup.
- The admin nav profile shows the user's display name (falling back to the
  user name). The compact profile button includes the user's name, any
  visible initials and the level badge in its accessible name.
  The megaphone `UierReviewButton` beside the module heading
  toggles the UIer review toolbar.
- The admin settings module uses the gear at the bottom of the rail. Its
  sidebar groups and the compact menu in the heading share the definitions
  in `settingsSections.ts`. Keep the section ids stable for links such as
  `/admin/settings#integration-settings` and the Slack redirect.
  `SettingsLayout` shows one category at a time and preserves edits when
  switching. Phones and collapsed desktop panels use the heading menu.
  Use `@…/settings:` container variants inside cards so they respond to
  the width available beside the admin navigation.
- Integration settings use a collapsible Google Calendar form and
  `SocialIntegrationsOverview`. Group existing accounts by provider and show
  status per account. Keep the platform catalog in Settings.
- **Planer objava** is one admin workspace with route links for **Kalendar**,
  **Red objava** and **Povijest** and one **Nova objava** action. Calendar
  includes the list and board modes. Keep both admin URLs, including existing
  links to deliveries and imported plan handoffs. Section-specific and embedded
  planners only load editorial data. History excludes pending deliveries by
  default. The all-status filter includes the queue. Filter by provider,
  account key and feed or Story placement before paging. Processing the
  queue applies to every channel and placement. Estimate Story expiry from
  confirmed publication time only.
  In the planner calendar and agenda, group filtered deliveries from different
  platforms on the same Zagreb day when the placement, full copy, link and media
  match. Captionless posts need identical ordered media or a supported link.
  Keep a direct link, time and status for each delivery. The list and board
  still show individual deliveries.
  The planner and composer share **Objava**, **Story** and **Oboje**.
  Resolve at most one feed post and one Story per destination. They share
  a delivery time and can use independent media, framing and copy. Render
  Story text into the media before submission. Keep preview and export
  framing in sync. Validate the entire selection before writing posts.
  **Objavi sada** saves queued placements before acknowledging acceptance.
  Start delivery after the response. The admin progress panel follows the
  saved IDs across navigation and reloads. Show **Čeka potvrdu** only while
  automatic confirmation is possible. After the last attempt or for unsupported
  channels, show **Poslano** with **Provjeri na platformi**. A WhatsApp delivery
  receipt is **Dostavljeno**. Only a confirmed publication counts as **Objavljeno**.
  The panel reads stored results near the [next check](./docs/cron-cadences.md#social-publishing-confirmation).
  Opening it never triggers a provider request.
  Retry only a confirmed failure, by saved placement ID and failure version.
  Never replay an uncertain result or resend its siblings.
  Reschedule or cancel only pending posts. Claim a due post atomically before
  delivery, since the admin action and automatic processing can overlap.
  Keep provider setup help available on both the add and edit pages. Use
  provider-specific destination fields and share normalization and validation
  with the server actions. Setup
  checks return only fixed field names and status flags. The saved calendar
  key stays server-side.
- Standard admin settings use a `SettingsCard` (title, description, optional status
  chip or actions) with a `SettingsCardBody`; forms end with a
  `SettingsCardFooter` holding `SettingsFormMessage` and the save button.
  "Backoffice" sections are shared by all admins; "Osobno" sections apply to
  the signed-in admin or the current browser.
  Their stories are under `apps/storybook/stories/apps/app/Settings`;
  Storybook reads the settings styles through the `@source` entry in
  `apps/storybook/styles.css`.

- **Baza znanja** uses the normal admin module rail, panel, breadcrumbs and
  mobile drawer. On Knowledge routes the page provides its live, editable
  tree to the panel. From other admin pages the panel loads a section
  preview on demand through `loadKnowledgeNavigation`. Show the module's
  root link in global search and as a fallback when the tree is unavailable.
  Keep the lookup permission-checked and scoped to the requester.
  Do not fetch the outline in every admin layout or put private page titles
  in the global module list.
  Shared `/knowledge` links also work for members without admin access.
- Admin mobile navigation uses the shared modal for focus entry, focus containment,
  Escape handling and focus restoration to the opener. Closed navigation is unmounted.
- The desktop admin navigation toggle (`DesktopNavToggle`) stays a plain icon
  button in both states, so an open sidebar does not leave it highlighted.
- The desktop admin sidebar is sticky from top to bottom. Its module panel has
  equal side insets, and its section labels line up with the visible row icons.
  The rail and module list scroll vertically in short windows.
- Admin sidebar group chevrons (`NavGroup`) stay hidden on mouse and trackpad
  devices until the group header is hovered or keyboard-focused; touch devices
  always show them.
- The "Raspored" sidebar item and dashboard quick action show
  `unconfirmedScheduleTasksCount`: today's schedule tasks (overdue included)
  marked "Nije potvrđeno", meaning sowings still `new` and unaccepted `new` or
  `planned` operations (`countScheduleTasksAwaitingConfirmation`).
  Review button stories use controlled state, matching the review toggle previews,
  without loading UIer.

- Admin schedule renders each day in its own `Card` (`DailySchedule` with
  `divided={false}`), loading skeleton included, instead of dividers between days.
- Admin schedule raised-bed and farm blocks open with a tinted group header band
  (`scheduleGroupHeaderClassName`; raised beds show icon, "Gredica N" and
  durations) and indent their task rows under a left rule
  (`scheduleGroupTasksClassName`), so headers never read as task rows.
- Admin schedule completed-task photos preview at 56px; clicking opens the
  full-size gallery.
- The admin schedule "Dostava" section groups requests with the delivery page's
  `groupDeliveryRequests` (account + slot), one row per destination with mode,
  slot, request count and status chips.
- Admin schedule assign dialogs share `AssignUsersPanel` (avatar rows,
  multi-select, search from 7 users). Bulk assign blocks saving while a selected
  user is no longer eligible for every task, and blocks empty saves when the
  group has confirmed tasks (`assignmentRequired`), which must stay assigned.
