#!/usr/bin/env bash
set -euo pipefail
if [[ "${CI_BUILD_ONLY:-false}" == "true" ]]; then
    pnpm build --filter="$CI_APP_NAME" --cache=local:rw
elif [[ -n "${CI_UNIT_SCRIPT:-}" ]]; then
    pnpm --dir "$CI_APP_PATH" run "$CI_UNIT_SCRIPT"
    if [[ -n "${CI_EXTRA_UNIT_SCRIPT:-}" ]]; then
        pnpm --dir "$CI_APP_PATH" run "$CI_EXTRA_UNIT_SCRIPT"
    fi
elif [[ -z "${TEST_ARGS:-}" && -z "${CI_RUN_SCRIPT:-}" ]]; then
    pnpm run test --filter="$CI_APP_NAME" --cache=local:rw
else
    if [[ "${CI_COMPONENT_ONLY:-false}" != "true" ]]; then
        pnpm build --filter="$CI_APP_NAME" --cache=local:rw
    fi
    if [[ -n "${CI_PREPARE_SCRIPT:-}" ]]; then
        pnpm --dir "$CI_APP_PATH" run "$CI_PREPARE_SCRIPT"
    fi
    set --
    if [[ -n "${TEST_ARGS:-}" ]]; then
        read -r -a shard_args <<< "$TEST_ARGS"
        set -- "${shard_args[@]}"
    fi
    pnpm --dir "$CI_APP_PATH" run "${CI_RUN_SCRIPT:-test:run}" "$@"
fi
