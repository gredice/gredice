# Gredice infrastructure

Terraform 1.17.3 manages production from independent roots. [Declarative imports](https://developer.hashicorp.com/terraform/language/import) make the adoption plan reviewable before any writes. The [Azure Blob backend](https://developer.hashicorp.com/terraform/language/backend/azurerm) handles locking using Entra authentication.

## Ownership

| Root | Managed configuration | Exclusions |
| --- | --- | --- |
| [access](access/) | GitHub environment, main branch policy, three Azure identifiers, managed identity, federation and two scoped roles | Operator only. No application tokens or repository-wide settings. |
| [backend](backend/) | Dedicated state resource group, storage account, Blob service, container and operator role | Operator only. Bootstrap and disaster recovery require independent Azure access. |
| [azure](azure/) | Existing shared resource group, Communication Services, Email Communication Services, two domains and four senders | Table Storage is staged and disabled. |
| [vercel](vercel/) | Nine linked projects, ten custom domains, retention, analytics, two Blob stores, five Blob links, two Edge Config stores, 21 Marketplace connections, Storybook OIDC and live log drain | Deployments, feature values, crons in app configuration, app secrets, preview resources and the unrelated Arbi projects stay with their existing owners. |
| [checkly](checkly/) | Six production API checks and the email alert channel | Private destination address lives in the inventory. |
| [neon](neon/) | The storage project, root branch, compute settings, default database and role | Vercel owns preview branches. Database schema and migrations remain in packages/storage. |
| [cloudflare](cloudflare/) | gredice.com, 48 DNS records at adoption, the EU R2 bucket and its CDN domain | R2 owns the CDN DNS record. Arbi, other provider-managed records and stored objects are excluded. |

The Vercel Marketplace links cover Neon, both Upstash stores, Checkly and PostHog. Upstash database settings, PostHog project settings, billing, payment settings and third-party accounts are outside this baseline. The unlinked Vercel project and disconnected TUNE store are excluded. The provider rejects the existing uppercase TUNE name. Vercel generates connection credentials and manages the production ACS secret for the API and admin app.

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
| access | `GITHUB_TOKEN` with repository environment administration, for example from `gh auth token` |
| vercel | `VERCEL_API_TOKEN` scoped to the Gredice team |
| neon | `NEON_API_KEY` for the Gredice storage project |
| checkly | `CHECKLY_ACCOUNT_ID`, `CHECKLY_API_KEY` |
| cloudflare | `CLOUDFLARE_API_TOKEN` for the Gredice zone and R2 |

- Run `bash infra/run.sh <stack> plan` to refresh and inspect a proposed change.
- For adoption, add resource definitions and import blocks. Extend the private inventory only with reviewed identifiers and required settings. Use a conditional blob write against the downloaded ETag and keep previous versions. Run `bash infra/run.sh <stack> import` to save a plan and apply it only if it contains imports and no resource mutations. An already adopted stack needs only a plan.
- For an intentional change, review the Git diff and plan, then run `bash infra/run.sh <stack> apply`. The runner builds a fresh plan and applies that exact file. It rejects imports, deletes, replacements, forgotten resources, provider actions and incomplete plans. Every write ends with a no-change refresh check. A failed post-check can follow a successful write. Inspect state before retrying.

## GitHub Actions

[Infrastructure](../.github/workflows/infra.yml) validates changed files on PRs and main pushes without state access. Dispatch a production run from the latest main commit, choose the stack and operation, and review the commit and workflow before approving the `infra-production` environment. Only main is allowed. The designated reviewer may approve their own run. Admin bypass is disabled.

The identity uses [GitHub OIDC](https://learn.microsoft.com/en-us/azure/developer/github/connect-from-azure-openid-connect) and has Storage Blob Data Contributor on the state container and Reader on the shared Azure resource group. Every approved run could access every state in that container. Azure runs are plan-only. Access, backend, initial imports and Azure mutations stay local. The workflow never publishes a raw plan. Review a full plan locally before authorizing an apply.

For other stacks configure dedicated environment secrets named `INFRA_` plus each provider variable above. The workflow fails closed when credentials are missing. Never copy interactive CLI sessions into GitHub. No background job applies production changes on merge.

## Cloudflare

For routine checks, use `bash infra/run.sh cloudflare plan` with the existing Azure inventory. Scope Zone Read and DNS Read to `gredice.com`. Cloudflare's [Workers R2 Storage Read](https://developers.cloudflare.com/r2/api/tokens/#permission-groups) permission covers bucket configuration and also allows reading and listing objects across the account. Bucket item credentials alone cannot read the configuration. The read-only token cannot apply changes.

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

## Weather migration

[weather.tf](azure/weather.tf) keeps the proposed `WeatherHistory` table in a dedicated storage account with shared keys disabled. Before enabling it, confirm the region and account name, define application identity and table-scoped data access, and plan the data backfill and cutover independently. Terraform owns the account and table definition. Rows and the current PostgreSQL schema stay with the application.
