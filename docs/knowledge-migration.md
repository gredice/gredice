# Moving Notion content into Gredice

An operator runs a one-time import into a private Gredice section. The team can then maintain pages, databases, tasks and editorial plans in the app. Importing never publishes social posts, sends messages, updates the directory or changes prices.

## Working in the app

The app uses the existing Knowledge tables and `0100_admin_filter_views` for personal views. Keep earlier migrations in order, including the retired comments table. This release adds no schema migration. For existing imports, follow [Upgrade existing records](#upgrade-existing-records). Configure the app and the import host to use the same private file store.

### Access

- Administrators open **Baza znanja** at `/admin/knowledge`. Use **Prostori i pristup** to create sections and grant read or edit access by user ID. Administrators can edit shared sections. Only the owner and invited members can access a restricted section. This also applies to administrators. The administrator who owns a section manages its membership. Any administrator can manage the default section.
- Signed-in members open `/knowledge` and can search across the sections they can access. Sharing covers the **entire section**, including individual tasks, plans, hidden properties and unattached files. Filters and hidden columns only affect presentation. Assigning an owner grants no access. Create separate restricted sections for different audiences.
- Editors can create and edit pages, databases and records, upload files, restore versions and recover items from **Smeće**. Editing project tasks and social plans also requires an administrator account. Read-only members can follow links and open files.

### Sidebar and search

- Administrators choose **Baza znanja** on the app's module rail, or in the normal menu on phones. Open it from any admin screen to browse accessible pages, switch sections, search or create a page. Selecting a page keeps the app sidebar and header in place. Use the header breadcrumbs to navigate to a parent. Open the **Početna** module to return to the dashboard.
- A shared `/knowledge` link opens the equivalent admin page for administrators. Other members keep the dedicated sidebar without admin links.
- Use **+** at the top level or beside a page to add an item. **Nova stranica** opens a blank editor immediately. Start typing or pick a template. An untouched placeholder creates no record. The item menu also lets you rename, duplicate, move, favorite or trash an item. Duplicating copies the item without its child pages or database rows. Project and social planner indexes cannot be duplicated.
- Drag to the upper or lower edge of a row to place an item before or after it. Drop on the center of a page to nest it, or on **Glavna razina** to return it to the root. For keyboard or touch, choose **Premjesti** and select **Unutar**, **Ispred** or **Iza**. Moves stay within the same section.
- Use the standard app sidebar toggle in admin. Members can collapse or resize their dedicated sidebar. The browser keeps favorite and recent item IDs for each user and section. Use Ctrl+K or ⌘K to find a title in this section. Check the parent name when results share a title. Use the arrow keys to select a result or run the full search across accessible sections. Copy a page link from the item menu. Recipients still need access.
- Use `Ctrl+\` or `⌘+\` to toggle the sidebar and `Ctrl+Alt+N` or `⌘+Option+N` to create a page.

### Pages and history

Edit the title and body directly. Choose an icon, a color or private image for the cover, and **Puna širina** for wide content. In **Blokovi**, select text for formatting or type `/` in an empty paragraph to insert a block. The **+** menu includes headings, lists, checklists, quotes, dividers, code, tables, links, files and **Nova podstranica**. Drag a block by its handle or open the handle menu to change its format, move, duplicate or remove it. Switch to **Markdown** for source edits or unsupported formatting. **Pregled** shows the rendered page.

Choose **2 stupca** or **3 stupca** from the **+** or `/` menu to start an empty layout. To arrange existing sections, open the first heading's handle menu and choose **Grupiraj u 2 stupca** or **Grupiraj u 3 stupca**. Each heading keeps its content up to the next heading at the same or a higher level. Narrow pages stack the columns in reading order. Choose **Ukloni raspored stupaca** on a block inside a column to return to a single flow.

Changes save automatically. Use Ctrl+S or ⌘S to save immediately. Following an internal link saves the page first. Finish pending uploads and resolve conflicts before switching records. If a save fails, retry it or explicitly discard the draft.

If someone else saves a newer version, autosave pauses. The editor compares both drafts with the version you started from. It combines independent edits and shows the two versions side by side. For each conflict, choose **Moj nacrt** or **Spremljena verzija**. Choose **Pregledaj spojeni nacrt**, review and edit the combined draft, then choose **Spremi usklađene promjene** to resume autosave. The editor has no simultaneous cursors or live text merging.

Use **Povijest izmjena** → **Vrati verziju** to restore one item as a new version. The first version of each imported item contains its state after conversion. Restoring a database definition leaves its records at their current versions. Keep the original export for exact source files. Preserve any needed Notion revision history separately before closing the old workspace. Move or trash child items before trashing a parent.

### Mentions and assignments

Type `@` and select a section member in the page editor. **Za mene** lists mentions and active project and social assignments in accessible sections when opened. A free-text owner must match a unique display name. Mentions grant no access and send no email. The workspace keeps no read receipts or discussion threads.

### Databases and views

Choose **+ Nova baza** or open an imported table. Use **+ Svojstvo** to add text, numbers, dates, checkboxes, single or multiple choices, people, links, relations or calculations. Use **+ Novi zapis** to add a record. Edit cells directly, duplicate a row, or open a record in the side panel to edit its properties and body. **Otvori cijelu stranicu** opens the full record. Use the previous and next arrows to move through the current results. On desktop you can also select another row with the panel open. On phones, tables start as a compact list. Choose **Široka tablica** for the grid or open a record and choose **Uredi svojstva**. A record stays in its original database.

| View | How to use it |
| --- | --- |
| **Tablica** | Use **Dodaj redak** to add a row inline. Drag rows or use the arrow keys on a row handle. Drag headers to rearrange columns, resize them at their edges or use the header menu to sort and hide fields. Use the footer to count numeric values or calculate the sum, average, minimum or maximum for visible rows. |
| **Ploča** | Group by text, person or single select. Dragging a card between lanes updates that property. Drag cards or use the arrow controls to reorder them within a lane. Manual order is shared across board views of the database. Setting a sort overrides manual order for that view. |
| **Kalendar** | Choose a date property. Drag a record to another day to change that date. |
| **Popis** | Browse matching records and open their pages. |
| **Galerija** | Browse cards with a private cover image or excerpt and up to three visible properties other than relations. |
| **Vremenska crta** | Choose start and end date properties to show ranges. Move a range to reschedule it. |
| **Grafikon** | Choose bars, a line or a donut. Group by a category or date and select the measure. Open a group to review its records. Use the accompanying table for exact values. |

Use **Grupiraj po mjesecu** in a table to group records by a date property. Empty dates appear last. Combine filters in nested groups that match all or any conditions. For example, show unfinished tasks assigned to either of two people by combining a status condition with a group of two owner conditions. Review active filter chips, choose sort fields in priority order and hide unneeded properties. Date filters compare calendar days, including values with times. Relative filters use the Zagreb date and include today, this week, overdue dates and the next 30 days.

**Spremi za mene** saves your filters, sorting, layout and chart settings to your account across devices. The current tab selection stays in this browser session. Each embedded occurrence has separate personal preferences. **Vrati zajednički prikaz** clears the override. Editors can choose **Spremi za sve** to publish a view to everyone with access. In an embedded block, the shared action updates the source database. Editing a cell always changes the source record. **Kopiraj poveznicu prikaza** opens the shared view without the recipient's personal override. Editors can duplicate a view into a new tab, set the default or remove a view without deleting records.

To show multiple live databases on a page, use `/` → **Ugradi bazu podataka** at each insertion point. Each block has its own view. To open a particular shared view by default in one block, choose **Prikvači prikaz u ovom bloku**. Saving the page leaves other blocks and the source default unchanged. The existing **Poveži stranicu, bazu ili zapis** → **Ugrađena baza podataka** control still supports a single additional database below the page. Select a database in the same section. Edits update the source. Removing a block or choosing **Bez baze** for the separate control leaves the source intact. A Markdown table is plain page content.

### Calculations

A CSV contains results. To restore live calculations, recover property definitions from the source and verify the calculated values against the original snapshots.

- **Formula** supports arithmetic, parentheses, comparisons and the numeric functions `IF`, `SUM`, `AVG`, `ABS`, `CEIL`, `FLOOR`, `MIN`, `MAX` and `ROUND`. Reference numeric or calculated properties by name in square brackets. Empty inputs count as zero and checkboxes as 1 or 0. Check references after renaming a property. Circular references, invalid expressions and division by zero return `#GREŠKA`. Expressions allow up to 1,024 characters and 150 tokens.
- Use decimal points with comma-separated arguments, as in `IF([Količina] > 0, ROUND([Cijena] * 1.25, 2), 0)`. For decimal commas, separate arguments with semicolons, as in `ROUND([Cijena] * 1,25; 2)`.
- **Sažetak veze** uses a relation to pages in the same section. Count uses distinct linked IDs. For a cross-database calculation, choose **Povezana baza** on the relation, then select a numeric property, formula or rollup from the target. Choose first value, sum, average, minimum or maximum. Only accessible active records contribute numeric inputs. Reload to pick up edits in another open page.

Calculated values are read-only and recomputed for display. Reconcile important totals against the export before relying on them.

### Project and publishing boards

- **Projekti** at `/admin/projects` provides a board and list with subtasks, owners, categories, priorities, start and due dates and issue links.
- **Planer objava** at `/admin/social-planner` combines planning and publishing. Under **Kalendar**, switch between **Raspored**, **Popis** and **Ploča**. Dragging a plan on the calendar changes its planned day.
- **Red objava** at `/admin/social-publishing` shows pending deliveries. **Povijest** shows sent, failed and canceled deliveries. Select **Sve s redom** to include pending deliveries too. Channel and placement filters carry between the queue and history.

**Nova objava** opens the composer from any tab. Use **Zakaži objavu** on today or a future day to start with a suggested time. Check the browser-local time before confirming. The planner displays each channel delivery on its Zagreb date, including previous posts, scheduled posts and the queue. For direct Instagram posts, **Obrada medija** means Gredice is checking the upload in the background and will publish automatically when ready. **Čeka potvrdu** means the provider accepted the post without confirming publication. Open a delivery to see its card in **Povijest**. Failed and canceled attempts stay in the publishing history.

Use **Ploča** to capture an editorial idea or draft. App deliveries are read-only in the planner and have no Knowledge section. Section-specific and embedded planners show only their own editorial plans.

Administrators can also open these workflows from mapped database pages, scoped to the current section. On both boards, add a card in a lane, edit its properties, drag it to another status or reorder it with the arrow controls. Collapse individual lanes or scroll through them independently. On phones, swipe between lanes or use the column selector. The social calendar starts with an agenda on narrow screens. Use **Prikaži mjesec** for the month grid in the main planner and **Kalendar** in a section. On imported planner pages, use **Spremi za mene** and **Spremi za sve** to save named views with filters, collapsed lanes, layout and sorting. A section-specific planner link uses those same views when that section has a single matching planner. Project ordering keeps subtasks under their parents. Clear sorting to resume manual ordering. The combined screens across all sections keep their original browser preferences. Search terms and the currently displayed calendar month stay out of shared views. Card order persists independently of the page tree and calendar. Changing a status or date never schedules or sends a post.

Choose **Objava** for a regular feed post, **Story** for a story or **Oboje** for both. The calendar, list and board show the format, and **Filtri** lets you filter by it. Older plans with **Story** in their channel list keep the Story format. The free-form content type stays separate.

Open a review-ready caption in the composer for one planned channel or choose **Pripremi za sve podržane kanale** to prepare all supported channels selected in the plan. Instagram and Facebook support Stories directly and through Buffer. **Story** skips other channels. **Oboje** prepares only a regular post for those channels. Review each destination, supply any public media and explicitly submit in the composer. Private attachments, notes and dates stay in the planner. Deliveries appear automatically in the main planner. The original editorial status and URL remain under manual control.

## Upgrade existing records

Keep the original private export and the verified production manifest outside the repository. Never rerun the initial import to update saved views.

1. Match the section, record IDs, source hashes, versions, original revisions and file metadata to the baseline. Stop on concurrent changes and reconcile them before writing.
2. Recover the shared views and source schemas. Map each relation and filter to an existing record ID in its target database. Pin linked blocks to the matching shared view and keep planner links scoped to the section. Compare numeric inputs to the full-precision source, then verify every computed cell and subtask total.
3. Rehearse on an isolated copy. Apply only changed fields and bodies under a section lock with version checks. Validate each document, rebuild its search text and append a revision. For retired imported discussions remove only the verified appended discussion section, including in historical bodies. Leave unrelated history, grants, file objects and source identity intact.
4. After the app deploys, repeat the comparison, apply the reviewed changes in one transaction and verify them before commit. Reread in a fresh transaction. A second comparison should have zero pending changes. Check personal and shared views, linked charts and both planners.

## Prepare a copy

Check large files, records and tables against these limits before the rehearsal.

| Content | Limit |
| --- | --- |
| File | 100 MiB per import file, 4 MiB per in-app upload |
| Item | 512 characters for the title, 500,000 for the body and 500,000 for the serialized property values. Up to 100 tags of 150 characters each |
| Saved database definition | 200 properties, 200 choices per property, 40 views and 250,000 characters for the serialized definition |
| Saved view | 20 filters and groups combined, two nested group levels and 10 sort fields |
| Social plan | 100 media references and a 40,000-character caption |

1. Export the Gredice tree as Markdown and CSV with subpages, files and images. Include the complete underlying tables, even when a page shows only a filtered view. Keep a second HTML copy and screenshots of important charts, formulas and their evaluated values. See [Notion exports](https://www.notion.com/help/export-your-content) and [relation exports](https://www.notion.com/help/relations-and-rollups).
2. Extract the archive into a private directory outside the repository. Keep one audience per input directory. Separate financial, contact and partner records and their media before sharing. All files in the input, including unreferenced files, are visible to members of the resulting section. Keep configuration, HTML backups and metadata from other systems outside this directory.
3. Choose a new UUID for each section with `node -p "crypto.randomUUID()"`. Record the UUID, name, admin owner and mapping alongside the original export. Reuse these values on replay.
4. Run from the repository root with Node 26 and the pinned pnpm. Use absolute paths because pnpm executes this command in the storage package. The default import runs locally without a database or file service.

```sh
export SECTION_ID='4de76f5a-b071-4563-a439-2f613064c48c'
export INPUT_DIR='/absolute/path/to/extracted-content'
export MAPPING='/absolute/path/to/mapping.json'
pnpm --filter @gredice/storage run knowledge \
  import --input "$INPUT_DIR" --section "$SECTION_ID"
```

## Map the databases

Each CSV defaults to an editable database (`archive` in the mapping). Match database IDs in the report to the last 32 hex characters of the exported CSV filenames. Use the database page IDs. Keep this JSON private. Replace the illustrative IDs below with the IDs in your own export and omit irrelevant entries.

```json
{
  "databases": {
    "11111111111111111111111111111111": { "kind": "project" },
    "22222222222222222222222222222222": { "kind": "social" },
    "33333333333333333333333333333333": {
      "kind": "archive",
      "titleColumn": "Naziv",
      "rowIds": {
        "1": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "2": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
      }
    }
  },
  "views": {
    "44444444444444444444444444444444": "11111111111111111111111111111111"
  }
}
```

- `project` expects **Project name** and **Status**. It maps Idea, Not started, In progress and Done, plus Assignee, Priority, Kategorija, Start date, End date, GH Issue and Parent task. Parent links resolve by Notion ID or a unique exact title within the same table.
- `social` expects **Post name** and **Status**. It maps Post Idea, Draft, Ready for Review and Published, plus Owner, Post date, Platform, Content type and Post URL. Images and videos are selected in order of appearance. Original notes stay in the document body. Prepare the final caption separately before handing a post to the publishing composer.
- `archive` stores CSV values as text, including exported formula results and references. The app infers initial property types from column names and values. Check the inferred types, especially dates, identifiers and numbers. `titleColumn` overrides title detection. Rebuild live relations manually.
- `views` points a duplicated CSV's ID to the complete source CSV's ID. Verify all rows are in the source first. The importer skips the linked CSV and redirects links to the source. Recreate the saved views and filters in the app. When both `<name> <id>.csv` and `<name> <id>_all.csv` are present, the latter wins.
- `rowIds` is optional. It maps one-based data row numbers, excluding the header, to page IDs. Prefer an explicit Notion ID or Page ID column. The importer otherwise pairs Markdown and CSV by unique title within the source folder. If duplicate titles make this ambiguous, specify IDs for the whole ambiguous group. When no Markdown exists, assign a unique stable ID for each ambiguous row. Keep this mapping with that exact export. Check it again after reordering rows.

On imported tasks and plans, **Izvorni podaci iz Notiona pri uvozu** preserves the original CSV properties separately from current workflow fields. Ordinary database records expose editable properties. Restore an earlier record version only if you intend to replace its current values.

## Rehearse and apply

```sh
pnpm --filter @gredice/storage run knowledge \
  import --input "$INPUT_DIR" --section "$SECTION_ID" --mapping "$MAPPING"
```

Compare the totals to the original export. Each table adds an index and each data row adds a record. A matched Markdown body belongs to the same record. Review warning codes, source IDs and row numbers.

| Report | Review |
| --- | --- |
| `path-derived-id`, `derived-row-id` | Missing IDs use stable path or table, title and occurrence keys. Renames, moving files or reordering repeated titles can change identity. Supply explicit IDs for a changing source. |
| `unresolved-folder`, `unpaired-row-body` | A record may have become a top-level page or a separate archive. Reconcile the folder names, title column and IDs. |
| `unresolved-link`, `escaped-link`, `unresolved-project-parent` | Find missing files, related tables, ambiguous parents or cross-section references. Links outside this section require manual review. |
| `unrecognized-status`, `unrecognized-priority`, `unrecognized-date`, `unrecognized-url` | The original property remains. An unknown status becomes an idea. Unsupported values stay out of typed fields. Dates support ISO days, full English month dates, US month/day/year with slashes and Croatian numeric dates with dots. Verify the source date format before import. |
| `raw-html`, `shortened-title` | Review formatting and embedded content. Simple aside callouts become blockquotes. Titles longer than 512 characters retain the original in the body. |
| `remote-image`, `unreferenced-file`, `using-full-table` | Copy missing external images into the private library, check unattached files and reconcile each complete table against its visible view. |

For a rehearsal, target a disposable or staging database where both knowledge migrations have been applied. Set `POSTGRES_URL` and set `ADMIN_ID` to an existing non-temporary administrator's user ID. Verify both destinations before applying. Use a separate private file store for each environment.

- Configure a **private** Vercel Blob store with `KNOWLEDGE_BLOB_READ_WRITE_TOKEN` in production and pass the same secret to the operator process when targeting production. Keep production credentials out of previews. The public `BLOB_READ_WRITE_TOKEN` is never a fallback. The dedicated token takes precedence and is rejected if it matches the public token or Vercel reports a nonproduction environment.
- For S3, leave the dedicated Blob token unset. Configure `KNOWLEDGE_S3_BUCKET`, `KNOWLEDGE_S3_ENDPOINT`, `KNOWLEDGE_S3_ACCESS_KEY_ID`, `KNOWLEDGE_S3_SECRET_ACCESS_KEY` and optionally `KNOWLEDGE_S3_REGION`. Use a private bucket separate from the public CDN.

```sh
pnpm --filter @gredice/storage run knowledge \
  import --input "$INPUT_DIR" --section "$SECTION_ID" --mapping "$MAPPING" \
  --apply --owner "$ADMIN_ID" --name 'Interna dokumentacija'
```

The section starts restricted to the owner. Deterministic IDs are scoped to this section. The same import run twice should report zero newly created items the second time. New records and files can only be added by import while the section is unshared. If an existing item was edited, a source changed or an attachment changed under the same ID, the database transaction rejects the batch. Keep the existing section intact and reconcile a fresh private import separately. Source deletions do not delete app records. Object uploads happen before the transaction. An interrupted attempt can leave unreferenced private objects, which an identical retry can reuse.

On the rehearsal copy, test access with a reader, an editor and an account outside the section. Include a direct link to a restricted file. Check nested checklists, parent tasks, a planner entry, an untitled row with images and a reference table. Try a board move and a calendar change, then reload to verify the saved values. Compare financial and material totals to the source.

Reorder a nested page, save a filtered view and edit a record through an embedded database. Verify the source record after reloading. Use two editor sessions to test a stale draft, then tag the other editor and verify **Za mene**. Verify that an account-specific filter survives a fresh session and that a second account only sees it after explicit publication.

The importer never fetches external URLs or reconstructs comments, revision history, formulas, rollups, layouts or access grants. Review links, unusual HTML and externally hosted files manually.

Freeze edits for the final export. Rehearse the final copy and import into a fresh restricted section if the content changed. Share only after reviewing the data and access list. Keep the original export and the old workspace available until the team has validated the result.

## Export a section

The export command runs with database and private file service access. It can read restricted data, including trashed items. Supply a new destination directory under a protected parent.

```sh
pnpm --filter @gredice/storage run knowledge \
  export --section "$SECTION_ID" --output '/absolute/path/to/new-output'
```

Check for `manifest.json`, written last after verifying each file's size and SHA-256. It lists current records with their stored Markdown, source IDs, timestamps, fields and file metadata. Markdown pages use relative links to exported records and files. `index.csv` protects spreadsheet users from formulas. The manifest retains raw values and saved database definitions. Formula and rollup results calculated for display are excluded. Incomplete directories should be kept separate and the command retried with a new destination. A portable content export excludes discussions, access grants and past revisions. Retain the database and private object backups for full recovery.

## Checks

Run the database tests against disposable PostgreSQL using the storage test runner. Set `GREDICE_STORAGE_TEST_DB_ADMIN_URL` to a local test cluster if Docker is unavailable. The runner needs permission to create and drop a temporary database.

```sh
pnpm --filter app run test:unit
pnpm --filter @gredice/storage run test:node knowledgeRepo.node.spec.ts knowledgeMigration.node.spec.ts knowledgeTransfer.node.spec.ts knowledgeObjects.node.spec.ts knowledgeWorkspace.node.spec.ts knowledgeRelations.node.spec.ts knowledgePersonalViews.node.spec.ts
```
