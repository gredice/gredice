# Gredice admin redesign checklist

12 December 2026 · [apps/app](../apps/app/app) · original audit at `a56a3f0bf`

**All 15 approved items are implemented locally.** This includes First fixes (01–03), Redesigns (04–08) and Later (09–15). The checkboxes record design approval. The original review widget tracks manual review separately.

## Review the implementation

| Items | Where to start | What to try |
| --- | --- | --- |
| 01–03 | [Accounts](../apps/app/app/admin/accounts/page.tsx) and [users](../apps/app/app/admin/users/page.tsx) | Search by member and role, widen the date range and open a section. Return via the breadcrumb and confirm the search is intact. At 390 and 820 px open *Detalji*, close it with Escape, then check the desktop preference. |
| 04–06 | [Raspored](../apps/app/app/admin/schedule/page.tsx), [bed sections](../apps/app/app/admin/raised-beds/[raisedBedId]/RaisedBedSections.tsx) and [Odobrenja](../apps/app/app/admin/approvals/ApprovalTaskList.tsx) | Compare task, bed and day controls. Open a bed history, then load another 25 items. In approvals, filter the queue and open *Detalji i fotografije* to see up to 12 recent photos in place. |
| 07–08 | [Delivery review](../apps/app/app/admin/delivery/requests/DeliveryGroupReviewModal.tsx) and [campaigns](../apps/app/app/admin/communication/notifications/NotificationComposerClient.tsx) | Use test data to retry a partial result, inspect a saved campaign, edit it and check the new review. |
| 09–11 | [Finance](../apps/app/app/admin/billing/FinanceList.tsx), [dashboard](../apps/app/components/admin/dashboard/AdminDashboardClient.tsx) and [CMS](../apps/app/app/admin/cms/pages/page.tsx) | Compare total and selected-period links. Open a document from a filtered page and return. Follow the CMS review badge and return from a draft. |
| 12 | [Email](../apps/app/app/admin/communication/emails/page.tsx) | Try leaving an unsent email. Open a sent message and return to the same filtered history page. |
| 13–15 | [Zapisi](../apps/app/app/admin/directories/page.tsx), [feedback](../apps/app/app/admin/feedback/page.tsx) and [Staklenik](../apps/app/app/admin/greenhouse/page.tsx) | Search without diacritics, return to the same search and clear it. Inspect a long comment and its diagnostics on a phone. Match a crop and variety across beds and check the planting count. |

### Follow-up checks

- **First fixes** · A name and role must match the same account member. Try an empty search on the bed, garden, operations and sunflower lists and widen the filters. Confirm that opening details on a phone leaves the desktop preference unchanged.
- **Later** · Follow a linked offer or receipt back to the same finance results. Check that the dashboard dates match the destination filters in Zagreb time. Verify that opening an editor or composing mail preserves list filters. A single planting spanning several fields counts once.
- The public feedback form stores negative, neutral and positive responses as −1, 0 and 1. The filter and comment use those labels. Other scores keep their original value. Missing scores appear as *Bez ocjene*.

### Choices to verify

- Periods use inclusive Europe/Zagreb calendar dates. Delivery requests default to creation date over the last 30 days. Choose *Terminu dostave* to filter by the slot, falling back to creation date for requests without one.
- Cart values use current catalog prices and carry the label *Procjena*. Historical transaction amounts come from the stored payment.
- Campaign scheduling uses the browser time zone shown during review. A self-test delivers only to the signed-in admin in the app. Email draft protection covers links and page unload. Back and Forward prompts depend on browser support for cancellable history navigation.

### Local validation

The admin production build, Storybook build, shared UI typecheck and changed-file Biome checks passed. The test runs covered 346 app unit and action tests, 141 Chromium tests and 122 tests against disposable PostgreSQL databases. One camera test exceeded the initial 10-second timeout. It passed in isolation and in the full rerun with a 30-second timeout. Storybook checks covered 390, 820 and 1280 px. The standalone app TypeScript check still reports 28 diagnostics, all reproduced against the original app source.

