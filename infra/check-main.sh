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
if [[ "$operation" != plan ]]; then
    echo "Only plans can run after main advances. Dispatch again from latest main." >&2
    exit 1
fi

# Independent roots do not share modules. Include new shared files by default.
paths=(.github/workflows/infra.yml infra ':(exclude)infra/README.md')
for root in access azure backend cloudflare neon posthog vercel; do
    if [[ "$root" != "$stack" ]]; then paths+=(":(exclude)infra/$root"); fi
done
if [[ "$stack" != vercel ]]; then paths+=(':(exclude)infra/redis-drift.mjs'); fi

if ! git diff --quiet --no-renames --ignore-submodules=none "$GITHUB_SHA" "$main" -- "${paths[@]}"; then
    echo "Cannot confirm unchanged $stack plan inputs. Dispatch again from latest main." >&2
    exit 1
fi
echo "Plan inputs for $stack match main at $main. Continuing on reviewed commit $GITHUB_SHA."
