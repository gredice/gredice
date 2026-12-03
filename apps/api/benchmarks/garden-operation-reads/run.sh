#!/usr/bin/env bash
set -euo pipefail

benchmark_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$(cd "$benchmark_dir/../../../.." && pwd)"
storage_dir="$repo_root/packages/storage"
benchmark_tmp="$(mktemp -d "${TMPDIR:-/tmp}/gredice-garden-operation-bench.XXXXXX")"
export GREDICE_STORAGE_TEST_ENV_FILE="$benchmark_tmp/postgres.env"
export TZ=UTC
unset POSTGRES_URL TEST_POSTGRES_URL TEST_ENV GREDICE_TEST_DB_PROVIDER
unset GREDICE_TEST_DB_CONTAINER GREDICE_TEST_DB_NAME GREDICE_TEST_DB_PGLITE_DIR
unset GREDICE_TEST_DB_RUN_MARKER GREDICE_TEST_DB_RUN_TOKEN GREDICE_TEST_DB_ADMIN_URL
unset VERCEL_ENV VERCEL_URL GREDICE_GARDEN_OPERATIONS_GO_ORIGIN
unset GREDICE_GARDEN_OPERATIONS_GO_SECRET

cleanup() {
    local status=$?
    trap - EXIT INT TERM
    if [[ -f "$GREDICE_STORAGE_TEST_ENV_FILE" ]]; then
        (cd "$storage_dir" && bash ./tests/stopTestDb.sh) || true
    fi
    rm -rf "$benchmark_tmp"
    exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# The storage harness can use an existing local database server, but this
# benchmark only writes to a new disposable database on the local machine.
if [[ -n "${GREDICE_STORAGE_TEST_DB_ADMIN_URL:-}" ]]; then
    node --input-type=module -e '
        const url = new URL(process.env.GREDICE_STORAGE_TEST_DB_ADMIN_URL);
        if (!new Set(["127.0.0.1", "localhost", "[::1]"]).has(url.hostname)) {
            throw new Error("The benchmark database server must be local.");
        }
    '
fi

cd "$repo_root"
go -C apps/api build -o "$benchmark_tmp/read-garden-operations" ./benchmarks/garden-operation-reads
(cd "$storage_dir" && bash ./tests/startTestDb.sh) | sed '/^[[:space:]]*POSTGRES_URL=/d'
if grep -qx 'GREDICE_TEST_DB_PROVIDER=pglite' "$GREDICE_STORAGE_TEST_ENV_FILE"; then
    echo 'A local PostgreSQL server or Docker is required for the native Go read.' >&2
    exit 1
fi
bash "$storage_dir/tests/migrateTestDb.sh"
pnpm --filter api exec node --import tsx --conditions=react-server \
    --env-file="$GREDICE_STORAGE_TEST_ENV_FILE" \
    ./benchmarks/garden-operation-reads/compare.mts "$benchmark_tmp/read-garden-operations" "$@"