See the [filter and details checks](../apps/app/tests/admin-records.spec.tsx), [directory, feedback and finance checks](../apps/app/tests/admin-list-navigation.spec.tsx), [greenhouse checks](../apps/app/app/admin/greenhouse/greenhouseFilters.unit.ts), [100-request approval fixture](../apps/app/app/admin/approvals/ApprovalTaskList.spec.tsx), [communication checks](../apps/app/tests/admin-communication.spec.tsx) and [dashboard checks](../apps/app/tests/dashboard-date-range.spec.tsx). Browser write scenarios used fixtures. No live deliveries, messages or campaigns were sent. Signed-in production acceptance and deployment remain separate.

## Original review

The order weighs task completion, frequency, shared impact and the consequences of mistakes.

Keep the existing navigation, breadcrumbs and admin components. Use Croatian interface labels. Keep the primary action visible on touchscreens and put infrequent actions in a labeled menu. Preserve keyboard focus, active filters and list position when returning from a record. Give filtered empty results a way to widen the search and show failures beside the affected control.

## First fixes · 01–03

- [x] **01 · Make “all” mean all** — `/admin/accounts`, `/admin/users`, `/admin/raised-beds` and other filtered lists

  On Accounts, choosing *Sve vrijeme* after 90 days restores the 30-day filter. On Gredice, *Svi statusi* switches back to *Aktivna*. Both were reproduced. The [filter wrapper](../apps/app/components/shared/filters/TableFilter.tsx) drops empty values and restores defaults.

  **Proposal** Put the current period or status beside a labeled *Filtri* button and result count. Removing the last chip or choosing *Očisti filtre* explicitly selects all. *Vrati zadano* alone restores the page defaults. Keep “all” in the URL so reload and Back preserve the choice. On phones, wrap active chips below the toolbar and open secondary options in a sheet.

  Also fix the [date ranges](../apps/app/lib/utils/timeFilters.ts). *Jučer* and *Prošli mjesec* set only a start date, so later records can leak in. On [delivery requests](../apps/app/app/admin/delivery/requests/DeliveryRequestsList.tsx), the default 30-day chip has no matching date constraint until the URL supplies one.

  **Check** An older account and a non-active bed appear under “all”, including after reload. Yesterday excludes today. Check the same behavior on Gardens, Operations and Sunflowers. Clearing a filter preserves unrelated search terms.

- [x] **02 · Keep the record visible on phones and tablets** — 15 detail pages

  The [properties panel](../apps/app/components/admin/details/EntityDetailsPropertiesLayout.tsx) floats over the content below the desktop breakpoint. Its [preference](../apps/app/components/admin/details/EntityDetailsPropertiesProvider.tsx) defaults to open and is shared across widths. It covered the account link and sign-in information on a user record, and field controls on a bed.

  **Proposal** Keep identity and current status in the record header. Below the desktop breakpoint start with a closed *Detalji* button. Open a modal sheet from the bottom on phones and from the right on tablets, with a pinned title and close button. Keep the record position underneath. On desktop keep the optional right column. Closing the mobile sheet leaves the desktop preference intact.

  **Check** At 390 and 820 px, the record opens unobstructed. *Detalji* opens a dismissible sheet with a visible close control, Escape and focus return. At desktop width, keep the existing side-by-side layout and remember its preference independently.

- [x] **03 · Find an account and open the intended record** — `/admin/accounts`, `/admin/users` and their detail pages

  [Accounts](../apps/app/app/admin/accounts/AccountsTable.tsx) highlights the first member’s name, which opens the user. The smaller ID opens the account. Neither list offers text search. [Users](../apps/app/app/admin/users/UsersFilters.tsx) also omits the farmer role shown in results.

  **Proposal** Give both lists the same search field for name, username or ID. Search all members. Keep the active period visible and offer *Traži u svim razdobljima* when it hides matches. Lead account rows with *Račun* and a short ID, followed by separate member links. On phones stack the links under the account. Add *Poljoprivrednik* to the role filter and a section picker above long account details.

  **Check** Find an older account using an ID or a second member’s name. Make the date scope explicit. Offer distinct *Račun* and *Korisnik* destinations with comfortable tap targets. Filter farmers, open a user and return to the same results. On [account detail](../apps/app/app/admin/accounts/[accountId]/page.tsx), provide direct jumps to beds, transactions and activity.

