# API pagination

Public and authenticated collection endpoints use forward cursor pagination. Send
`limit` and omit `cursor` on the first request. The endpoint's OpenAPI operation
gives its default and maximum page size. Each successful page contains `items`
and `nextCursor`. A string `nextCursor` is the value of the next request's
`cursor` parameter. A `null` value ends the collection, including an empty first
page. A populated cursor can accompany an empty page when an event-derived
collection drops records during projection.

```json
{
  "items": [{ "id": 125 }],
  "nextCursor": "opaque-token-from-the-server"
}
```

Keep the same endpoint, parent resource, filters, and sort across requests. You
can change `limit`. Tokens are opaque and can expire when the collection's
configuration changes. Start again without a cursor after an invalid-cursor
response. Normal authentication and authorization apply to every page. Pages
reflect the currently visible records. Concurrent edits can move a record in
or out of the selected order, so a traversal is not a point-in-time snapshot.

Collection metadata is documented alongside the page fields, for example `amount`
for the sunflower balance and `acceptedCount` for community contributions.
Migration from the older API uses `items` in place of named lists and bare
arrays, and `nextCursor` in place of `hasMore` or page numbers. Old offsets,
`before` IDs, and numeric cursors cannot resume a new traversal. Deploy consumers
and the API together because the response shape has changed.

- API operation schemas are served under `/api/docs/{slug}`. The public site
  serves the OpenAPI contract for `/api/v1/search` at `/openapi.json`.
- The authenticated admin application serves its list schemas at
  `/api/admin/openapi` for automation runs, operations, and directory entities.
- MCP list tools accept the same `limit` and `cursor` fields. `tools/list`
  advertises the tool-specific input and output schemas. Each tool's structured
  output contains `items` and `nextCursor`.

Single-resource snapshots include their constituent data together. Examples
include the garden scene, cart, notification preferences, and the dashboard's
fixed top rankings. Weather history is a collection even when a date range is
supplied. Forecast days and regional alerts are paginated from bounded upstream snapshots.

## Query performance

Growing database-backed histories use a range predicate over the same columns as
their sort, including a unique tie breaker, and fetch one lookahead row. Cursor
boundaries retain PostgreSQL microseconds where the database timestamp is in
the ordering key. The supporting indexes are declared in `packages/storage`.

Some sorted sources are assembled from cached catalogues or reconstructed from
events before a page can be cut. These use the same cursor contract over their
stable sort keys. A cursor bounds the response and, where possible, work done
for hydration. Admin operation and directory list pagination still assembles
matching records to calculate their business sort keys and totals.

Local synthetic plan checks used a 51-row query (50 records plus lookahead).

| Query | Existing plan | Cursor plan |
| --- | --- | --- |
| Public gardens, about 12,000 eligible rows deep in a 200,000-row fixture | 1,030 shared buffers with `OFFSET` on the new index | 9 shared buffers on the same index with a seek |
| Correlated latest operation event, 1,000 lookups in an 800,000-event fixture | 8.172 ms median and a per-aggregate sort | 3.941 ms median and an ordered index scan |
| CMS page list in a 100,000–200,000-row fixture | 22,051 index rows visited | 51 index rows visited |
| Delivery slots in a 100,000–200,000-row fixture | About 60,053 index rows visited | 51 index rows visited |
| Admin survey definitions in a 240,000-row fixture | 120,000 sequential candidates and a sort | 51 rows from an index-only scan |

These measurements cover local database plans. They exclude network and
application hydration, and use synthetic data distributions. Apply generated
index changes through the normal storage migration process before measuring a
production rollout.
