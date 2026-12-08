# Gredice MCP server

Gredice exposes one supported Streamable HTTP MCP endpoint for Croatian plant
knowledge, authenticated garden context, and authenticated cart management:

```text
https://api.gredice.com/api/mcp
```

The public user guide is at
[`https://www.gredice.com/mcp`](https://www.gredice.com/mcp). Older
domain-specific routes under `/api/mcp/{core,directories,gardens,commerce}` are
removed. The unified endpoint and its protected-resource metadata are always
available; authorization is enforced per tool.

## Availability and origin policy

The server does not use an MCP enablement or rollout-stage flag. Protocol
discovery, public catalog tools, protected-resource metadata, and the `/test`
console are part of the deployed API surface by default. Private tools still
require their declared bearer scope and selected-account ownership checks.

Optional `MCP_ALLOWED_ORIGINS` is a comma-separated origin allowlist. An empty
value does not restrict origins.

## Protocol

- Transport: Streamable HTTP JSON-RPC 2.0.
- Supported versions: `2025-03-26` and `2024-11-05`.
- Methods: `initialize`, `notifications/initialized`, `tools/list`,
  `tools/call`, `resources/list`, `resources/templates/list`, `resources/read`,
  and `prompts/list`.
- Maximum request body: 256 KiB.
- Tool timeout: 8 seconds.
- Rate limits: currently per runtime instance; shared production limits remain
  required before official marketplace publication.

The anonymous directory resources are listed in the
[MCP server contract](../../docs/mcp-server.md#public-directory-resources).

Example anonymous call:

```sh
curl https://api.gredice.com/api/mcp \
  -H 'Content-Type: application/json' \
  --data '{
    "jsonrpc": "2.0",
    "id": "plants",
    "method": "tools/call",
    "params": {
      "name": "directories/get-plants",
      "arguments": { "limit": 5 }
    }
  }'
```

## Authorization

Directory lookups and published product-catalog reads are anonymous. To read
your gardens in an external MCP client, sign in at
[Gredice MCP](https://www.gredice.com/mcp), create an access token, and give
the client this request header:

```http
Authorization: Bearer <access-token>
```

The external token expires after 15 minutes. It authorizes garden reads for
the selected account, and the server checks that the user is still a member
of that account on each call. The token can only be used on the MCP server.
Create a new token from the same page when it expires. Store it in the
client's credential settings.

Internal Gredice clients continue to use their existing web access tokens.
The following scopes apply to tool authorization:

| Exposure | Scope |
| --- | --- |
| `public-read` | none |
| `auth-read` | `mcp:read`. External tokens cover garden tools. |
| `auth-mutation` | `mcp:write` |
| `admin-internal` | `mcp:admin` |

Protected-resource metadata is available at
`/.well-known/oauth-protected-resource/api/mcp`. The MCP discovery response
links to this document. Gredice currently issues personal bearer tokens
through the MCP page. Managed OAuth connectors need an authorization-code and
PKCE flow, which is tracked in
[`docs/plugin-marketplaces.md`](../../docs/plugin-marketplaces.md).

## Tool catalog

`tools/list` includes a JSON Schema for each tool's arguments. The
`properties` entries describe types, array items, limits, and defaults where
applicable. The `required` array lists the arguments every call must supply and
is empty for tools that can be called without arguments.

Tool annotations are included in `tools/list`. All read tools use
`readOnlyHint: true`; cart mutations use `readOnlyHint: false`; all tools use
`openWorldHint: false`; and `commerce/update-cart-item` is destructive because
quantity zero removes an item.

| Tool | Exposure | Purpose |
| --- | --- | --- |
| `directories/get-plants` | public read | List Croatian plants and calendar data. |
| `directories/get-plant` | public read | Get one plant and optional sorts. |
| `directories/get-plant-sorts` | public read | List plant sorts. |
| `directories/search-entities` | public read | Search directory entities. |
| `directories/get-operations` | public read | List gardening operations. |
| `directories/get-seeds` | public read | List seed data. |
| `gardens/list-gardens` | authenticated read | List gardens for the selected account. |
| `gardens/list-raised-beds` | authenticated read | List raised beds in an owned garden. |
| `gardens/get-raised-bed-fields` | authenticated read | Read field and plant lifecycle state. |
| `gardens/list-operations` | authenticated read | List scheduled and completed operations. |
| `gardens/get-lifecycle-context` | authenticated read | Summarize active plant lifecycle state. |
| `gardens/get-raised-bed-ai-history` | authenticated read | Read saved AI suggestions for a bed. |
| `commerce/get-products` | public read | List available plant-sort products. |
| `commerce/search-products` | public read | Search available plant-sort products. |
| `commerce/get-product` | public read | Get one published product. |
| `commerce/get-cart` | authenticated read | Read the selected account cart. |
| `commerce/add-to-cart` | authenticated mutation | Add a product to the cart. |
| `commerce/add-operation-to-cart` | authenticated mutation | Add an applicable gardening operation to an owned bed or planted field. |
| `commerce/update-cart-item` | authenticated mutation | Change quantity or remove a cart item. |

### Tool pagination

The list and search tools advertise an optional integer `limit`, an optional
`cursor` and an output schema in `tools/list`. Leave `cursor` out of the first
`tools/call` request. Read `items` and `nextCursor` from `structuredContent`,
then send `nextCursor` as `cursor` with the same tool, filters and account.
A `null` cursor marks the final page. The same fields are available in the
JSON text content for clients that consume text results.

For example, the first arguments for `directories/get-plants` can be
`{ "limit": 10 }`. The next call can use
`{ "limit": 10, "cursor": "<nextCursor>" }`. Malformed cursors and cursors
issued for different filters or accounts return JSON-RPC error `-32602`.

Cart tools derive ownership from the bearer token. Clients must not send or ask
users for account or user IDs. The catalog exposes only identifiers needed to
select products, gardens, beds, fields, or existing cart items.

If a plant operation is not applicable to the selected field's plant,
`commerce/add-operation-to-cart` returns HTTP 200 with an MCP tool result
containing `isError: true` and a text explanation. The cart is not created or
changed. This business rejection is reported as `mcp.request.rejected` with
`errorType: operation_not_applicable`; the diagnostic contains correlation,
tool, timing and category fields, without arguments or personal identifiers.
Authentication and account ownership are checked before applicability.
Invalid parameters and unexpected tool failures retain their protocol error
responses. MCP logs are flushed after each request using Vercel `waitUntil`.

## Resources

The server advertises public directory metadata at:

- `gredice://directories/entity-types`
- `gredice://directories/entity-types/{entityTypeName}`

The templates are discovery metadata; resource reads should not be treated as a
stable public contract until `resources/read` is implemented.

## Plugin package

Installable Codex/ChatGPT and Claude source lives in
[`plugins/gredice`](../../plugins/gredice). It contains aligned manifests, the
canonical remote server configuration, skills, brand assets, and marketplace
submission evals. Repository catalogs live at:

- `.agents/plugins/marketplace.json`
- `.claude-plugin/marketplace.json`

Run `pnpm plugins:check` to verify package, marketplace, tool, skill, and eval
alignment.

## Validation

From the repository root:

```sh
pnpm plugins:check
pnpm mcp:smoke:public
pnpm typecheck --filter api
pnpm --filter api test:node
pnpm --filter api test:run -- tests/mcp.spec.ts
```

The Playwright authenticated account-isolation test requires
`GREDICE_MCP_TEST_BEARER_TOKEN` and `GREDICE_MCP_TEST_ACCOUNT_ID`. Do not use
production customer credentials for marketplace fixtures.

The public smoke uses the official MCP SDK against
`https://api.gredice.com/api/mcp` by default. Override `MCP_SMOKE_URL` to check
another deployed environment. The scheduled `MCP public smoke` workflow runs
the same credential-free contract check every six hours.