## Redesigns · 04–08

- [x] **04 · Separate day, bed and task actions on Raspored** — `/admin/schedule` → `/admin/operations/[operationId]`

  [Day tools](../apps/app/app/admin/schedule/ScheduleDayOperationsBulkActions.tsx) and [bed tools](../apps/app/app/admin/schedule/RaisedBedOperationsScheduleSection.tsx) repeat similar icons above individual task controls. On a phone, 28 px buttons compete with truncated task names. Give the primary task action room, label bulk actions with scope and count, and move secondary actions into a menu. Keep the existing confirmation dialogs and progress feedback.

  **Proposal** Keep the date and *Cijeli dan* menu in the top bar. Give each bed a collapsible header with its own *Grupne radnje* menu. Each menu item shows how many eligible tasks it affects. The task row leads with its full name, assignee and evidence, then one status-dependent action and *Više*. On phones put actions on a second line. Repeat scope and count in confirmations. Keep the day and bed as the return destination when opening details from Raspored.

  **Check** On a busy day, distinguish rescheduling one task from moving a whole bed or day before tapping. Open an [operation](../apps/app/app/admin/operations/[operationId]/page.tsx) and return to the same day and group. The current *Natrag na radnje* link always opens the operations list.

- [x] **05 · Put the current planting ahead of bed history** — `/admin/raised-beds` → `/admin/raised-beds/[raisedBedId]`

  The [list](../apps/app/app/admin/raised-beds/RaisedBedsFilters.tsx) only offers new and active as individual statuses. The [record](../apps/app/app/admin/raised-beds/[raisedBedId]/page.tsx) stacks photos, fields, two independently scrolling histories and events. On a populated phone view, operations started more than four screens down.

  **Proposal** Search by physical number or name and expose every displayed lifecycle status. Lead the detail page with bed number, name, status and a compact photo entry. Default to *Polja*. Switch between *Polja*, *Radnje*, *Obavijesti* and *Događaji* with tabs, using a section picker when labels no longer fit. Give each history one page scroll and *Učitaj starije*. Direct links open the right section and item.

  **Check** Find a bed by physical number or name, including an abandoned bed. Jump directly to fields, operations, notifications or events. Show recent history first with a way to load older items. Preserve abandoned-bed restrictions and links to individual events.

- [x] **06 · Make a long approval queue manageable** — `/admin/approvals`

  [Odobrenja](../apps/app/app/admin/approvals/ApprovalTaskList.tsx) groups by bed and filters by bed and requester. The non-empty result count is announced to assistive technology but visually hidden. All groups expand down the page. Add a visible remaining count, task-type filter and collapsible bed groups with counts.

  **Proposal** Show *Preostalo* for the current filter alongside the overall total. Open the first matching bed, with other beds collapsed. Let reviewers expand more than one. Keep the evidence next to the individual decision and only show rejection where supported. When a bed clears, move to the next group. Reopen the affected group on failure and keep successful decisions intact.

  **Review feedback** Show raised-bed details and a gallery of the latest bed photos directly in *Odobrenja*. Reviewers should be able to inspect the bed alongside the evidence for a request without opening a separate tab.

  **Check** With 100 mixed requests, isolate one type, inspect the bed details, enlarge a recent photo and close the gallery. The same request, filters and scroll position remain in view. Review the evidence and continue within the same bed. A failed decision returns to its row with the error visible. Keep individual decisions and the existing keyboard behavior.

- [x] **07 · Show the outcome of moving a delivery group** — `/admin/delivery/requests`

  [Pomakni grupu](../apps/app/app/admin/delivery/requests/DeliveryRequestGroupStatusAction.tsx) advances each eligible request from its current state. One click can confirm one request and fulfill another. [Partial progress](../apps/app/app/admin/delivery/requests/progressDeliveryRequestGroup.ts) can survive failure, while the error message gives no breakdown. The empty view also gives no shortcut out of active filters.

  **Proposal** Replace the immediate action with *Pregled promjena*. List each request, its current and proposed statuses and the reason for any skip. Put fulfillment transitions first. Confirm the eligible count once. Replace the preview with a per-request result and *Ponovi neuspjele*. Retry only entries still at the expected source status after a fresh read. Reconcile uncertain outcomes before offering retry. This requires results from the server for each request.

  **Check** Use a mixed-status fixture. Show what will change by next status, what will stay put and which requests succeeded. Recovery must avoid advancing successful requests twice. Offer *Prikaži sve zahtjeve* when filters hide all results.

