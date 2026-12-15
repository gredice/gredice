# Winter collection release

[Collection tracker](https://github.com/gredice/gredice/issues/6199) · [Collection notes](./winter-collection-2026.md) · [Model review](./winter-collection-2026-review.md) · 15 December 2026

**Status: published on 15 December 2026.** All 43 items are on sale under IDs 882–924, and the [announcement](https://www.gredice.com/novosti/sto-je-novo/2026-12-15-zimska-kolekcija-35-ukrasa-i-8-zivotinja) is live. The release owner approved the prices below. The [receipt](winter-release-2026/receipt.json) lists every ID, price and page.

An item is on sale only once its published catalogue row has a price. Deploying code alone never changes the shop.

## What was observed in production

- The public directory grew from 169 to 212 rows, and all 43 new rows match the source. All 43 detail pages return 200 with their cover and canonical URL, and the gallery shows each card with its link and price.
- The deployed Garden was opened with a simulated account on a desktop and a 390 × 844 screen. **Zima** holds the season slot, **Jesen** is under Dekoracija, and a fox was bought and placed for 500 sunflowers. Every write was intercepted, so no real account changed. There were no runtime errors.
- The next website deploy refreshed the gallery. The news list keeps its earlier copy until News is deployed, a news page is saved in the admin, or a day passes.
- The CMS history names Codex for the 43 items, because the import scripts record that name. Claude ran them.

## What the review changed

| Finding | Now |
| --- | --- |
| Animals, guests and snow footprints moved only in the local sandbox. A player who bought the fox would have got a statue. | They move in every player's garden and in visited public gardens. Covers, previews and captures stay still (`isStagedScene`). |
| The shop had no winter group outside the sandbox. | Seven groups under **Zima** (`hud/winterItemCollections.ts`). |
| No prices; the short and full descriptions were the same sentence. | A price and a full Croatian description for each item (`packages/js/src/winterCollection`). |
| The covers of the small animals filled about a quarter of the shop card. | Fox, owl, penguin, robin, stoat and woodpecker are rendered closer, at all four rotations. |
| There was no way to create or publish the catalogue rows. | Two commands, described below. |

## Rules to know

- **Season slot**: the shop tray has room for one season. **Zima** holds that slot from December to February and Jesen moves to **Dekoracija → Jesen**. Jesen returns to the tray in March, and Zima moves to Dekoracija.
- **Guests**: the robin, the roe deer and the owl visit only gardens that hold at least one winter piece. Other gardens do not change.
- **Footprints**: boots leave prints on lying snow and snow tiles in every garden, including those without winter pieces.
- **Stoat**: its coat turns white on 21 December, when the game's winter starts. Until then it is brown, although its cover is white.
- **Bird feeder**: it is not on sale, so no winter text mentions it.

## Prices

All 43 items together cost 5,675 sunflowers. The autumn decorations cost 25–120, existing pet houses 350–500 and the cow shelter 850.

| Sunflowers | Items |
| ---: | --- |
| 10 | Snježni rubnjak, Snježni rubnjak u zavoju, Jezerski led, Sanjkaška staza, Zavoj za sanjke, Padina za sanjke, Snježne stube, Ledene opeke, Snježna litica |
| 20 | Zimska vrtna vrata, Čarobni led |
| 35 | Hrpa gruda, Visibabe |
| 40 | Božićna pšenica |
| 45 | Božikovina u tegli |
| 50 | Ledena staza, Klizaljke na panju, Košara s mandarinama |
| 55 | Skije na stalku, Grm sa zimskim bobicama |
| 60 | Drvene sanjke, Snježni zec, Ledeni fenjer, Adventski vijenac |
| 70 | Okićena jela u tegli, Stalak s licitarima, Poštanski sandučić za pisma |
| 80 | Snježna utvrda, Zimsko klijalište, Ledeni labud, Drveni sob, Stol s vrućom čokoladom |
| 120 | Vrtna kolica s grančicama, Stablo s dupljom |
| 140 | Kućica s fritulama |
| 350 | Crvendać, Hermelin, Veliki djetlić |
| 500 | Lisica, Šumska sova, Srna, Pingvin |
| 850 | Sob |

## What was checked

- **Looks**: 46 of 46 captures of the seven winter gardens at dawn, day, dusk and night, in snowfall and at phone size.
- **Real app**: a production build of Garden with a simulated account. All seven gardens by day, at night and in snow without runtime errors. On a 390 × 844 screen a fox, an ice tile and a stall were bought and placed for 650 sunflowers, and all three showed in the 2D view. On a desktop screen the fox was bought and placed. No real account was used.
- **2D view**: all 43 pieces load at all four rotations (`apps/garden/tests/landing.spec.ts`).
- **Public gardens**: two winter gardens in the visitor view, live and as a still preview.
- **Speed**: 225 tiles of snow with all 43 pieces against 225 tiles of grass with 43 autumn pieces and older pets, in snowfall, with part of the garden in view. Both ran at the same frame rate on an Apple M4 Pro. These figures do not replace a run on a phone.

| Average per frame | Autumn | Winter |
| --- | ---: | ---: |
| Draw calls, desktop | 352 | 194 |
| Draw calls, phone size | 83 | 35 |
| Script time, desktop | 2.6 ms | 1.7 ms |
| Script time, phone size, CPU slowed four times | 4.9 ms | 3.4 ms |

Not checked: a physical phone, dropped on 15 December 2026.

One finding stays open and does not block: in snowfall a cloud's shadow darkens ice but not the lying snow beside it. It is older than the collection and shows with every snowy garden.

## Publishing

These steps were used for this release. Run the commands from `packages/storage`. Steps 2 and 4 write to production.

The environment needs `POSTGRES_URL` and the URLs and write tokens of both cache stores (`GREDICE_SILO_KV_REST_API_*` and `PLANTS_SILO_KV_REST_API_*`). While the [public read cache](infrastructure-cost-verification.md#activation-and-recovery) is on, the database refuses catalogue and CMS writes without them.

1. Merge and deploy Garden and WWW, so the models and the new covers are live.
2. Create the drafts. Without an argument the command prints the plan, and `--dry-run` compares it with the database.
   ```sh
   pnpm exec tsx --conditions=react-server scripts/upsertWinterCollectionDrafts.ts --apply-drafts
   ```
3. Check. This reads only: every draft must hold the reviewed values, and the model, the covers and the 2D views must be deployed with the bytes of this checkout.
   ```sh
   pnpm exec tsx --conditions=react-server scripts/publishWinterCollection.ts
   ```
4. Publish. The command repeats the check and publishes nothing if anything differs. A second run finishes an interrupted one.
   ```sh
   pnpm exec tsx --conditions=react-server scripts/publishWinterCollection.ts --publish
   ```
5. Compare the public directory with the source.
   ```sh
   pnpm exec tsx --conditions=react-server scripts/publishWinterCollection.ts --verify
   ```
6. Refresh the `block` pages on WWW, then open the gallery and a few detail pages. Saving any block in the admin refreshes them, and so does a WWW deploy. The refresh secrets are write-only in Vercel, so a local script cannot read them.
7. Publish the announcement below, then save it once in the admin to refresh the news list. In the [autumn announcement](https://www.gredice.com/novosti/sto-je-novo/2026-12-12-25-novih-ukrasa-za-jesenski-vrt) change "U vrtu otvori **Jesen**" to "U vrtu otvori **Dekoracija → Jesen**".

If an item is wrong after publication, stop its sale and keep its ID, its assets and the copies players own. Then refresh the directory, the gallery and the search.

## Announcement

> **Zimska kolekcija: 35 ukrasa i 8 životinja**
>
> Složi sanjkalište, zaledi jezero i pogledaj tko će ti ostaviti tragove u snijegu.
>
> U vrtu otvori **Zima** i odaberi među 43 nova predmeta. Od ledenih ploča složi klizalište, uz sanjkašku stazu postavi utvrdu i snježnog zeca, a na adventskom sajmu posluži fritule i vruću čokoladu.
>
> Stiglo je i osam životinja. Lisica skače u snijeg, pingvin se kliže na trbuhu, a sob njuška poklone. Svaka ima nekoliko navika, i većini ne treba kućica: ostavi im malo mjesta i prošetaj vrtom. U vrt sa zimskim ukrasima katkad svrate i gosti.
>
> Ukrasi stoje od 10 do 140 suncokreta, a životinje od 350 do 850. Svaki predmet kupuješ zasebno i možeš ga koristiti tijekom cijele godine. Sve cijene pronaći ćeš u [katalogu blokova](https://www.gredice.com/blokovi).
