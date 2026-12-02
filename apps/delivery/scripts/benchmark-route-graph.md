# Pickup-aware route search

The preflight and reroute callers use the native Go beam search when the
matrix has at least 12 stations and half its possible directed edges. The
ordinary TypeScript solver also scores only the states that survive Pareto
pruning. Delivery retains its TypeScript graph validation, provider calls,
itinerary replay, and response/error formatting. The Go worker receives
matrix metrics, window times, and integer indexes.

The native worker is opt-in at runtime. Set `GREDICE_DELIVERY_GO=1` and
`GREDICE_DELIVERY_GO_ORIGIN` to the trusted origin serving the
native handler and configure the same `GREDICE_DELIVERY_GO_SECRET` on both
sides. HTTP origins are limited to loopback. Hosted origins use HTTPS.

## Local measurement

Use the repository's Node.js and pnpm versions and Go 1.26 or newer. From
the root, build and start Delivery with the worker enabled.

```sh
export GREDICE_DELIVERY_GO=1
export GREDICE_DELIVERY_GO_ORIGIN=http://127.0.0.1:39141
export GREDICE_DELIVERY_GO_SECRET="$(openssl rand -hex 32)"
pnpm --filter delivery exec next build
pnpm --filter delivery exec next start --hostname 127.0.0.1 --port 39141
```

With the same environment in a second shell, run the local A/B search and
check the preflight and reroute planning paths with the existing Google
fixtures.

```sh
pnpm --filter delivery exec node --conditions=react-server --import tsx scripts/benchmark-route-graph.ts
GREDICE_DELIVERY_GO_SMOKE=1 pnpm --filter delivery exec node --conditions=react-server --import tsx --test lib/deliveryPickupRouting.node.spec.ts
```

Each recorded Go sample includes the Next.js HTTP crossing, result
validation, and fixed-order replay. Both variants use the same local
dense and sparse/windowed matrices. Google and database time are outside
these search measurements.

Median milliseconds across five warmed samples on a local production
build with Node.js 26.13.1 and Go 1.27.4.

| Stations | Dense TypeScript | Dense Go | Sparse/windowed TypeScript | Sparse/windowed Go |
| ---: | ---: | ---: | ---: | ---: |
| 8 | 0.65 | 1.46 | 0.29 | 1.05 |
| 12 | 34.38 | 11.54 | 14.25 | 5.60 |
| 16 | 173.05 | 51.71 | 147.59 | 39.99 |
| 20 | 449.80 | 131.60 | 422.72 | 116.05 |
| 27 | 1219.84 | 361.51 | 1404.58 | 423.02 |
| 28 | 1359.29 | 402.87 | 1607.69 | 474.66 |

The benchmark checks identical plans for both variants and matching
errors for infeasible graphs. The Google fixtures exercise both planning
callers against the built Go endpoint.

## Vercel Preview measurement

Enable the worker and set its bearer secret for the Preview deployment.
The adapter defaults to the current immutable Vercel deployment URL and
sends its current request's OIDC token when connecting to that same
deployment. A separately configured origin receives only the worker's
bearer credential.

Request `/api/internal/route-graph-benchmark` on the same deployment for
both `engine=typescript` and `engine=go`. Send the worker bearer and set
`nodes` to a fixture size from the table and `shape` to `dense` or
`sparse-windows`. The authenticated Preview route reports the elapsed
search time in `Server-Timing` and returns a SHA-256 digest of the complete
plan for parity checks. The Go arm returns `503` if the native worker is
unavailable, so a TypeScript fallback cannot be recorded as Go.
