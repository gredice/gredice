# Winter garden review

[Collection tracker](https://github.com/gredice/gredice/issues/6199) · 13 December 2026

All 46 ideas are built and reviewed, and the 43 pieces have been on sale since 15 December 2026. The [release notes](winter-release-2026.md) list the prices and the production checks. The collection covers 25 decorations, seven building or habitat blocks, eight animals and six gameplay features. The curved border and the bend and ramp for the sled run bring the model count to 43. Rewards and saved player gardens are unchanged.

## Try a garden

In the Garden app open **Debug → Zimski vrtovi** (`/debug/winter`) or **Debug → Zaleđeno jezero**. Each card opens the game editor. Use **Prošetaj vrtom** to walk, the weather and clock controls to change conditions, and **Dekoracija → Zima** to add pieces.

**Zimski modeli** (`/debug/winter/models`) lets you filter and rotate the 43 models. Open a card to try that orientation in its own editable plot. For example, `/debug/winter/models/WinterPenguin?rotation=1` starts the penguin on ice with a quarter turn.

Edits stay in the current browser. Each garden and each model orientation has a separate save. **Vrati zadano** resets just the open plot. The garden selector includes **Moj vrt** for the original sandbox. Older links using `/debug/sandbox?winter=lake` share the corresponding garden's save.

| Garden | Route | What to try |
| --- | --- | --- |
| Zaleđeno jezero | `/debug/winter/lake` | Skate across the five-tile ice run at dusk. Remove a tile, watch the penguin replan and restore the shoreline. |
| Snježne igre | `/debug/winter/snow` | Rotate the curved snowbank and reconnect both ends. Walk around the hare, fort and sled. |
| Zimski ulaz | `/debug/winter/doorstep` | Walk the stepping stones, open the gate and check the lantern at dusk. Swap the wheat on the table for snowdrops. |
| Sanjkalište i jezero | `/debug/winter/slope` | Climb the stairs and follow the runner grooves downhill. Break the pond, then watch the penguin choose a shorter slide. |
| Šumski gosti | `/debug/winter/woodland` | Change **Doba dana**. Look for a roe deer at dawn, a robin on the feeder by day and an owl at the hollow after dusk. Follow the fox: it sniffs along the edge, pounces into the snow and naps in a corner. |
| Adventski sajam | `/debug/winter/market` | Move the gift and watch the reindeer come to nudge it. Walk up to the reindeer for a bow. Check the glow around the Advent wreath and lantern at night. |
| Životinje u šumarku | `/debug/winter/grove` | Five animals share this garden. Watch the stoat dance and tunnel, the roe deer spring and browse at the pines, and the owl open one eye when the woodpecker drums on its tree. Rotate the two-cell wheelbarrow into a free space. |

The gardens start on the winter solstice. The woodland opens at dawn, the lake and market at dusk, the entrance at night and the remaining gardens at noon. Open `/debug/winter/grove?date=2026-07-01` to see the same stoat with its warm-season coat. Fixed snapshots and reduced motion keep posed animals still. Use an animated garden for movement review.

## What the animals do

Every animal works through its own list in a shuffled order and walks or flies somewhere else between two of them. It roams up to eight tiles from where it was placed. Route reservations keep two animals on foot from meeting or shutting each other in.

| Animal | On its own | With the player |
| --- | --- | --- |
| Fox | Pounces head first into the snow, sniffs along the edge of the garden, sits with a tilted head, naps in a corner and stretches when it wakes | Sits down and tilts its head |
| Roe deer | Grazes, browses at a pine, listens with a raised foreleg, springs on stiff legs, lies down to chew | Bounds away, then looks back |
| Reindeer | Scrapes the snow away and eats, nudges a gift, shakes its head, rears up, lies down | Bows |
| Stoat | Stands bolt upright, dances in a ring, peeks over a log or snowbank, tunnels through the snow and pops out elsewhere | Dives into the snow |
| Penguin | Slides on its belly, spins on the ice, flaps, preens, trips and paddles | Waddles over and waves |
| Robin | Pecks, sings, fluffs up, hops in a ring; only short naps at night | Follows the gardener and pecks close by |
| Owl | At night it hunts, bobs its head, stretches each wing, hoots and preens. By day it sleeps in a hollow tree, its house | Opens one eye |
| Woodpecker | Climbs and drums on a trunk, listens for an answer, preens, pecks on the ground. At night it sleeps on a trunk | Flies off |

Some acts need a place: a pounce and a tunnel need snow, a slide and a spin need ice, and nudging, browsing and drumming need a gift, a pine or a trunk. An animal skips what its garden cannot offer. The debug panel lists the animals with a button for each act.

`entities/winterRoutine.ts` holds the lists, `winterGroundRoam.ts` and `winterBirdRoam.ts` decide where and when, and `winterActPoses.ts` poses the joints. `playwright.winter-behaviours.config.ts` captures every act at six moments.

## Gameplay outcomes

| Issue | Behaviour |
| --- | --- |
| [#6243](https://github.com/gredice/gredice/issues/6243) | Avatar boots and fox paws leave temporary oriented prints on supported snow. Lifting a supporting tile removes the marks. A single instanced batch holds 64 prints, or 20 on low and constrained tiers. |
| [#6244](https://github.com/gredice/gredice/issues/6244) | Adjacent lake and magical ice at the same height share a shoreline. Gaps, islands, diagonals and other elevations retain exposed edges. Ordinary water stays separate. |
| [#6245](https://github.com/gredice/gredice/issues/6245) | In a garden with a winter piece, one automatic visitor can use a clear approach to pines at dawn, a feeder or holly by day, or a hollow tree at night. Fences extend visits. Placed animals roam by themselves (see the table above). Ground routes use supported level cells. |
| [#6246](https://github.com/gredice/gredice/issues/6246) | The stoat alone changes coat with the calendar, preserving its eyes and black tail tip. Local snowfall has no effect on the coat. |
| [#6247](https://github.com/gredice/gredice/issues/6247) | Release movement on ice to coast. Crouch to brake. Reduced motion restores ordinary traction. The penguin slides along the longest clear straight stretch of level ice near it and replans after edits. It can start on snow beside two consecutive ice tiles. |
| [#6248](https://github.com/gredice/gredice/issues/6248) | A print lasts up to 22 seconds in clear weather and five seconds under sustained full snowfall. Magic and garden snowfall use the stronger local rate. Permanent runner grooves stay visible. |

## Model costs and previews

Open a model name for its cover. The same basename identifies the editable Blender file in `assets/game-assets`, the exported GLB in `apps/garden/public/assets/models` and the top-down camera views in `apps/garden/public/assets/blocks/top-down`. The in-game picker shows the isometric covers, as it does for every other item.

The 43 lazy GLBs total **2,887,408 bytes** and **108,844 triangles** across 177 meshes. The largest model by triangle count is the fritule stall at 5,156. Each prop has one mesh per finish it uses (`_Model` satin, `_Gloss`, `_Wet`, `_Matte`), so a prop draws once per finish. The snow borders carry four end variants and draw one (502 triangles), picked by their neighbours. The counts are from the Blender 5.3 exports of 14 December 2026, after the open-items round. On 16 December 2026 six pieces lost their bases and were exported again: the snowdrops grow straight from the lawn (rebuilt with the meadow blades of `autumn_props.py`, so they need no swap for `enableGardenPlantDetails`), the berry shrub and the swan rest on the ground, and the posts of the ski rack, licitar stand and postbox go into it. Later that day the model review touched up more pieces and rebuilt the berry shrub as seven bare stems that fork into twigs, with clusters of orange berries and small snow tufts in the forks (`assets/scripts/redesign_round2.py`). The table and totals follow those exports. The counts below are per file. Runtime instances, hidden pieces, repeated cliff edges, shared materials and shadow passes change the actual frame cost. Magical ice shares its glow material and adds no point lights. The four Advent candles share one light.

| Issue | Item | Preview | Triangles | Meshes | Materials | GLB KiB |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| [#6201](https://github.com/gredice/gredice/issues/6201) | Drvene sanjke | [WinterSled](../apps/www/public/assets/blocks/WinterSled.webp) | 2112 | 3 | 3 | 53.7 |
| [#6202](https://github.com/gredice/gredice/issues/6202) | Snježni zec | [WinterSnowHare](../apps/www/public/assets/blocks/WinterSnowHare.webp) | 4084 | 1 | 1 | 98.2 |
| [#6203](https://github.com/gredice/gredice/issues/6203) | Snježna utvrda | [WinterSnowFort](../apps/www/public/assets/blocks/WinterSnowFort.webp) | 3804 | 1 | 1 | 92.2 |
| [#6205](https://github.com/gredice/gredice/issues/6205) | Skije na stalku | [WinterSkis](../apps/www/public/assets/blocks/WinterSkis.webp) | 1828 | 2 | 2 | 46.1 |
| [#6206](https://github.com/gredice/gredice/issues/6206) | Hrpa gruda | [WinterSnowballs](../apps/www/public/assets/blocks/WinterSnowballs.webp) | 2112 | 2 | 2 | 52.2 |
| [#6207](https://github.com/gredice/gredice/issues/6207) | Božikovina u tegli | [WinterHollyPot](../apps/www/public/assets/blocks/WinterHollyPot.webp) | 3244 | 2 | 2 | 79.3 |
| [#6208](https://github.com/gredice/gredice/issues/6208) | Visibabe | [WinterSnowdrops](../apps/www/public/assets/blocks/WinterSnowdrops.webp) | 2904 | 1 | 1 | 83.4 |
| [#6209](https://github.com/gredice/gredice/issues/6209) | Zimsko klijalište | [WinterColdFrame](../apps/www/public/assets/blocks/WinterColdFrame.webp) | 2924 | 3 | 3 | 74.0 |
| [#6210](https://github.com/gredice/gredice/issues/6210) | Grm sa zimskim bobicama | [WinterBerryShrub](../apps/www/public/assets/blocks/WinterBerryShrub.webp) | 4283 | 2 | 2 | 111.6 |
| [#6211](https://github.com/gredice/gredice/issues/6211) | Vrtna kolica s grančicama | [WinterWheelbarrow](../apps/www/public/assets/blocks/WinterWheelbarrow.webp) | 4588 | 2 | 2 | 112.6 |
| [#6212](https://github.com/gredice/gredice/issues/6212) | Ledeni fenjer | [WinterIceLantern](../apps/www/public/assets/blocks/WinterIceLantern.webp) | 2288 | 4 | 4 | 58.5 |
| [#6213](https://github.com/gredice/gredice/issues/6213) | Ledena staza | [WinterSteppingStones](../apps/www/public/assets/blocks/WinterSteppingStones.webp) | 1104 | 2 | 2 | 28.3 |
| [#6214](https://github.com/gredice/gredice/issues/6214) | Klizaljke na panju | [WinterSkates](../apps/www/public/assets/blocks/WinterSkates.webp) | 3008 | 3 | 3 | 75.0 |
| [#6215](https://github.com/gredice/gredice/issues/6215) | Ledeni labud | [WinterIceSwan](../apps/www/public/assets/blocks/WinterIceSwan.webp) | 1912 | 2 | 2 | 47.4 |
| [#6216](https://github.com/gredice/gredice/issues/6216) | Snježni rubnjak | [WinterSnowBorder](../apps/www/public/assets/blocks/WinterSnowBorder.webp) | 2008 | 4 | 2 | 60.5 |
| [#6216](https://github.com/gredice/gredice/issues/6216) | Snježni rubnjak u zavoju | [WinterSnowBorderCurve](../apps/www/public/assets/blocks/WinterSnowBorderCurve.webp) | 2008 | 4 | 2 | 60.6 |
| [#6217](https://github.com/gredice/gredice/issues/6217) | Okićena jela u tegli | [WinterFir](../apps/www/public/assets/blocks/WinterFir.webp) | 2480 | 2 | 2 | 61.3 |
| [#6218](https://github.com/gredice/gredice/issues/6218) | Božićna pšenica | [WinterWheat](../apps/www/public/assets/blocks/WinterWheat.webp) | 3002 | 3 | 3 | 78.0 |
| [#6219](https://github.com/gredice/gredice/issues/6219) | Adventski vijenac | [WinterAdventWreath](../apps/www/public/assets/blocks/WinterAdventWreath.webp) | 3944 | 3 | 3 | 100.3 |
| [#6220](https://github.com/gredice/gredice/issues/6220) | Zimska vrtna vrata | [WinterGate](../apps/www/public/assets/blocks/WinterGate.webp) | 2516 | 2 | 2 | 63.6 |
| [#6221](https://github.com/gredice/gredice/issues/6221) | Drveni sob | [WinterLogReindeer](../apps/www/public/assets/blocks/WinterLogReindeer.webp) | 4420 | 2 | 2 | 107.8 |
| [#6222](https://github.com/gredice/gredice/issues/6222) | Kućica s fritulama | [WinterFrituleStall](../apps/www/public/assets/blocks/WinterFrituleStall.webp) | 5156 | 2 | 2 | 125.9 |
| [#6223](https://github.com/gredice/gredice/issues/6223) | Stalak s licitarima | [WinterLicitarStand](../apps/www/public/assets/blocks/WinterLicitarStand.webp) | 3280 | 3 | 3 | 80.8 |
| [#6224](https://github.com/gredice/gredice/issues/6224) | Stol s vrućom čokoladom | [WinterCocoaTable](../apps/www/public/assets/blocks/WinterCocoaTable.webp) | 4000 | 3 | 3 | 98.4 |
| [#6225](https://github.com/gredice/gredice/issues/6225) | Košara s mandarinama | [WinterMandarins](../apps/www/public/assets/blocks/WinterMandarins.webp) | 4240 | 3 | 3 | 104.6 |
| [#6226](https://github.com/gredice/gredice/issues/6226) | Poštanski sandučić za pisma | [WinterPostbox](../apps/www/public/assets/blocks/WinterPostbox.webp) | 2632 | 2 | 2 | 65.3 |
| [#6227](https://github.com/gredice/gredice/issues/6227) | Jezerski led | [WinterLakeIce](../apps/www/public/assets/blocks/WinterLakeIce.webp) | 874 | 2 | 2 | 23.5 |
| [#6228](https://github.com/gredice/gredice/issues/6228) | Sanjkaška staza | [WinterSledTrack](../apps/www/public/assets/blocks/WinterSledTrack.webp) | 158 | 1 | 1 | 6.2 |
| [#6228](https://github.com/gredice/gredice/issues/6228) | Zavoj za sanjke | [WinterSledTrackCurve](../apps/www/public/assets/blocks/WinterSledTrackCurve.webp) | 608 | 1 | 1 | 16.7 |
| [#6228](https://github.com/gredice/gredice/issues/6228) | Padina za sanjke | [WinterSledTrack_Angle](../apps/www/public/assets/blocks/WinterSledTrack_Angle.webp) | 154 | 1 | 1 | 6.0 |
| [#6229](https://github.com/gredice/gredice/issues/6229) | Snježne stube | [WinterSnowSteps](../apps/www/public/assets/blocks/WinterSnowSteps.webp) | 82 | 2 | 2 | 6.3 |
| [#6230](https://github.com/gredice/gredice/issues/6230) | Ledene opeke | [WinterIceBricks](../apps/www/public/assets/blocks/WinterIceBricks.webp) | 1188 | 2 | 2 | 30.6 |
| [#6231](https://github.com/gredice/gredice/issues/6231) | Snježna litica | [WinterCliff](../apps/www/public/assets/blocks/WinterCliff.webp) | 332 | 4 | 2 | 13.7 |
| [#6232](https://github.com/gredice/gredice/issues/6232) | Čarobni led | [WinterMagicIce](../apps/www/public/assets/blocks/WinterMagicIce.webp) | 562 | 3 | 2 | 20.3 |
| [#6233](https://github.com/gredice/gredice/issues/6233) | Stablo s dupljom | [WinterHollowTree](../apps/www/public/assets/blocks/WinterHollowTree.webp) | 3346 | 2 | 2 | 82.4 |
| [#6234](https://github.com/gredice/gredice/issues/6234) | Lisica | [WinterFox](../apps/www/public/assets/blocks/WinterFox.webp) | 3698 | 14 | 2 | 97.8 |
| [#6235](https://github.com/gredice/gredice/issues/6235) | Crvendać | [WinterRobin](../apps/www/public/assets/blocks/WinterRobin.webp) | 1916 | 11 | 2 | 54.5 |
| [#6236](https://github.com/gredice/gredice/issues/6236) | Šumska sova | [WinterOwl](../apps/www/public/assets/blocks/WinterOwl.webp) | 2878 | 11 | 2 | 78.0 |
| [#6238](https://github.com/gredice/gredice/issues/6238) | Srna | [WinterRoeDeer](../apps/www/public/assets/blocks/WinterRoeDeer.webp) | 2938 | 13 | 2 | 79.1 |
| [#6239](https://github.com/gredice/gredice/issues/6239) | Hermelin | [WinterStoat](../apps/www/public/assets/blocks/WinterStoat.webp) | 1963 | 13 | 2 | 57.5 |
| [#6240](https://github.com/gredice/gredice/issues/6240) | Veliki djetlić | [WinterWoodpecker](../apps/www/public/assets/blocks/WinterWoodpecker.webp) | 1976 | 11 | 2 | 58.2 |
| [#6241](https://github.com/gredice/gredice/issues/6241) | Sob | [WinterReindeer](../apps/www/public/assets/blocks/WinterReindeer.webp) | 3758 | 13 | 2 | 99.6 |
| [#6242](https://github.com/gredice/gredice/issues/6242) | Pingvin | [WinterPenguin](../apps/www/public/assets/blocks/WinterPenguin.webp) | 2532 | 10 | 2 | 69.9 |

## Rebuild and review

Use the repository's Node and pnpm versions. Set `BLENDER_BINARY` to the Blender executable. The first command rewrites the winter source models. Append `-- 26 31` to rebuild only the two ice tiles. Indices 41, 42 and 43 in the generator select the curved border, track bend and ramp. Indices 33 to 40 are the eight animals: the generator hands each to the animal runner (`assets/scripts/party-animals.py -- --asset WinterFox`), which builds it from its own design module in `assets/scripts/party_animals/` (`winterfox.py` and so on, with the shared rig, poses and checks in `winter.py`) and prints the animal checks.

```sh
"$BLENDER_BINARY" -b --factory-startup --python-exit-code 1 --python assets/scripts/generate-winter.py
pnpm generate:game-assets
pnpm --filter @gredice/game unit src/data/winterCollectionAssets.unit.ts src/arrangements/winterGardens.unit.ts src/localSandboxGarden.unit.ts src/entities/avatar/winterIce.unit.ts src/entities/winterTerrainLayout.unit.ts src/entities/winterWildlife.unit.ts src/entities/winterRoam.unit.ts src/entities/winterLighting.unit.ts src/snow/snowTrackState.unit.ts
pnpm --filter @gredice/game --filter garden --filter www typecheck
pnpm --filter garden exec playwright test --config playwright.winter-gardens.config.ts --output /tmp/gredice-winter-review --workers=2
```

The Chromium capture suite renders seven gardens at dawn, midday, dusk, night, in snowfall and with a 390 × 420 low-quality canvas and reduced motion. Four live checks compare the moving penguin or fox with the shadow batch and check the woodland visitor schedule. A separate capture (`playwright.winter-fox-sleep.config.ts`) holds the fox asleep for every heading and camera rotation and checks that its face shows. The picker tests cover the sandbox, the shop before and after publication and the tray in each season. The asset checks cover all model versions, bounds and named parts.

Render the covers and picker images from the 43 items in ignored `apps/www/generate/test-cases.json`, with `BLOCK_SNAPSHOT_FREEZE_TIME=2026-12-28T12:00:00+01:00` (`blocks-snapshots.specgen.tsx`, then `blocks-top-down-snapshots.specgen.tsx`, from `apps/www`). Before 21 December the game is in autumn and the stoat would show its brown coat.

The full export ran in an isolated copy to avoid rewriting unrelated assets. All 43 winter outputs matched byte for byte. The 344 distinct camera and rotation slots plus 86 default covers are available for review. The [shared source comparison](autumn-starter-pack-review-2026/winter-sandbox-input-check-2026-12-12.json) records the inputs that changed for autumn preflight. Existing autumn screenshots and approvals remain unchanged.

## Remaining review

The [model review](winter-collection-2026-review.md) of 14 December 2026 gives a verdict and corrections for every model.

- Review the silhouettes and contact shadows on a physical phone, especially the owl on a fence and the penguin turning at an edge. Browser viewport checks do not measure device frame time.
- Try touch movement, braking and edits in a busy player-built garden. Confirm the desired visitor density and whether penguins should follow bends.
