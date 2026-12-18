# Public garden cost examples

[Issue #4788](https://github.com/gredice/gredice/issues/4788) · [Cjenik](https://www.gredice.com/cjenik)

- The starter quantities follow the 12 placements in
  [Staza za grickanje](../packages/game/src/hud/raisedBedOnboardingLayouts.ts).
  Check the selected variety IDs against the published store when revising the
  example. Count one cart item per planting on the same first bed. The
  [service rules](public-service-facts.md) cover setup, additional beds and
  seasonal watering. The example makes no spacing or yield claims.
- The June example is one order for an existing bed. It combines one
  [whole-bed](../packages/game/src/hud/raisedBed/RaisedBedOperationsTab.tsx)
  inspection and one weed removal. These quantities illustrate billing only.
- [The calculation](../apps/www/app/cjenik/pricingExamples.ts) checks directory
  prices and availability against the latest published CSV. The date comes
  from that publication in Zagreb time. The historical base price and its date
  stay separate. A missing or mismatched line suppresses the affected total.
  Run `pnpm --filter www test:pricing` when changing the plan or CSV contract.

## Before publishing a recorded season

Require a completed, reviewed, anonymized record for one bed. Verify the period,
crops, harvests, historical unit prices, discounts, included actions, delivery,
refunds and actual payments against the original records. Reconcile opening
sunflowers plus purchases, bonuses and adjustments less redeemed credits to
the closing balance. Separate cash paid for credit from cash paid directly for
services. Never add a top-up to the value of the services it financed.

Keep customer records and identifiers out of the public app and repository.
Publish only the approved summary. Check the harvest article and planting plans
are public and canonical before linking them.
