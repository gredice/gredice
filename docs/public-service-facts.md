# Public service facts

[Issue #4784](https://github.com/gredice/gredice/issues/4784) · Checked against
`bb5b89d86` and public records on 2026-12-17. Dates below indicate when the
rules were observed in force. Original policy start dates are unknown.
The page changes shipped in [PR #6341](https://github.com/gredice/gredice/pull/6341).

| Effective as observed | Rule | Owner and source | Public surfaces |
| --- | --- | --- | --- |
| 2026-12-17 | A geocoded Croatian address must be within 100 km by road from Gredice HQ. Delivery within the City of Zagreb, including its boundary, is free. Outside the city the entire route costs €0.20/km. Even a 5 km trip outside Zagreb is chargeable. | Delivery · [address check](../apps/delivery/lib/publicDeliveryQuote.ts) and [quote](../packages/js/src/delivery/deliveryAvailability.ts). Ignore the old directory free radius. | Updated `/dostava`, `/cjenik` and the current export calculation. Checked the Zagreb landing page and articles below. |
| 2026-12-17 | Pickup is free at Gredice HQ, Ulica Julija Knifera 3, Zagreb. Choose a matching available slot. Delivery is booked at least 48 hours ahead in two-hour slots. | Delivery operations · [public pickup locations](https://api.gredice.com/api/delivery/pickup-locations?limit=100), `/api/delivery/slots` and `DeliveryStep.tsx`. | Updated `/dostava` and `/cjenik`. |
| 2026-12-17 | The standard unit is one ordered planting (`sadnja`). Multiply by the ordered quantity. Use the variety price when specified, otherwise the parent plant price. Field density does not multiply the charge. Individual discounts are separate. | Checkout · `RaisedBedPlantPicker.tsx`, [cart](../apps/api/lib/checkout/cartInfo.ts), `advancedSowingPlan.ts` and `stripeCheckoutSnapshot.ts`. The stored field is still `perPlant`. | Updated homepage HTML and Markdown, `/sjetva`, `/biljke`, plant and variety details, schema, `/cjenik`, FAQ and [price export](anchor-prices.md). |
| 2026-12-17 | A public planting offer needs a finite price of at least €0.01. Missing or invalid price disables ordering and omits the offer. A priced unavailable item may retain an out-of-stock offer. | Web and catalogue · [pricing](../packages/js/src/pricing/index.ts), `plantSowingOfferData.ts` and `publicPriceCatalogRepo.ts`. | Updated cards, starting prices, order links, price history display, JSON-LD and export. |
| 2026-12-17 | The customer selects plants, orders care and harvest, and arranges pickup or delivery. Reminders do not place orders. The partner OPG carries out field work. Extra actions are priced separately. Harvest dates depend on growing conditions. | Garden operations · basket and operation pricing, partner workflow and scheduling. | Updated homepage, `/sjetva`, `/podignuta-gredica`, `/cesta-pitanja`, `/o-nama` and trace pages. |
| 2026-12-17 | First recorded sowing per bed and season schedules three waterings every other day in March–May and September–November, five daily in June–August and none in December–February. Later sowings do not extend the grant. Existing matching dates are skipped. | Automations · [modules](../packages/storage/src/automations/modules.ts) and [seasonal offers](../packages/storage/src/repositories/seasonalOffersRepo.ts). | Updated `/sjetva` and its examples. |
| 2026-12-17 | A 2 × 1 m bed has 18 planning fields. Each 30 × 30 cm field shows an estimate. Mature plants can require different spacing along and between rows, with room for edges and paths. | Directory and OPG · `seedingDistance` and [field calculation](../packages/js/src/plants/fieldCalculations.ts). | Updated archive, plant and variety pages and raised-bed guidance. |

## Directory and grower review

The following observations describe the published directory on 2026-12-17.
The calculation squares the number of whole intervals in 30 cm, with a
minimum of one. These counts are planning estimates. The OPG still needs
to confirm cultivation guidance for each crop.

| Crop | App interval | Estimated plants per field | Published guidance to check with the grower |
| --- | ---: | ---: | --- |
| [Rajčica](https://www.gredice.com/biljke/rajcica) | 30 cm | 1 | 45–60 cm in the row and 60–90 cm between rows. Check support and variety. |
| [Salata](https://www.gredice.com/biljke/salata) | 15 cm | 4 | Transplants at 20–30 cm in the row and 30–40 cm between rows. Check head size. |
| [Špinat](https://www.gredice.com/biljke/spinat) | 10 cm | 9 | Thinning is described. Confirm final spacing and harvest stage. |
| [Matovilac](https://www.gredice.com/biljke/matovilac) | 7.5 cm | 16 | Confirm mature spacing for the sowing method. |
| [Češnjak](https://www.gredice.com/biljke/cesnjak) | 15 cm | 4 | 15 cm in the row and 30 cm between rows. Confirm the bed layout. |

- [ ] Record grower, date, cultivar, sowing or transplant method, thinning,
  in-row and between-row distances, and allowances for paths and bed edges.
- [ ] Use [#4784](https://github.com/gredice/gredice/issues/4784) for the same five crops’ seasonal windows, protected and outdoor conditions, care, harvest stages and exceptions. Confirm the reference event for any day count. Follow the [calendar review and evidence steps](regional-sowing-calendar.md#publishing-evidence).
- [ ] Record approved guidance as a new directory revision with author, date
  and evidence. Keep the existing revision history. Recheck the public plant
  and variety pages without JavaScript before signing off.

## Publication and operations checks

- The [Zagreb page](https://www.gredice.com/dostava-povrca-zagreb),
  [delivery guide](https://www.gredice.com/novosti/dostava-povrca-u-zagrebu-kako-funkcioniraju-gredice)
  and [cost article](https://www.gredice.com/novosti/koliko-kosta-dostava-povrca-u-zagrebu)
  agreed on the city tariff and distance limit. The cost article refers to
  the nearest location. Recheck that wording before adding a second hub.
- On 2026-12-17, the three test locations (IDs 3–5) and six unused
  archived delivery slots were removed. The public pickup API and database
  both confirmed that Gredice HQ (ID 2) is the only remaining location.
- Verified the public price list (snapshot 88979) uses `sadnja` for all 49
  planting rows. Existing price list snapshots are unchanged.
- On 2026-12-18, published CMS FAQ 817 (`sowing-price-unit`, revision 7).
  Both the public API and the FAQ page match the [shared answer](../packages/js/src/pricing/index.ts).
