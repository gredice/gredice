# Firework boxes

31 December 2026. **Status: ready to try in the local sandbox, not on sale.**

Seven boxes a player can buy, place and light with a tap. Together they hold every effect of the New Year show, so a later show can be built from them.

| Box | Block name | What comes out | Price in sunflowers |
| --- | --- | --- | ---: |
| Vatromet Božur | `FireworkBoxPeony` | Peony, chrysanthemum, strobe | 100 |
| Vatromet Vrba | `FireworkBoxWillow` | Willow, palm | 100 |
| Vatromet Prsten | `FireworkBoxRing` | Ring, Saturn | 100 |
| Vatromet Pucketavac | `FireworkBoxCrackle` | Crackle, crossette | 80 |
| Vatromet Vrt | `FireworkBoxGarden` | Heart, sunflower, carrot, tomato and leaf pictures | 120 |
| Vatromet Fontana | `FireworkBoxFountain` | Fountain, mine, comet | 80 |
| Vatromet Finale | `FireworkBoxFinale` | Kamuro, the number of the new year | 160 |

All seven cost 740. The winter decorations cost 10–140. The owner approved these prices on 31 December 2026.

The effects are listed in `packages/game/src/fireworkBoxes/fireworkBoxes.ts`. Names, texts, sizes and prices are in `packages/js/src/fireworkBoxes`. A test keeps the two lists equal.

## Rules to know

- **Lighting is free and can be repeated.** A box stays in the garden. It can be lit again when its fireworks are out. Nothing is saved, so other players do not see it.
- **Where a tap works**: the player's own garden and the sandbox (`canLightFireworkBoxes`). On covers, in previews and in a visited public garden a box is a decoration, because nothing there would put it out again.
- **Gestures**: a tap lights the box, a double tap turns it, a hold opens its options, a drag after a hold moves it and a quick drag pans the garden. While Expand is open, a tap sets the corner. On a walk, the player aims the gardener at a box and clicks or taps, as with the beach ball and the benches. Like those, a box has no keyboard shortcut.
- **During the New Year show** no box can be lit, and one that burns goes out when the show starts. Boxes and show together could flash more often than is safe. After the show and its recap, boxes work again (`endFireworkBoxesForNewYearShow`).
- **A lit box** has an open lid, glowing tubes and a flickering spark on its fuse. At night it lights the ground around it. With reduced motion the lid is open at once and nothing flickers.
- **In the shop**: **Zima → Vatromet**, the first group, from December to February. In the other months **Dekoracija → Vatromet**.
- **The year** that the Finale box writes comes from the New Year show (`shape:year`). Update it there before the boxes are sold for another New Year.

## Try them

Run Garden and open `/debug/sandbox`, then **Zima → Vatromet**. Items are free there and stay in the current browser. New covers show in the sandbox once the website is deployed, because the picker loads them from there. Storybook has the boxes by day, at night, in snow and lit under **packages/game/Scene/FireworkBoxes**.

A tap opens the box and adds a launch to `fireworkBoxLaunchStore.ts`. `FireworkBoxLaunches` draws the fireworks and calls `finish` after the last ember, which closes the box. The sandbox is silent, as for every other sound of the game. How the fireworks work: [fireworks.md](./fireworks.md).

## Change a model

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python assets/scripts/generate-firework-boxes.py -- FireworkBoxRing
```

Without a name it rebuilds all seven. Then export with `pnpm generate:models-types` and render the covers again. A lid turns around its own origin, and `fireworkBoxMouthHeights` holds the height of that hinge. Fireworks start there, and a test compares it with the model.

## Put them on sale

Each step in production needs the owner's approval first. The commands need the same environment as the [winter release](./winter-release-2026.md#publishing).

1. Done: the prices above are approved. They are set in `packages/js/src/fireworkBoxes`.
2. Merge this change. The show it builds on is on `main`, and the boxes and their fireworks come together.
3. Deploy Garden and the website, so the models, covers and 2D images are live. The publish command checks them.
4. In `packages/storage`, look at the draft rows, then create them:

   ```bash
   pnpm exec tsx --conditions=react-server scripts/upsertFireworkBoxDrafts.ts --dry-run
   ```

   ```bash
   pnpm exec tsx --conditions=react-server scripts/upsertFireworkBoxDrafts.ts --apply-drafts
   ```

5. Look at the publishing plan, publish, then check the published rows:

   ```bash
   pnpm exec tsx --conditions=react-server scripts/publishFireworkBoxes.ts
   ```

   ```bash
   pnpm exec tsx --conditions=react-server scripts/publishFireworkBoxes.ts --publish
   ```

   ```bash
   pnpm exec tsx --conditions=react-server scripts/publishFireworkBoxes.ts --verify
   ```

6. Refresh the `block` pages on the website by saving any block in the admin or deploying it again.
7. Buy, place and light one box in the deployed Garden, on a computer and on a phone.

If a box is wrong after that, stop its sale and keep its row, its files and the copies players own.
