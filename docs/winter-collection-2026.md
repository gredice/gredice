# Winter garden review

[Collection tracker](https://github.com/gredice/gredice/issues/6199) · 13 December 2026

All 46 ideas have a local sandbox implementation for review. The collection covers 25 decorations, seven building or habitat blocks, eight animals and six gameplay features. The curved border and the bend and ramp for the sled run bring the model count to 43. The live catalogue, prices, rewards and saved player gardens are unchanged.

## Try a garden

In the Garden app open **Debug → Zimski vrtovi** (`/debug/winter`) or **Debug → Zaleđeno jezero**. Each card opens the game editor. Use **Prošetaj vrtom** to walk, the weather and clock controls to change conditions, and **Dekoracija → Zima** to add pieces.

**Zimski modeli** (`/debug/winter/models`) lets you filter and rotate the 43 models. Open a card to try that orientation in its own editable plot. For example, `/debug/winter/models/WinterPenguin?rotation=1` starts the penguin on ice with a quarter turn.

Edits stay in the current browser. Each garden and each model orientation has a separate save. **Vrati zadano** resets just the open plot. The garden selector includes **Moj vrt** for the original sandbox. Older links using `/debug/sandbox?winter=lake` share the corresponding garden's save.

| Garden | Route | What to try |
| --- | --- | --- |
| Zaleđeno jezero | `/debug/winter/lake` | Skate across the five-tile ice run at dusk. Remove a tile, watch the penguin turn and restore the shoreline. |
| Snježne igre | `/debug/winter/snow` | Rotate the curved snowbank and reconnect both ends. Walk around the hare, fort and sled. |
| Zimski ulaz | `/debug/winter/doorstep` | Walk the stepping stones, open the gate and check the lantern at dusk. Swap the wheat on the table for snowdrops. |
| Sanjkalište i jezero | `/debug/winter/slope` | Climb the stairs and follow the runner grooves downhill. Break the pond, then watch the penguin choose a shorter run. |
| Šumski gosti | `/debug/winter/woodland` | Change **Doba dana**. Look for a roe deer at dawn, a robin on the feeder by day and an owl at the hollow after dusk. Look for fox tracks along the edge. |
| Adventski sajam | `/debug/winter/market` | Move the gift and watch the reindeer approach it. Check the glow around the Advent wreath and lantern at night. |
| Životinje u šumarku | `/debug/winter/grove` | Watch the woodpecker climb and the stoat dart between snow and timber. Rotate the two-cell wheelbarrow into a free space. |

The gardens start on the winter solstice. The woodland opens at dawn, the lake and market at dusk, the entrance at night and the remaining gardens at noon. Open `/debug/winter/grove?date=2026-07-01` to see the same stoat with its warm-season coat. Fixed snapshots and reduced motion keep posed animals still. Use an animated garden for movement review.

## Gameplay outcomes

| Issue | Sandbox behaviour |
| --- | --- |
| [#6243](https://github.com/gredice/gredice/issues/6243) | Avatar boots and fox paws leave temporary oriented prints on supported snow. Lifting a supporting tile removes the marks. A single instanced batch holds 64 prints, or 20 on low and constrained tiers. |
| [#6244](https://github.com/gredice/gredice/issues/6244) | Adjacent lake and magical ice at the same height share a shoreline. Gaps, islands, diagonals and other elevations retain exposed edges. Ordinary water stays separate. |
| [#6245](https://github.com/gredice/gredice/issues/6245) | One automatic visitor can use a clear approach to pines at dawn, a feeder or holly by day, or a hollow tree at night. Fences extend visits. Placed animals can also be added directly. Ground routes use supported level cells. |
| [#6246](https://github.com/gredice/gredice/issues/6246) | The stoat alone changes coat with the calendar, preserving its eyes and black tail tip. Local snowfall has no effect on the coat. |
| [#6247](https://github.com/gredice/gredice/issues/6247) | Release movement on ice to coast. Crouch to brake. Reduced motion restores ordinary traction. The penguin uses the longest clear straight stretch of level ice, stands to turn and replans after edits. It can start on snow beside two consecutive ice tiles. |
| [#6248](https://github.com/gredice/gredice/issues/6248) | A print lasts up to 22 seconds in clear weather and five seconds under sustained full snowfall. Magic and garden snowfall use the stronger local rate. Permanent runner grooves stay visible. |

## Model costs and previews

Open a model name for its cover. The same basename identifies the editable Blender file in `assets/game-assets`, the exported GLB in `apps/garden/public/assets/models` and the picker views in `apps/garden/public/assets/blocks/top-down`.

The 43 lazy GLBs total **2,700,036 bytes** and **107,264 triangles** across 123 meshes. The largest model by triangle count is the reindeer at 4,968. The counts below are per file. Runtime instances, hidden pieces, repeated cliff edges, shared materials and shadow passes change the actual frame cost. Magical ice shares its glow material and adds no point lights. The four Advent candles share one light.

| Issue | Item | Preview | Triangles | Meshes | Materials | GLB KiB |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| [#6201](https://github.com/gredice/gredice/issues/6201) | Drvene sanjke | [WinterSled](../apps/www/public/assets/blocks/WinterSled.webp) | 2212 | 1 | 1 | 54.5 |
| [#6202](https://github.com/gredice/gredice/issues/6202) | Snježni zec | [WinterSnowHare](../apps/www/public/assets/blocks/WinterSnowHare.webp) | 3372 | 1 | 1 | 81.5 |
| [#6203](https://github.com/gredice/gredice/issues/6203) | Snježna utvrda | [WinterSnowFort](../apps/www/public/assets/blocks/WinterSnowFort.webp) | 3656 | 1 | 1 | 88.7 |
| [#6205](https://github.com/gredice/gredice/issues/6205) | Skije na stalku | [WinterSkis](../apps/www/public/assets/blocks/WinterSkis.webp) | 2212 | 1 | 1 | 54.5 |
| [#6206](https://github.com/gredice/gredice/issues/6206) | Hrpa gruda | [WinterSnowballs](../apps/www/public/assets/blocks/WinterSnowballs.webp) | 1348 | 1 | 1 | 33.4 |
| [#6207](https://github.com/gredice/gredice/issues/6207) | Božikovina u tegli | [WinterHollyPot](../apps/www/public/assets/blocks/WinterHollyPot.webp) | 2416 | 1 | 1 | 59.3 |
| [#6208](https://github.com/gredice/gredice/issues/6208) | Visibabe | [WinterSnowdrops](../apps/www/public/assets/blocks/WinterSnowdrops.webp) | 2356 | 1 | 1 | 58.0 |
| [#6209](https://github.com/gredice/gredice/issues/6209) | Zimsko klijalište | [WinterColdFrame](../apps/www/public/assets/blocks/WinterColdFrame.webp) | 2540 | 2 | 1 | 63.4 |
| [#6210](https://github.com/gredice/gredice/issues/6210) | Grm sa zimskim bobicama | [WinterBerryShrub](../apps/www/public/assets/blocks/WinterBerryShrub.webp) | 3620 | 1 | 1 | 89.3 |
| [#6211](https://github.com/gredice/gredice/issues/6211) | Vrtna kolica s grančicama | [WinterWheelbarrow](../apps/www/public/assets/blocks/WinterWheelbarrow.webp) | 3788 | 1 | 1 | 93.0 |
| [#6212](https://github.com/gredice/gredice/issues/6212) | Ledeni fenjer | [WinterIceLantern](../apps/www/public/assets/blocks/WinterIceLantern.webp) | 1832 | 2 | 1 | 45.5 |
| [#6213](https://github.com/gredice/gredice/issues/6213) | Ledena staza | [WinterSteppingStones](../apps/www/public/assets/blocks/WinterSteppingStones.webp) | 972 | 1 | 1 | 24.6 |
| [#6214](https://github.com/gredice/gredice/issues/6214) | Klizaljke na panju | [WinterSkates](../apps/www/public/assets/blocks/WinterSkates.webp) | 3492 | 1 | 1 | 84.6 |
| [#6215](https://github.com/gredice/gredice/issues/6215) | Ledeni labud | [WinterIceSwan](../apps/www/public/assets/blocks/WinterIceSwan.webp) | 2008 | 1 | 1 | 49.2 |
| [#6216](https://github.com/gredice/gredice/issues/6216) | Snježni rubnjak | [WinterSnowBorder](../apps/www/public/assets/blocks/WinterSnowBorder.webp) | 374 | 1 | 1 | 10.0 |
| [#6216](https://github.com/gredice/gredice/issues/6216) | Snježni rubnjak u zavoju | [WinterSnowBorderCurve](../apps/www/public/assets/blocks/WinterSnowBorderCurve.webp) | 374 | 1 | 1 | 10.0 |
| [#6217](https://github.com/gredice/gredice/issues/6217) | Okićena jela u tegli | [WinterFir](../apps/www/public/assets/blocks/WinterFir.webp) | 1768 | 1 | 1 | 43.1 |
| [#6218](https://github.com/gredice/gredice/issues/6218) | Božićna pšenica | [WinterWheat](../apps/www/public/assets/blocks/WinterWheat.webp) | 2800 | 1 | 1 | 69.6 |
| [#6219](https://github.com/gredice/gredice/issues/6219) | Adventski vijenac | [WinterAdventWreath](../apps/www/public/assets/blocks/WinterAdventWreath.webp) | 3488 | 2 | 1 | 86.3 |
| [#6220](https://github.com/gredice/gredice/issues/6220) | Zimska vrtna vrata | [WinterGate](../apps/www/public/assets/blocks/WinterGate.webp) | 3092 | 2 | 1 | 76.7 |
| [#6221](https://github.com/gredice/gredice/issues/6221) | Drveni sob | [WinterLogReindeer](../apps/www/public/assets/blocks/WinterLogReindeer.webp) | 3312 | 1 | 1 | 80.8 |
| [#6222](https://github.com/gredice/gredice/issues/6222) | Kućica s fritulama | [WinterFrituleStall](../apps/www/public/assets/blocks/WinterFrituleStall.webp) | 3380 | 1 | 1 | 82.9 |
| [#6223](https://github.com/gredice/gredice/issues/6223) | Stalak s licitarima | [WinterLicitarStand](../apps/www/public/assets/blocks/WinterLicitarStand.webp) | 3128 | 1 | 1 | 76.0 |
| [#6224](https://github.com/gredice/gredice/issues/6224) | Stol s vrućom čokoladom | [WinterCocoaTable](../apps/www/public/assets/blocks/WinterCocoaTable.webp) | 3920 | 1 | 1 | 94.4 |
| [#6225](https://github.com/gredice/gredice/issues/6225) | Košara s mandarinama | [WinterMandarins](../apps/www/public/assets/blocks/WinterMandarins.webp) | 3336 | 1 | 1 | 81.6 |
| [#6226](https://github.com/gredice/gredice/issues/6226) | Poštanski sandučić za pisma | [WinterPostbox](../apps/www/public/assets/blocks/WinterPostbox.webp) | 1996 | 1 | 1 | 49.4 |
| [#6227](https://github.com/gredice/gredice/issues/6227) | Jezerski led | [WinterLakeIce](../apps/www/public/assets/blocks/WinterLakeIce.webp) | 840 | 2 | 1 | 22.1 |
| [#6228](https://github.com/gredice/gredice/issues/6228) | Sanjkaška staza | [WinterSledTrack](../apps/www/public/assets/blocks/WinterSledTrack.webp) | 86 | 1 | 1 | 5.3 |
| [#6228](https://github.com/gredice/gredice/issues/6228) | Zavoj za sanjke | [WinterSledTrackCurve](../apps/www/public/assets/blocks/WinterSledTrackCurve.webp) | 320 | 1 | 1 | 14.9 |
| [#6228](https://github.com/gredice/gredice/issues/6228) | Padina za sanjke | [WinterSledTrack_Angle](../apps/www/public/assets/blocks/WinterSledTrack_Angle.webp) | 86 | 1 | 1 | 5.3 |
| [#6229](https://github.com/gredice/gredice/issues/6229) | Snježne stube | [WinterSnowSteps](../apps/www/public/assets/blocks/WinterSnowSteps.webp) | 648 | 1 | 1 | 16.7 |
| [#6230](https://github.com/gredice/gredice/issues/6230) | Ledene opeke | [WinterIceBricks](../apps/www/public/assets/blocks/WinterIceBricks.webp) | 1080 | 1 | 1 | 27.1 |
| [#6231](https://github.com/gredice/gredice/issues/6231) | Snježna litica | [WinterCliff](../apps/www/public/assets/blocks/WinterCliff.webp) | 648 | 3 | 1 | 18.6 |
| [#6232](https://github.com/gredice/gredice/issues/6232) | Čarobni led | [WinterMagicIce](../apps/www/public/assets/blocks/WinterMagicIce.webp) | 1400 | 3 | 1 | 36.1 |
| [#6233](https://github.com/gredice/gredice/issues/6233) | Stablo s dupljom | [WinterHollowTree](../apps/www/public/assets/blocks/WinterHollowTree.webp) | 3204 | 1 | 1 | 78.0 |
| [#6234](https://github.com/gredice/gredice/issues/6234) | Lisica | [WinterFox](../apps/www/public/assets/blocks/WinterFox.webp) | 4216 | 11 | 2 | 100.1 |
| [#6235](https://github.com/gredice/gredice/issues/6235) | Crvendać | [WinterRobin](../apps/www/public/assets/blocks/WinterRobin.webp) | 3088 | 9 | 2 | 74.9 |
| [#6236](https://github.com/gredice/gredice/issues/6236) | Šumska sova | [WinterOwl](../apps/www/public/assets/blocks/WinterOwl.webp) | 4064 | 9 | 2 | 97.2 |
| [#6238](https://github.com/gredice/gredice/issues/6238) | Srna | [WinterRoeDeer](../apps/www/public/assets/blocks/WinterRoeDeer.webp) | 4624 | 11 | 2 | 111.0 |
| [#6239](https://github.com/gredice/gredice/issues/6239) | Hermelin | [WinterStoat](../apps/www/public/assets/blocks/WinterStoat.webp) | 3864 | 11 | 2 | 92.8 |
| [#6240](https://github.com/gredice/gredice/issues/6240) | Veliki djetlić | [WinterWoodpecker](../apps/www/public/assets/blocks/WinterWoodpecker.webp) | 3928 | 9 | 2 | 94.6 |
| [#6241](https://github.com/gredice/gredice/issues/6241) | Sob | [WinterReindeer](../apps/www/public/assets/blocks/WinterReindeer.webp) | 4968 | 11 | 2 | 119.2 |
| [#6242](https://github.com/gredice/gredice/issues/6242) | Pingvin | [WinterPenguin](../apps/www/public/assets/blocks/WinterPenguin.webp) | 3408 | 8 | 2 | 82.9 |

## Rebuild and review

Use the repository's Node and pnpm versions. Set `BLENDER_BINARY` to the Blender executable. The first command rewrites the winter source models. Append `-- 26 31` to rebuild only the two ice tiles. Indices 41, 42 and 43 in the generator select the curved border, track bend and ramp.

```sh
"$BLENDER_BINARY" -b --factory-startup --python-exit-code 1 --python assets/scripts/generate-winter.py
pnpm generate:game-assets
pnpm --filter @gredice/game unit src/data/winterCollectionAssets.unit.ts src/arrangements/winterGardens.unit.ts src/localSandboxGarden.unit.ts src/entities/avatar/winterIce.unit.ts src/entities/winterTerrainLayout.unit.ts src/entities/winterWildlife.unit.ts src/entities/winterLighting.unit.ts src/snow/snowTrackState.unit.ts
pnpm --filter @gredice/game --filter garden --filter www typecheck
pnpm --filter garden exec playwright test --config playwright.winter-gardens.config.ts --output /tmp/gredice-winter-review --workers=2
```

The Chromium capture suite renders seven gardens at dawn, midday, dusk, night, in snowfall and with a 390 × 420 low-quality canvas and reduced motion. Four live checks compare the moving penguin or fox with the shadow batch and check the woodland visitor schedule. The picker tests cover sandbox visibility and shop exclusion. The asset checks cover all model versions, bounds and named parts.

The full export ran in an isolated copy to avoid rewriting unrelated assets. All 43 winter outputs matched byte for byte. The 344 distinct camera and rotation slots plus 86 default covers are available for review. The [shared source comparison](autumn-starter-pack-review-2026/winter-sandbox-input-check-2026-12-12.json) records the inputs that changed for autumn preflight. Existing autumn screenshots and approvals remain unchanged.

## Remaining review

The [model review](winter-collection-2026-review.md) of 14 December 2026 gives a verdict and corrections for every model.

- Review the silhouettes and contact shadows on a physical phone, especially the owl on a fence and the penguin turning at an edge. Browser viewport checks do not measure device frame time.
- Try touch movement, braking and edits in a busy player-built garden. Confirm the desired visitor density and whether penguins should follow bends.
- Keep the collection in the sandbox until visual and release review. No shop entries or Advent rewards are created by this workflow.
