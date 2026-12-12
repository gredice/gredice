#!/usr/bin/env bash
# Run from the repository root. Never print raw plans, state or diagnostics in CI.
set -euo pipefail
umask 077
stack=${1:-}
operation=${2:-plan}
case "$stack" in access|azure|backend|checkly|cloudflare|neon|posthog|vercel) ;; *) echo "Unknown infrastructure stack" >&2; exit 2 ;; esac
case "$operation" in
    plan|import|apply) ;;
    drift) [[ "$stack" == vercel ]] || { echo "Redis drift requires vercel" >&2; exit 2; } ;;
    *) echo "Expected plan, import, apply or drift" >&2; exit 2 ;;
esac
if [[ -n ${GITHUB_ACTIONS:-} && ( "$stack" == access || "$stack" == backend || "$GITHUB_REF" != refs/heads/main ) ]]; then
    echo "Production runs require main. Backend changes require a local operator." >&2
    exit 2
fi

if [[ -n ${GITHUB_ACTIONS:-} ]]; then
    if [[ "$operation" == import || (("$stack" == azure || "$stack" == posthog || "$stack" == cloudflare) && "$operation" != plan) ]]; then
        echo "Imports and Azure, Cloudflare or PostHog changes require a local operator." >&2
        exit 2
    fi
    case "$stack" in
        checkly) : "${CHECKLY_API_KEY:?}" "${CHECKLY_ACCOUNT_ID:?}" ;;
        cloudflare) : "${CLOUDFLARE_API_TOKEN:?}" ;;
        neon) : "${NEON_API_KEY:?}" ;;
        posthog) : "${POSTHOG_API_KEY:?}" ;;
        vercel) : "${VERCEL_API_TOKEN:?}" ;;
    esac
fi

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export TF_DATA_DIR="$work/tf" TF_INPUT=0 TF_IN_AUTOMATION=true
unset TF_LOG TF_LOG_PATH TF_LOG_CORE TF_LOG_PROVIDER
tf() { terraform -chdir="infra/$stack" "$@"; }
diagnose() {
    echo "$1 failed for $stack" >&2
    if [[ -z ${CI:-} ]]; then cat "$work/log" >&2; fi
    exit 1
}

az storage blob download --auth-mode login --account-name gredicetfstate \
    --container-name tfstate --name "gredice/inventory/$stack.tfvars.json" \
    --file "$work/inputs.tfvars.json" --only-show-errors --no-progress -o none
if [[ "$stack" == vercel ]]; then
    node infra/redis-drift.mjs "$work/inputs.tfvars.json"
    if [[ "$operation" == drift ]]; then exit 0; fi
elif [[ "$stack" == cloudflare ]]; then
    node infra/cloudflare/r2-drift.mjs "$work/inputs.tfvars.json"
fi
tf init -no-color -lockfile=readonly >"$work/log" 2>&1 || diagnose init
tf validate -no-color >"$work/log" 2>&1 || diagnose validate
plan() {
    tf plan -no-color -lock-timeout=2m -var-file="$work/inputs.tfvars.json" "$@" >"$work/log" 2>&1
}
plan -out="$work/review.tfplan" || diagnose plan
tf show -json "$work/review.tfplan" >"$work/changes.json" 2>>"$work/log" || diagnose show
jq -r '
  [.resource_changes[] | select(.mode == "managed")] |
  group_by(.type)[] |
  "\(.[0].type)  \(length) tracked, \(map(select(.change.importing != null))|length) imports, \(map(select(.change.actions != ["no-op"]))|length) changes"
' "$work/changes.json"
if [[ "$operation" == plan ]]; then
    if [[ -z ${CI:-} ]]; then cat "$work/log"; fi
    exit 0
fi
if ! jq -e --arg operation "$operation" -f infra/plan-policy.jq "$work/changes.json" >/dev/null; then
    echo "Refusing an incomplete or disallowed $operation plan. Review locally." >&2
    exit 1
fi
tf apply -no-color -lock-timeout=2m "$work/review.tfplan" >"$work/log" 2>&1 || diagnose apply
plan -detailed-exitcode || diagnose "Post-apply no-change check"
echo "$stack verified. No changes after refresh."
