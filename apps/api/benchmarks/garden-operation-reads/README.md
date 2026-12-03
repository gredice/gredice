# Garden operation summary benchmark

Run from the repository root with the workspace dependencies installed and
Docker or a local PostgreSQL test server available.

```sh
bash apps/api/benchmarks/garden-operation-reads/run.sh 45
```

The runner migrates a disposable PostgreSQL database through the storage test
harness. It seeds a 48-operation garden and an event-heavy 1,800-operation
garden with rescheduling, repeated completion, timestamp ties, nullable field
targets, and deleted operations. It compares ordered summaries from the public
scene reader with canonical TypeScript replay. It also checks account scope
and replay for valid and malformed admin corrections and legacy schedule dates.

Reported percentiles cover warm sequential reads in an alternating order. They
include the database query and summary projection.

## Hosted operation

The public scene function runs the compact query using its existing Postgres
connection pool. It starts canonical replay when the query fails or when the
history contains admin corrections or unsupported schedule dates.

Check the public scene's `garden-operations` Server-Timing metric. A description
of `SQL` identifies the compact query. `TypeScript` identifies canonical replay.
