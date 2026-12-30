#!/usr/bin/env bash
set -euo pipefail

if [[ "$GITHUB_EVENT_NAME" != workflow_run || "$GITHUB_REPOSITORY" != gredice/gredice ||
      "$GITHUB_REF" != refs/heads/main || ! "$STORYBOOK_COMMIT_SHA" =~ ^[0-9a-f]{40}$ ]] ||
    ! jq -e --arg sha "$STORYBOOK_COMMIT_SHA" '
        .workflow_run as $run |
        .action == "completed" and $run.name == "CI" and
        $run.repository.full_name == "gredice/gredice" and
        $run.head_repository.full_name == "gredice/gredice" and
        $run.head_branch == "main" and $run.head_sha == $sha and
        $run.conclusion == "success" and ($run.event == "push" or $run.event == "workflow_dispatch")
    ' "$GITHUB_EVENT_PATH" >/dev/null || [[ "$(git rev-parse HEAD)" != "$STORYBOOK_COMMIT_SHA" ]]; then
    echo 'Storybook production releases require successful CI from gredice/gredice main.' >&2
    exit 1
fi
case "$STORYBOOK_VERCEL_DEPLOY_MODE" in stage|promote) ;; *) exit 1 ;; esac
: "${VERCEL_TOKEN:?Authenticate the Vercel CLI with the Storybook OIDC policy.}"

export VERCEL_ORG_ID=team_QBex7AXLs3YNeyYGdMEPim4S
export VERCEL_PROJECT_ID=prj_Z9VX45uRUVslMgiBOV1tJFEkFuY2
vercel="$RUNNER_TEMP/vercel-cli/node_modules/.bin/vercel"
deploy_root="$RUNNER_TEMP/storybook-deploy"
output="$deploy_root/.vercel/output"
static="$output/static"
domain=storybook.dev.gredice.com

verify_main() {
    local head
    head=$(gh api "repos/$GITHUB_REPOSITORY/git/ref/heads/main" --jq '.object.sha')
    if [[ "$head" != "$STORYBOOK_COMMIT_SHA" ]]; then
        echo 'A newer commit is on main. Leaving Storybook production unchanged.' >&2
        exit 1
    fi
}

inspect_deployment() {
    "$vercel" api "/v13/deployments/$1?teamId=$VERCEL_ORG_ID" \
        --method GET --raw --non-interactive --scope gredice |
        jq -e --arg project "$VERCEL_PROJECT_ID" --arg team "$VERCEL_ORG_ID" \
            'select(.ownerId == $team and .projectId == $project and
                    .target == "production" and .readyState == "READY")'
}

