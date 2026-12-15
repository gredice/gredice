# Gredice infrastructure

Terraform 1.17.3 manages production from independent roots. [Declarative imports](https://developer.hashicorp.com/terraform/language/import) make the adoption plan reviewable before any writes. The [Azure Blob backend](https://developer.hashicorp.com/terraform/language/backend/azurerm) handles locking using Entra authentication.

## Ownership

| Root | Managed configuration | Exclusions |
| --- | --- | --- |
| [access](access/) | Reviewed infrastructure environment, Azure identity, federation and grants, GitHub main ruleset, status webhook, Storybook and Google Play release environments, branch policies, deployment mode and Android certificate fingerprints | Operator only. Signing material, webhook secret, Play version counter and auto-created deployment environments stay with their owners. |
| [backend](backend/) | Dedicated state resource group, storage account, Blob service, container and operator role | Operator only. Bootstrap and disaster recovery require independent Azure access. |
| [azure](azure/) | Existing shared resource group, Communication Services, Email Communication Services, two domains and four senders, dedicated status Table Storage, identities, grants, timers and alerts | Weather storage stays disabled. |
| [vercel](vercel/) | Nine projects, ten custom domains, retention, analytics, delivery firewall, three Blob stores, six Blob links, two Edge Config stores, seven Garden flag definitions and their rollout configurations, Neon installation, 14 Marketplace links, Storybook OIDC and live log drain | Deployments, generated Hypertune content, app secrets, preview resources, cron schedules in app configuration and unrelated Arbi projects stay with their owners. |
| [neon](neon/) | The storage project, root branch, compute settings, default database and role | Vercel owns preview branches. Database schema and migrations remain in packages/storage. |
| [cloudflare](cloudflare/) | gredice.com, gredice.hr and gredice.link, 54 DNS records at adoption, both Croatian redirects in one ruleset, EU R2 bucket and CDN domain | R2 owns the CDN DNS record. Arbi, other provider-managed records and stored objects are excluded. |
| [posthog](posthog/) | EU Production project, project settings, three dashboards, three layouts and 20 saved insights | Event retention, raw events, account membership and billing stay outside Terraform. |

The Vercel Marketplace links cover Neon, both Upstash stores and PostHog. The pinned provider supports the native Neon installation. Marketplace owns the underlying Redis databases and integration credentials. The unlinked Vercel project and disconnected TUNE store are excluded. The provider rejects the existing uppercase TUNE name. Vercel manages the production ACS secret for the API and admin app.

The seven roots have independent state files. Check each plan for current resource counts. The two Redis databases are monitored separately. A paused Garden flag can serve its On variant. Review the disabled variant per environment as well as the default before changing a rollout.

## State and private inputs

The Gredice Azure subscription also owns the email services. The storage account `gredicetfstate` is in North Europe. Its resource group, `gredice-tfstate`, has West Europe as its metadata location. The private `tfstate` container has separate keys `gredice/<stack>.tfstate` and `gredice/inventory/<stack>.tfvars.json`. Both have version history. Blob and container soft deletion are configured for 30 days. Shared key and anonymous blob access are disabled.

Treat access to the whole container as production secret access. Provider state can contain database passwords, connection strings and log drain signing material. The private input files hold resource identifiers, sender details and private configuration. Never publish them, debug logs, Terraform plans or state as artifacts. The runner downloads only the selected inputs into a private temporary directory and removes it on exit. Use a private terminal for local plans.

The first bootstrap created the group, account, service settings, container and container-scoped Storage Blob Data Contributor role through Azure management APIs before importing them into the backend root. The backend cannot create its own missing storage. In recovery, stop concurrent runs, restore the container or specific blob version and verify its lineage and serial against the last known good run. Preserve the current version. Run a fresh plan for each affected root before allowing writes. Never force-unlock a live lease.

## Local workflow

From the repository root, use Terraform 1.17.3, Node 26, Bash, jq, ShellCheck and Azure CLI. Validation needs provider registry access and no production credentials.

After changing a provider version, run `terraform -chdir=infra/<stack> providers lock -platform=linux_amd64 -platform=darwin_arm64` for each affected root. Commit the resulting lockfiles so CI and local runs can verify the installed packages in read-only mode.

```sh
bash infra/validate.sh
az login
az account set --subscription "Gredice Azure subscription"
bash infra/run.sh azure plan
```

Sign in with a principal that has container data access and the relevant provider permissions. Supply provider variables through the environment only.

| Stack | Additional environment variables |
| --- | --- |
| access | `GITHUB_TOKEN` with repository administration, hook, variable and environment read access for plans, for example from `gh auth token` |
| vercel | `VERCEL_API_TOKEN` scoped to the Gredice team |
| neon | `NEON_API_KEY` for the Gredice storage project |
| cloudflare | `CLOUDFLARE_API_TOKEN` for the three Gredice domains and R2 |
| posthog | `POSTHOG_API_KEY` scoped to the EU Gredice project with read access to project metadata, dashboards and insights |

- Run `bash infra/run.sh <stack> plan` to refresh and inspect a proposed change.
- For adoption, add resource definitions and import blocks. Extend the private inventory only with reviewed identifiers and required settings. Use a conditional blob write against the downloaded ETag and keep previous versions. Run `bash infra/run.sh <stack> import` to save a plan and apply it only if it contains imports and no resource mutations. An already adopted stack needs only a plan.
- For an intentional change, review the Git diff and plan, then run `bash infra/run.sh <stack> apply`. The runner builds a fresh plan and applies that exact file. It rejects imports, deletes, replacements, forgotten resources, provider actions and incomplete plans. Every write ends with a no-change refresh check. A failed post-check can follow a successful write. Inspect state before retrying.

## GitHub Actions

[Infrastructure](../.github/workflows/infra.yml) validates changed files on PRs and main pushes without state access. Dispatch a production run from the latest main commit, choose the stack and operation, and review the commit and workflow before approving the `infra-production` environment. Only main is allowed. The designated reviewer may approve their own run. Admin bypass is disabled.

If main advances while a plan waits, [the preflight check](check-main.sh) compares the reviewed commit with the new tip before Azure login. The workflow, shared infrastructure code and selected stack (including its lockfile and nested modules) must still match. Application changes, the infrastructure README and independent Terraform roots can move ahead. The runner always uses the reviewed checkout. Update the comparison if a stack starts depending on another root or a file outside `infra/`.

The identity uses [GitHub OIDC](https://learn.microsoft.com/en-us/azure/developer/github/connect-from-azure-openid-connect) and has Storage Blob Data Contributor on the state container and Reader on the shared Azure resource group. Every approved run could access every state in that container. All hosted Terraform runs are plan-only. Access, backend, imports and applies stay local. The workflow only prints counts. Review the full plan locally before an apply.

| Stack | GitHub credential |
| --- | --- |
| Azure | Federated identity on `infra-production` |
| Cloudflare | `INFRA_CLOUDFLARE_API_TOKEN` with the read scopes below |
| Neon | `INFRA_NEON_API_KEY` limited to the storage project. [Project keys](https://neon.com/docs/manage/orgs-api) have member permissions, including writes. |
| PostHog | `INFRA_POSTHOG_API_KEY` with the read scopes below |
| Vercel | `INFRA_VERCEL_TOKEN` scoped to the Gredice team. It inherits the issuing owner's permissions, including writes. |

Keep provider secrets on `infra-production`. The workflow passes only the selected credential to the plan step. Never copy interactive CLI sessions into GitHub.

Store `INFRA_VERCEL_TOKEN` separately in both `infra-production` and `infra-redis`. Keep it out of repository secrets. The repository's existing `VERCEL_TOKEN` cannot read the stores. Rotate the 90-day team token in both environments before expiry, then verify the isolated Redis check and reviewed Vercel plan before revoking the old token.

## Redis drift

`bash infra/run.sh vercel drift` reads the approved Vercel inventory from Azure and calls the Vercel storage metadata API with `VERCEL_API_TOKEN`. It does not initialize Terraform, read Redis keys or change a store. The same check runs before Vercel plans, imports and applies. Unavailable metadata, missing permissions or a mismatch fail the command. Reports contain only store and field names or HTTP status codes. Investigate using the Marketplace dashboard and restore the expected configuration or review an intentional change in [redis-drift.mjs](redis-drift.mjs).

| Store | Region | Eviction | Automatic upgrades | Variable prefix |
| --- | --- | --- | --- | --- |
| gredice-silo | fra1 | Off | On | GREDICE_SILO |
| plants-silo | fra1 | On | Off | PLANTS_SILO |

Both are available Upstash Pay As You Go integrations with no read replicas or production pack. Each connects to API and app for development, preview and production. The check verifies the team, store and connection identities as well as those settings.

The [dedicated GitHub environment](access/redis.tf) allows only main and runs without a reviewer. The job has read-only repository access, no OIDC permission and no Azure or Terraform step. It checks the workflow, guard, Redis script and tests against current main before passing `INFRA_VERCEL_TOKEN` and `INFRA_REDIS_INVENTORY` to the metadata check. The script sends only GET requests to the two Vercel store endpoints. To refresh the private identifiers after a reviewed connection change, run the following command on the approved Vercel input file.

```sh
jq -c '{inventory: (.inventory | {
  team, projects: (.projects | {app, api}),
  stores: (.stores | with_entries(select(.key | endswith("-silo")))),
  connections: (.connections | with_entries(select(.key | contains("-silo/"))))
})}' "$work/vercel.tfvars.json" | gh secret set INFRA_REDIS_INVENTORY --env infra-redis
```

For bootstrap, apply the access stack locally with `TF_VAR_enable_redis_drift=false` before setting the inventory. Dispatch `vercel` with `drift` and confirm both stores and all four links pass. Then plan and apply access with the default value to set `REDIS_DRIFT_ENABLED=true` for the daily check at 06:17 UTC. To pause the schedule, set the variable to false and keep the access configuration in sync. Manual checks remain available.

## PostHog

The EU Production project has 28 imported resources. The private Azure inventory holds the identifiers, nine configured project settings, queries, dashboard membership and tile layouts. Omitted settings follow the server value. Keep event retention outside Terraform.

For a local check, set `POSTHOG_API_KEY` from your credential manager and run `bash infra/run.sh posthog plan`. For GitHub Actions, dispatch `posthog` with `plan` and review the main commit before approving `infra-production`. The workflow uses the environment secret `INFRA_POSTHOG_API_KEY`.

Use a [personal key](https://posthog.com/docs/terraform) restricted to the Gredice Production project with only `project:read`, `dashboard:read` and `insight:read`. The initial key expires on 12 March 2027. Before expiry, verify a replacement with a local plan, update the credential manager and environment secret, and verify a reviewed plan before revoking the old key.

The [layout resource](https://registry.terraform.io/providers/PostHog/posthog/1.1.10/docs/resources/dashboard_layout) owns every tile. Include the default analytics dashboard referenced by nine insights even when the dashboard list omits it. During adoption, compare each query with the individual insight API response. Dashboard exports can include extra display defaults. Preserve the provider's JSON representation and review any planned query or layout change privately.

## Cloudflare

For routine checks, use `bash infra/run.sh cloudflare plan` with the existing Azure inventory. Scope Zone Read, DNS Read and Dynamic URL Redirects Read to `gredice.com`, `gredice.hr` and `gredice.link`. The legacy Page Rules endpoint rejects account-owned tokens. Verify legacy rules separately before claiming coverage. Cloudflare's [Workers R2 Storage Read](https://developers.cloudflare.com/r2/api/tokens/#permission-groups) permission covers bucket configuration and also allows reading and listing objects across the account. Bucket item credentials alone cannot read the configuration. The read-only token cannot apply changes.

The pinned provider cannot import [CORS](https://registry.terraform.io/providers/cloudflare/cloudflare/5.30.0/docs/resources/r2_bucket_cors), lifecycle, lock, Sippy or managed domain settings. The Cloudflare runner checks the EU bucket metadata before Terraform starts. It expects GET from any origin, abandoned multipart uploads removed after seven days, no bucket locks, Sippy disabled and the managed public URL disabled. No object data is read.

The web targets and TTLs in [dns.tf](cloudflare/dns.tf) are explicit. Remaining records use the approved snapshot until described in code. Keep TXT values and private comments out of Git. Leave `force_destroy` unset on the R2 bucket. It defaults to false and the provider imports it as null. Explicitly setting false adds a state update that the import policy rejects.

The following steps are for initial adoption only. The helper verifies the EU bucket binding, paginates DNS and refuses unsupported types. Review the file privately before uploading it. Never replace the reviewed inventory with a live snapshot to resolve drift.

```sh
work=$(mktemp -d)
node infra/cloudflare/inventory.mjs "$work/cloudflare.tfvars.json"
# After private review, create the initial inventory without replacing an existing blob.
az storage blob upload --account-name gredicetfstate --container-name tfstate \
  --auth-mode login --name gredice/inventory/cloudflare.tfvars.json \
  --file "$work/cloudflare.tfvars.json" --if-none-match '*' --overwrite false -o none
bash infra/run.sh cloudflare plan
bash infra/run.sh cloudflare import
rm -f "$work/cloudflare.tfvars.json"
rmdir "$work"
```

Resolve any diff against the provider first. Do not apply a DNS change to make an import pass.

## Availability storage

[Status storage](azure/status.tf) lives in `gredicestatus`, separate from
`gredicetfstate`. Only the production status project can exchange Vercel
OIDC for the table reader and writer identities. A separate Azure observer
has read access to that table. See the [status runbook](../apps/status/README.md#availability-rollout)
for settings, retention, verification and rollback.

## Weather migration

[weather.tf](azure/weather.tf) stages the dedicated North Europe
`grediceweather/WeatherHistory` table with shared keys disabled and separate
production Vercel OIDC identities for API reads, API writes and Admin reads.
The account, identities, federation and table-level grants are gated by
`weather_enabled = false`. Follow the [weather runbook](../docs/weather-history.md)
for the reviewed enablement, bounded copy, verification, application cutover
and rollback. Terraform never manages observation rows.

### Availability alerts

The Azure inventory's `status_email` is the private operations destination.
Register Microsoft.Logic and Microsoft.Insights in the subscription before
planning. Confirm the receiver address using the Azure verification email. Check delivery
with an isolated drill before retiring any existing alert path. The seven
[module instances](azure/alerts.tf) read the table independently of Vercel.

Every three minutes each timer queries only its latest row using the independent
observer identity. A failed service stays failed until a passing result appears.
The heartbeat uses the scheduled time of the last complete interval and fails
when empty or older than 45 minutes. A table or identity failure also fails the
workflow. The runner does not send mail or clear alerts.

Each failed run increments `RunsFailed`. A stateful Azure Monitor rule evaluates
a five-minute window every minute and uses the existing operations destination
for firing and resolution. A healthy run will not immediately clear a failure.
Allow the last failure to leave the window and three healthy evaluations, plus
metric and email delivery time. For a service alert check the workflow's last
run. `ProbeFailed` indicates an observed outage, `ScheduleMissing` indicates
missing monitoring, and a failed `Latest` action requires investigating the
storage service or identity. Check timer run history if no evaluations appear.
Review [stateful alert behavior](https://learn.microsoft.com/azure/azure-monitor/alerts/alerts-overview#stateful-alerts).

For an authorized drill use a separate temporary Terraform root with the
[same module](azure/status-alert/main.tf), observer and action group. Set
unique `TEST-` partition names for one service and one heartbeat, with
`heartbeat` false and true respectively. Write a down observation and a
heartbeat over 45 minutes old only to these test partitions. Replay both
inserts and confirm conflicts. Check the two failure codes and one fired
email per rule. Insert a newer healthy observation and a current heartbeat,
then confirm successful timer runs, rule resolution and both recovery emails.
Remove only the drill resources, their rows and temporary table access.
Never exercise the drill by taking a production endpoint down or modifying
a real service partition.