- [x] **08 · Make a campaign reviewable before sending** — `/admin/communication/notifications`

  The [composer](../apps/app/app/admin/communication/notifications/NotificationComposerClient.tsx) uses English controls, shows explanatory text in the preview tabs and asks for separate test content. The [campaign](../apps/app/app/admin/communication/notifications/actions.ts) targets all eligible recipients. Move this item ahead of the next bulk campaign.

  **Proposal** Separate *Sadržaj*, *Kanali* and *Pregled*. On desktop place a live channel preview beside the draft. On mobile put it directly below the fields. Tuck optional media and technical defaults under *Napredno*. Test the current draft with the signed-in admin. Final review shows the saved version, intended audience, estimated reach, enabled channels, date and time zone. Editing invalidates the review. Queue once, then display the server status and any available cancellation action.

  **Check** In a test environment, preview the actual draft per channel, reuse it for a test, and review audience, channels and scheduled time before queuing. Use Croatian labels and show the returned queue or cancellation status.

## Later · 09–15

- [x] **09 · Find a payment or cart** — `/admin/shopping-carts`, `/admin/transactions`, `/admin/invoices`, `/admin/receipts`

  [Carts](../apps/app/app/admin/shopping-carts/ShoppingCartsTable.tsx) and [transactions](../apps/app/app/admin/transactions/page.tsx) can run to hundreds of rows without lookup. The green sparkle beside *bez računa* gives an ambiguous signal. [Receipts](../apps/app/app/admin/receipts/page.tsx) concatenate status groups without headings.

  **Proposal** Keep the four destinations. Share a reference or account search, period, page-specific status and newest-first ordering. Align reference, account, date, amount and status in compact rows. On phones lead with reference and amount, then account and status. Add previous and next controls. Show a neutral *Bez ponude* label for missing links to offers and reserve warning styling for confirmed reconciliation issues.

  **Check** Find a specific reference or account, filter by state and date, open the associated documents and return to the same results page. Link exceptions to the existing [reconciliation view](../apps/app/app/admin/billing/reconciliation/page.tsx).

- [x] **10 · Keep dashboard links consistent with the figures** — `/admin`

  [Početna](../apps/app/components/admin/dashboard/AdminDashboardClient.tsx) already puts pinned actions first. Its total and period-change tiles use a single destination with independent list defaults. A seven-day view can land on 30 days of accounts.

  **Proposal** Keep pinned actions above the figures. Give each supported tile two labeled links, *Ukupno* for all records and *Novi u razdoblju* for records created within the selected dates. Show the dates in the destination filter. Keep net changes and metrics without a matching list as plain text. Place the two links on separate lines on phones.

  **Check** Distinguish opening the total from opening the change for the selected period. Both destinations show the corresponding scope. Preserve the configurable shortcuts and chart controls.

- [x] **11 · Find unpublished content quickly** — `/admin/cms/pages`

  The [CMS index](../apps/app/app/admin/cms/pages/CmsPagesTable.tsx) sorts dated publications ahead of undated entries. The navigation shows a review count, yet the list lacks a review filter or search.

  **Proposal** Put *Sve*, *Za pregled*, *Skice* and *Objavljeno* above a title or slug search and content-kind picker. The navigation badge opens *Za pregled*. Sort pending work and drafts by last edit, published content by publication date. Show title and slug together, followed by state and the relevant labeled date. Keep the creation menu in the header.

  **Check** Go from the review count to pending pages, find a draft by title or slug, filter by content kind and return from editing with the same selection.