verify_staged_deployment() {
    local deployment_id=$1 deployment_host=$2 attempt
    for attempt in {1..5}; do
        if inspect_deployment "$deployment_id" 2>/dev/null |
            jq -e --arg sha "$STORYBOOK_COMMIT_SHA" --arg id "$deployment_id" \
                --arg host "$deployment_host" '
                .id == $id and .meta.storybookCommit == $sha and .readySubstate == "STAGED" and
                ((.url // "") | ltrimstr("https://")) == $host
            ' >/dev/null 2>&1; then
            return 0
        fi
        if (( attempt < 5 )); then sleep 2; fi
    done
    echo 'Vercel did not confirm a ready, staged Storybook production deployment with the expected commit and URL.' >&2
    return 1
}

test -s "$static/index.html"
test -s "$static/iframe.html"
jq -e '.entries | type == "object" and length > 0' "$static/index.json" >/dev/null
# Prebuilt deployments skip vercel.json and function discovery.
jq '{version: 3, routes}' apps/storybook/vercel.json > "$output/config.json"
handler="$output/functions/api/bad-request.func"
mkdir -p "$handler"
cp apps/storybook/api/bad-request.mjs "$handler/index.mjs"
printf '{"runtime":"nodejs26.x","handler":"index.mjs","launcherType":"Nodejs"}\n' > "$handler/.vc-config.json"
# The CLI checks the project's configured Root Directory even for prebuilt output.
mkdir -p "$deploy_root/apps/storybook"

verify_main
live=$(inspect_deployment "$domain")
live_before=$(jq -er .id <<< "$live")
if [[ "$STORYBOOK_VERCEL_DEPLOY_MODE" == promote ]] &&
    jq -e '.workflow_run.event == "push"' "$GITHUB_EVENT_PATH" >/dev/null &&
    live_commit=$(jq -er 'select(.readySubstate == "PROMOTED") | .meta.storybookCommit | strings' <<< "$live") &&
    node scripts/vercel-ignore-build.mjs storybook "$live_commit" "$STORYBOOK_COMMIT_SHA" &&
    [[ "$(inspect_deployment "$domain" | jq -er .id)" == "$live_before" ]]; then
    verify_main
    echo "Live Storybook already includes all publishable changes through $STORYBOOK_COMMIT_SHA."
    exit 0
fi
if ! deployment=$("$vercel" deploy --cwd "$deploy_root" --scope gredice --yes --json --non-interactive \
    --prebuilt --prod --skip-domain --archive=tgz --meta "storybookCommit=$STORYBOOK_COMMIT_SHA"); then
    echo 'Vercel CLI could not upload the prebuilt Storybook deployment.' >&2
    exit 1
fi
if ! deployment_details=$(jq -er '(.deployment // .) | [.id, .url] | @tsv' <<< "$deployment" 2>/dev/null); then
    echo 'Vercel CLI did not return a readable Storybook deployment summary.' >&2
    exit 1
fi
IFS=$'\t' read -r deployment_id deployment_url <<< "$deployment_details"
deployment_host=${deployment_url#https://}
if [[ ! "$deployment_id" =~ ^dpl_[a-zA-Z0-9]+$ ||
      ! "$deployment_host" =~ ^[a-z0-9][a-z0-9-]*\.vercel\.app$ ]]; then
    echo 'Vercel did not return a valid staged production deployment.' >&2
    exit 1
fi
deployment_url="https://$deployment_host"

verify_staged_deployment "$deployment_id" "$deployment_host"

: "${ACTIONS_ID_TOKEN_REQUEST_URL:?Enable GitHub OIDC for the Storybook production job.}"
: "${ACTIONS_ID_TOKEN_REQUEST_TOKEN:?Enable GitHub OIDC for the Storybook production job.}"
if ! verification_token=$(
    printf 'Authorization: Bearer %s\n' "$ACTIONS_ID_TOKEN_REQUEST_TOKEN" |
        curl --disable --proto '=https' --fail --silent --show-error --max-time 15 \
            --header @- --get --data-urlencode 'audience=urn:gredice:storybook:deployment-verification' \
            --url "$ACTIONS_ID_TOKEN_REQUEST_URL" |
        jq -er '.value | strings' 2>/dev/null
) || [[ ! "$verification_token" =~ ^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$ ]]; then
    echo 'Could not obtain a GitHub OIDC token for staged Storybook verification.' >&2
    exit 1
fi
printf '::add-mask::%s\n' "$verification_token"

# Compare the staged files with the downloaded artifact before touching live aliases.
staged_response="$RUNNER_TEMP/storybook-staged-response"
for path in index.html iframe.html index.json; do
    route="/$path"
    if [[ "$path" == index.html ]]; then route=/; fi
    if ! http_status=$(
        printf 'x-vercel-trusted-oidc-idp-token: %s\n' "$verification_token" |
            curl --disable --proto '=https' --fail --silent --show-error --max-time 30 \
                --max-redirs 0 --header @- --output "$staged_response" \
                --write-out '%{http_code}' --url "$deployment_url$route"
    ) || [[ "$http_status" != 200 ]]; then
        echo "Could not read staged Storybook route $route (HTTP ${http_status:-unavailable})." >&2
        exit 1
    fi
    cmp "$static/$path" "$staged_response"
done
if ! http_status=$(
    printf 'x-vercel-trusted-oidc-idp-token: %s\n' "$verification_token" |
        curl --disable --proto '=https' --silent --show-error --max-time 30 --path-as-is \
            --max-redirs 0 --header @- --output "$staged_response" \
            --write-out '%{http_code}' --url "$deployment_url/index.html%5C"
) || [[ "$http_status" != 400 ]] || ! printf 'Bad Request' | cmp -s - "$staged_response"; then
    echo 'Staged Storybook did not reject a malformed pathname.' >&2
    exit 1
fi
unset verification_token
if [[ "$STORYBOOK_VERCEL_DEPLOY_MODE" == promote ]]; then
    verify_main
fi
live_after=$(inspect_deployment "$domain" | jq -er .id)
if [[ "$live_after" == "$deployment_id" ]]; then
    echo 'Storybook production already points to the staged deployment.' >&2
    exit 1
fi
echo "Verified staged Storybook for $STORYBOOK_COMMIT_SHA at $deployment_url"

if [[ "$STORYBOOK_VERCEL_DEPLOY_MODE" == stage ]]; then
    exit 0
fi

if [[ "$live_after" != "$live_before" ]]; then
    echo 'Storybook production changed while staging. Leaving its current deployment active.' >&2
    exit 1
fi
"$vercel" promote "$deployment_id" --cwd "$deploy_root" --scope gredice --yes

for _ in {1..10}; do
    if [[ "$(inspect_deployment "$domain" | jq -er .id)" == "$deployment_id" ]] &&
        curl --fail --silent --show-error --max-time 15 \
            --output "$RUNNER_TEMP/storybook-production-response" "https://$domain/index.json?$STORYBOOK_COMMIT_SHA" &&
        cmp -s "$static/index.json" "$RUNNER_TEMP/storybook-production-response"; then
        echo "Storybook $STORYBOOK_COMMIT_SHA is live at https://$domain"
        exit 0
    fi
    sleep 3
done
echo 'Storybook promotion could not be verified on the live domain.' >&2
exit 1
