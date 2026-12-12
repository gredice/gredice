#!/usr/bin/env bash
# No provider credentials or state access required.
set -euo pipefail
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
terraform fmt -check -recursive infra
shellcheck infra/*.sh
node --test infra/*.test.mjs

for stack in access azure backend checkly cloudflare neon posthog vercel; do
    export TF_DATA_DIR="$work/$stack"
    terraform -chdir="infra/$stack" init -backend=false -input=false -lockfile=readonly
    terraform -chdir="infra/$stack" validate
done