- [x] **12 · Match the email navigation to the task** — `/admin/communication/inbox` and `/admin/communication/emails`

  **Novi email** uses the signed-in admin’s email address and the existing Azure Communication Services sender. Each sender must be authorized in Azure. The admin app handles outgoing mail only. Replies arrive at the sender’s normal mailbox.

  Open *Email* and use the pencil to compose in the bottom right. Expanding the composer fills the email panel. Minimize to browse the single-line history, then restore the draft with its files. The draft lives in memory and is lost on reload or leaving mail. The signature and quoted original can be removed before sending. Forwarding includes only the original plain text. Recent contacts come from the sender’s visible To recipients. Use *Pregled* to check the formatted text, then *Pošalji* or Ctrl/⌘ + Enter. The composer accepts up to 50 distinct recipients across To, Cc and Bcc and 4 MB of attachments in total. After an uncertain response check the send log before retrying.

  **Check** Search by subject, recipient or sender, narrow by status, manual messages, unsuccessful deliveries or attachments, then scroll into older messages. Expand the sender to see delivery details or plain text and return to the same filtered list. Search text stays out of URLs. The three most recent searches remain available for up to 15 minutes in a browser cookie scoped to sent mail and the signed-in admin. Verify the draft across those views and the warning when leaving mail. The reader blocks remote content. The log stores attachment names and sizes only.

- [x] **13 · Give the records landing page a next step** — `/admin/directories`

  [Zapisi](../apps/app/app/admin/directories/page.tsx) says *Odaberite vrstu zapisa* with no picker in the page body. Reuse the categories and types already available in the navigation.

  **Proposal** Put a search box above category headings and compact links with the existing type icons. Use two columns when space permits and one on phones. Match category or type names with or without Croatian diacritics. Preserve sidebar ordering and visibility. Offer *Očisti pretragu* for zero matches.

  **Check** With navigation closed, search for and open a type directly from the page. Provide a useful empty state when no types match.

- [x] **14 · Make feedback readable** — `/admin/feedback`

  [Feedback](../apps/app/app/admin/feedback/page.tsx) prints serialized data beside each comment. Lead with topic, comment, date and score, correct *Ocijena* to *Ocjena*, and move diagnostics behind disclosure.

  **Proposal** Filter by topic and score. Keep the newest comments first. Put the score and date next to the topic, with the full comment below. Show *Bez ocjene* for missing scores. Expand *Tehnički podaci* per row into readable key and value pairs with wrapping for long strings.

  **Check** Filter low scores by topic and inspect a long comment at phone width without expanding technical data.

- [x] **15 · Find greenhouse work across beds** — `/admin/greenhouse`

  [Staklenik](../apps/app/app/admin/greenhouse/page.tsx) organizes every planting by bed. Looking for a specific variety or stage across beds requires scanning each group. Recheck priority during planting season.

  **Proposal** Add plant or variety search and a growth-stage picker above the bed groups. Hide empty groups and show matching planting counts. Retain the bed, field positions, planting dates and permitted actions for each result. On phones stack the dates beneath the variety and keep the status alongside the plant name. Give a filtered empty view a clear way back to all beds.

  **Check** Filter by plant and growth status while keeping bed and field numbers visible. Clear filters without losing the original grouping.

## Scope and evidence

Inventoried all **110** `page.tsx` entries, including **103** under `/admin`. Reviewed source and shared components, then sampled 18 signed-in route templates in the browser. Phone, tablet and desktop comparisons focused on the busiest workflows. The initial signed-in review exercised navigation and filters only. Local validation of the implementation is recorded above.

| Browser sample | Routes under `/admin` |
| --- | --- |
| Daily work | Home, schedule, approvals, delivery requests, operations |
| Records | Accounts, users and raised beds, each with a list and a detail page |
| Finance | Carts, transactions, offers and receipts |
| Publishing and mail | CMS index, directory landing and inbox |

Use the [survey response navigation](../apps/app/app/admin/surveys/SurveyResponsePagination.tsx), [QR trace filters](../apps/app/app/admin/harvest-traces/page.tsx) and [settings sections](../apps/app/app/admin/settings/page.tsx) as references. Keep the current navigation shell. Defer broader redesigns of reporting, automations, inventory, farms, integrations, weather, sensors and specialist editors until a specific task warrants it. Redirects, authentication, impersonation, logout and debug routes were inventoried separately from daily work.
