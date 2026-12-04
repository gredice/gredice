#!/bin/sh
set -eu

cd "$(dirname "$0")/.."

if [ "${VERCEL_ENV:-}" != preview ]; then
    exec pnpm install --frozen-lockfile
fi

workspace_modules=../../node_modules
preview_cache_marker="$workspace_modules/.gredice-news-preview-install"

# A new preview branch can inherit the full workspace install from production.
if [ -f "$workspace_modules/.modules.yaml" ] && [ ! -f "$preview_cache_marker" ]; then
    pnpm pm clean
fi

pnpm install --frozen-lockfile --filter 'news...' --filter gredice-monorepo
touch "$preview_cache_marker"
