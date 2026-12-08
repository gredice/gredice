# MCP Server Contract

Gredice exposes one supported Streamable HTTP endpoint:

```text
https://api.gredice.com/api/mcp
```

The endpoint is public by default and has no runtime enablement or rollout-stage
flag. Access control is defined per tool in
[`apps/api/app/api/mcp/catalog.ts`](../apps/api/app/api/mcp/catalog.ts).

## Routes

| Route | Purpose |
| --- | --- |
| `/api/mcp` | MCP discovery and JSON-RPC requests. |
| `/.well-known/oauth-protected-resource/api/mcp` | Supported bearer scopes for authenticated tools. |
| `/test` | Developer documentation and JSON-RPC console for the live service. |

The former domain-specific handlers below were retired and removed:

- `/api/mcp/core`
- `/api/mcp/directories`
- `/api/mcp/gardens`
- `/api/mcp/commerce`
- `/api/mcp/.well-known/oauth-protected-resource`

Clients must use `/api/mcp`. Its discovery response and bearer challenges link
to the canonical protected-resource metadata at
`/.well-known/oauth-protected-resource/api/mcp`.

## Connect an external client

Add `https://api.gredice.com/api/mcp` to a Streamable HTTP client for public
plant, seed, operation, and product tools. For private garden reads, sign in at
[the Gredice MCP page](https://www.gredice.com/mcp#mcp-token), create a personal
MCP token, and copy it into the client's bearer credential setting. Send
`Authorization: Bearer <token>` on MCP requests. The token grants `mcp:read`
access to garden tools for the selected account. It expires after 15 minutes
and can be replaced from the same page.

For Codex CLI, provide `GREDICE_MCP_TOKEN` in the Codex process environment and
add this configuration to `config.toml`:

```toml
[mcp_servers.gredice]
url = "https://api.gredice.com/api/mcp"
bearer_token_env_var = "GREDICE_MCP_TOKEN"
```

The manual token flow supports clients that accept a bearer credential. See the
[Codex MCP configuration guide](https://learn.chatgpt.com/docs/extend/mcp?surface=cli)
for the Codex settings and the [marketplace checklist](./plugin-marketplaces.md)
for connector OAuth readiness.

## Public directory resources

- `resources/list` advertises `gredice://directories/entity-types`. Read it
  with `resources/read` to get the available entity type names and metadata.
- `resources/templates/list` advertises
  `gredice://directories/entity-types/{entityTypeName}`. Substitute a type name
  from the first resource, for example `plant`, and read that URI to get its
  JSON Schema with the referenced definitions included.

Both reads return JSON text with the `application/json` MIME type. An unknown
resource returns the MCP resource-not-found code `-32002`.

## Access boundary

Public reads expose only data already published through the Gredice API:

- directory plants, plant details, sorts, search results, operations, and seeds;
- published plant-sort product listings, search results, and product details;
- directory entity-type resource metadata.

User and account data remains protected:

- garden, raised-bed, field, operation, lifecycle, and saved AI history reads
  require `mcp:read`;
- cart reads require `mcp:read`;
- cart additions and updates require `mcp:write`;
- internal administrative tools, if added, require `mcp:admin`.

For a personal external token, MCP derives the user's identity and account from
its claims and rechecks account ownership before each protected tool call. This
token enables garden reads. Existing internal callers continue to use the standard
Gredice API bearer token with their account and role checks. MCP tool inputs do
not expose user or account identifiers.

## Protocol and safety controls

- JSON-RPC 2.0 over Streamable HTTP.
- Protocol versions `2025-03-26` and `2024-11-05`.
- Methods `initialize`, `notifications/initialized`, `tools/list`, `tools/call`,
  `resources/list`, `resources/templates/list`, `resources/read`, and
  `prompts/list`.
- Maximum request body of 256 KiB.
- Tool timeout of 8 seconds.
- Per-runtime rate limits; shared production rate limiting remains a publication
  prerequisite.
- Optional comma-separated `MCP_ALLOWED_ORIGINS` allowlist.

The complete tool table, local validation commands, and example request are in
[`apps/api/MCP_README.md`](../apps/api/MCP_README.md). Marketplace release gates
are tracked in
[`docs/plugin-marketplaces.md`](./plugin-marketplaces.md).
