#!/usr/bin/env bash
# Compare Git objects without switching away from the reviewed checkout.
set -euo pipefail
stack=${1:?}
operation=${2:?}
[[ ${GITHUB_REF:?} == refs/heads/main && $(git rev-parse HEAD) == "${GITHUB_SHA:?}" ]] || {
    echo "Expected the reviewed main commit to be checked out." >&2
    exit 1
}

# Fetch only the tip and its trees. A changed-file API response can be truncated.
git -c credential.helper='!gh auth git-credential' fetch --no-tags --no-recurse-submodules \
    --depth=1 --filter=blob:none origin refs/heads/main
main=$(git rev-parse --verify 'FETCH_HEAD^{commit}')
if [[ "$main" == "$GITHUB_SHA" ]]; then exit 0; fi
paths=(.github/workflows/infra.yml infra/check-main.sh)
if [[ "$operation" == drift && "$stack" == vercel ]]; then
    paths+=(infra/redis-drift.mjs infra/redis-drift.test.mjs)
elif [[ "$operation" == plan ]]; then
    # Independent roots do not share modules. Include new shared files by default.
    paths+=(infra ':(exclude)infra/README.md')
    for root in access azure backend cloudflare neon posthog vercel; do
        if [[ "$root" != "$stack" ]]; then paths+=(":(exclude)infra/$root"); fi
    done
    if [[ "$stack" != vercel ]]; then paths+=(':(exclude)infra/redis-drift.mjs'); fi
else
    echo "Dispatch again from latest main." >&2
    exit 1
fi

if ! git diff --quiet --no-renames --ignore-submodules=none "$GITHUB_SHA" "$main" -- "${paths[@]}"; then
    echo "Cannot confirm unchanged $stack $operation inputs. Dispatch again from latest main." >&2
    exit 1
fi
echo "Inputs for $stack $operation match main at $main. Continuing on commit $GITHUB_SHA."
