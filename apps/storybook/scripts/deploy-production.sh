#!/usr/bin/env bash
set -euo pipefail

if [[ "$GITHUB_REPOSITORY" != gredice/gredice || "$GITHUB_REF" != refs/heads/main ]]; then
    echo 'Storybook production releases must run on gredice/gredice main.' >&2
    exit 1
fi
case "$GITHUB_EVENT_NAME" in push|workflow_dispatch) ;; *) exit 1 ;; esac
case "$STORYBOOK_VERCEL_DEPLOY_MODE" in stage|promote) ;; *) exit 1 ;; esac
: "${VERCEL_TOKEN:?Set the storybook-production environment secret STORYBOOK_VERCEL_TOKEN.}"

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
    if [[ "$head" != "$GITHUB_SHA" ]]; then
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

test -s "$static/index.html"
test -s "$static/iframe.html"
jq -e '.entries | type == "object" and length > 0' "$static/index.json" >/dev/null
printf '{"version":3}\n' > "$output/config.json"

verify_main
live_before=$(inspect_deployment "$domain" | jq -er .id)
deployment_url=$("$vercel" deploy --cwd "$deploy_root" --scope gredice --yes \
    --prebuilt --prod --skip-domain --archive=tgz --meta "storybookCommit=$GITHUB_SHA")
if [[ ! "$deployment_url" =~ ^https://[a-z0-9][a-z0-9-]*\.vercel\.app$ ]]; then
    echo 'Vercel did not return a deployment URL.' >&2
    exit 1
fi

deployment_id=$(inspect_deployment "${deployment_url#https://}" |
    jq -er --arg sha "$GITHUB_SHA" 'select(.meta.storybookCommit == $sha and .aliasAssigned == false) | .id')

# Compare the staged files with the downloaded artifact before touching live aliases.
for path in index.html iframe.html index.json; do
    route="/$path"
    if [[ "$path" == index.html ]]; then route=/; fi
    "$vercel" curl "$deployment_url$route" --scope gredice -- \
        --fail --silent --show-error --max-time 30 --output "$RUNNER_TEMP/storybook-staged-response"
    cmp "$static/$path" "$RUNNER_TEMP/storybook-staged-response"
done
echo "Verified staged Storybook for $GITHUB_SHA at $deployment_url"

if [[ "$STORYBOOK_VERCEL_DEPLOY_MODE" == stage ]]; then
    exit 0
fi

verify_main
if [[ "$(inspect_deployment "$domain" | jq -er .id)" != "$live_before" ]]; then
    echo 'Storybook production changed while staging. Leaving its current deployment active.' >&2
    exit 1
fi
"$vercel" promote "$deployment_id" --cwd "$deploy_root" --scope gredice --yes

for _ in {1..10}; do
    if [[ "$(inspect_deployment "$domain" | jq -er .id)" == "$deployment_id" ]] &&
        curl --fail --silent --show-error --max-time 15 \
            --output "$RUNNER_TEMP/storybook-production-response" "https://$domain/index.json?$GITHUB_SHA" &&
        cmp -s "$static/index.json" "$RUNNER_TEMP/storybook-production-response"; then
        echo "Storybook $GITHUB_SHA is live at https://$domain"
        exit 0
    fi
    sleep 3
done
echo 'Storybook promotion could not be verified on the live domain.' >&2
exit 1
