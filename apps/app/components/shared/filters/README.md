# Admin list filters

Use the app TableFilter with ListSearch. The shared UI stages edits in an anchored editor or a phone sheet. Choosing Svojstva keeps the draft open to change another property. Applying the draft performs one navigation, resets pagination and leaves search and unrelated URL state alone.

## List contract

- Define fields in a pure module with types and helpers from `@gredice/ui/TableFilter/model`. Use the same keys and options for validation and rendering. Add icons and lookup callbacks in a client component.
- Omitted keys inherit defaults. Give each restrictive default an explicit `all` option so removing it can widen the list. Clearing filters preserves search. Reset removes owned keys.
- Use `kind: 'multi'` only for comma-free IDs. Values are alternatives. A leading exclamation mark excludes those IDs. A field without a kind is single-select. Resolve selected lookup IDs on the server and supply labels as options. Never load a full directory for the picker.
- Date presets remain relative. Custom ranges use two YYYY-MM-DD values joined by two dots. Interpret both endpoints in Europe/Zagreb. New delivery slots are strict. Old date=slot URLs preserve their creation-time fallback through legacySlot.
- Text supports contains and eq followed by a colon and the value, plus empty when allowed. Numbers use gte, lte or between with colon-delimited operands. Use matchesScalar on the original typed data.
- Simple properties combine with AND. Enable advanced only when the server also parses and evaluates the additional rules expression before counting, grouping or paging. Groups can nest three levels with twelve conditions in total. Reject invalid expressions as a whole. Never pass hidden requests to a bulk action.
- Saved views belong to the authenticated admin and route. Presets and saved views use the same normalized filter values. Opening or editing a view does not change it. Saving creates a new named view. Searches are optional when saving. Shared links include the current search. Do not copy page numbers, cursors, or arbitrary query keys.

## Acceptance

Use the focused component cases in admin-records, delivery-filters and filter-editor. Cover both keyboard targets, cancellation, Back, phone drafts, rejected or stale selections, and a single navigation for several staged changes. The corresponding app and storage unit cases exercise filtering before pagination and saved view ownership.
