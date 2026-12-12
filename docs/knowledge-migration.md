# Moving Notion content into Gredice

This is an operator-only, one-time import into private knowledge sections. It creates documents, archived records, project tasks, editorial plans and private attachments. It does not publish social posts, send messages, update the directory or change prices.

## Working in the app

Deploy the storage migration `0098_internal_knowledge` before using the new screens. Configure the same private file store on both the app and the import host. The app accepts files up to 4 MiB each and the import accepts files up to 100 MiB each.

- **Baza znanja** at `/admin/knowledge` opens the shared administrator section. Use **Prostori i pristup** to create a restricted section or grant a named account read or edit access by user ID. Administrators can edit shared sections. Restricted sections remain visible only to their owner and members. Access includes every document and file in the section.
- **Team access** at `/knowledge` lets signed-in members open shared guides without admin access. Editors can create pages from templates, move and duplicate pages, check off steps, upload files, restore past versions and recover trashed pages. Search covers all accessible sections. Imported archive rows are read-only.
- **Projekti** at `/admin/projects` provides a board and list with subtasks, owners, categories, priorities, dates and issue links. **Planer objava** at `/admin/social-planner` provides a calendar and list for ideas, drafts, review and published posts. Both workspaces require an administrator account and respect section membership. Owner names on tasks and plans are text labels and grant no access.
- **Društvene objave** at `/admin/social-publishing` can open a review-ready caption from the planner for one supported channel at a time. Review the destination, supply any public media and explicitly submit in the composer. Private attachments, notes and dates stay in the planner. Update the editorial status and published URL manually after delivery.

## Prepare a copy

1. Export the Gredice tree as Markdown and CSV with subpages, files and images. Include the complete underlying tables, even when a page shows only a filtered view. Keep a second HTML copy with comments, plus screenshots of important charts, formulas and their evaluated values. See [Notion exports](https://www.notion.com/help/export-your-content) and [relation exports](https://www.notion.com/help/relations-and-rollups).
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

Each CSV defaults to an archive. Match database IDs in the report to the last 32 hex characters of the exported CSV filenames. Use the database page IDs, not collection IDs. Keep this JSON private. Replace the illustrative IDs below with the IDs in your own export and omit irrelevant entries.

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
- `archive` keeps original CSV values as text, including formula results and references supplied by the export. An index page groups the records. `titleColumn` overrides title detection. CSV values do not become executable formulas.
- `views` points a duplicated CSV's ID to the complete source CSV's ID. Verify all rows are in the source first. The importer skips the linked CSV and redirects links to the source. When both `<name> <id>.csv` and `<name> <id>_all.csv` are present, the latter wins.
- `rowIds` is optional. It maps one-based data row numbers, excluding the header, to page IDs. Prefer an explicit Notion ID or Page ID column. The importer otherwise pairs Markdown and CSV by unique title within the source folder. If duplicate titles make this ambiguous, specify IDs for the whole ambiguous group. When no Markdown exists, assign a unique stable ID for each ambiguous row. Keep this mapping with that exact export. Check it again after reordering rows.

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

For a rehearsal, target a disposable or staging database where the knowledge schema migration has been applied. Set `POSTGRES_URL` and set `ADMIN_ID` to an existing non-temporary administrator's user ID. Verify both destinations before applying. Use a separate private file store for each environment.

- Configure a **private** Vercel Blob store with `KNOWLEDGE_BLOB_READ_WRITE_TOKEN` in production and pass the same secret to the operator process when targeting production. Keep production credentials out of previews. The public `BLOB_READ_WRITE_TOKEN` is never a fallback. The dedicated token takes precedence and is rejected if it matches the public token or Vercel reports a nonproduction environment.
- For S3, leave the dedicated Blob token unset. Configure `KNOWLEDGE_S3_BUCKET`, `KNOWLEDGE_S3_ENDPOINT`, `KNOWLEDGE_S3_ACCESS_KEY_ID`, `KNOWLEDGE_S3_SECRET_ACCESS_KEY` and optionally `KNOWLEDGE_S3_REGION`. Use a private bucket separate from the public CDN.

```sh
pnpm --filter @gredice/storage run knowledge \
  import --input "$INPUT_DIR" --section "$SECTION_ID" --mapping "$MAPPING" \
  --apply --owner "$ADMIN_ID" --name 'Interna dokumentacija'
```

The section starts restricted to the owner. Deterministic IDs are scoped to this section. The same import run twice should report zero newly created items the second time. New records and files can only be added by import while the section is unshared. If an existing item was edited, a source changed or an attachment changed under the same ID, the database transaction rejects the batch. Keep the existing section intact and reconcile a fresh private import separately. Source deletions do not delete app records. Object uploads happen before the transaction. An interrupted attempt can leave unreferenced private objects, which an identical retry can reuse.

Check permissions with a different account. Open nested checklists, parent tasks, a planner entry, an untitled row with images, a reference table and a restricted file. Compare financial and material totals to the source. Transfer unresolved discussion decisions into the relevant guides. Review links, unusual HTML and externally hosted files manually. The importer never fetches external URLs or reconstructs comments, formulas, layouts or ACLs.

Freeze edits for the final export. Rehearse the final copy and import into a fresh restricted section if the content changed. Share only after reviewing the data and access list. Keep the original export and the old workspace available until the team has validated the result.

## Export a section

The export command runs with database and private file service access. It can read restricted data, including trashed items. Supply a new destination directory under a protected parent.

```sh
pnpm --filter @gredice/storage run knowledge \
  export --section "$SECTION_ID" --output '/absolute/path/to/new-output'
```

Check for `manifest.json`, written last after verifying each file's size and SHA-256. It lists current records with original bodies, source IDs, timestamps, fields and file metadata. Markdown pages use relative links to exported records and files. `index.csv` protects spreadsheet users from formulas. The manifest retains the raw values. Incomplete directories should be kept separate and the command retried with a new destination. A portable content export excludes access grants and past revisions. Retain the database and private object backups for full recovery.

## Checks

Run the database tests against disposable PostgreSQL using the storage test runner. Set `GREDICE_STORAGE_TEST_DB_ADMIN_URL` to a local test cluster if Docker is unavailable. The runner needs permission to create and drop a temporary database.

```sh
pnpm --filter app run test:unit
pnpm --filter @gredice/storage run test:node knowledgeRepo.node.spec.ts knowledgeMigration.node.spec.ts knowledgeTransfer.node.spec.ts knowledgeObjects.node.spec.ts
```
