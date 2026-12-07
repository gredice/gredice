# Delivery route graph benchmark

Run this from the repository root with the workspace Node.js and pnpm versions.

```sh
pnpm --filter delivery exec node --import tsx scripts/benchmark-route-graph.ts
```

Pass node counts from 4 to 28 to select fixtures. The script runs both a dense matrix and a sparse matrix with time windows. It checks that repeated calls produce the same plan and reports median and p95 search times. The benchmark uses generated routes and runs entirely locally.

[Previous hosted Go crossover benchmark](https://github.com/gredice/gredice/blob/fa834841d308a16f30bc63ea824a8220b04a195e/apps/delivery/scripts/benchmark-route-graph.md)
