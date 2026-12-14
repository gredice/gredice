# Print assets

Leaflets and other printed pieces, kept as source so they can be edited and re-rendered.

Each asset is one folder:

```text
assets/print/<name>/
  index.html            source: one fixed-size page, copy and layout
  images/               illustrations used by the page
  illustrations.json    how the illustrations were generated (prompts, style references)
  <name>.png            print-ready render, committed so it can be used directly
```

## Assets

| Asset | Format | Render |
| --- | --- | --- |
| [green-tomatoes-leaflet](./green-tomatoes-leaflet/index.html): how to ripen green tomatoes in a paper bag | 10×15 cm photo print, portrait | [green-tomatoes-leaflet.png](./green-tomatoes-leaflet/green-tomatoes-leaflet.png) |

## Render

Run from the repo root after `pnpm install`:

```bash
pnpm print:render                          # every asset
pnpm print:render green-tomatoes-leaflet   # one asset
```

The script opens `index.html` in the `www` app's Playwright Chromium and writes `<name>.png` at the page's pixel size. If Chromium is missing, install it with `pnpm --filter www exec playwright install chromium`.

Rendering needs network access, because the pages load Montserrat from Google Fonts. The script refuses to write a PNG when an image did not load, when a font face the text needs (by weight, style, or character range) did not load, or when text, an image, or any other element extends past a page edge. A render never silently falls back to system fonts or clips content. To crop an image on purpose, put it in a box inside the page that has `overflow: hidden`.

Two renders of the same source can differ by sub-pixel text anti-aliasing, which is not visible in print. Commit a re-rendered PNG only when the source changed.

To preview while editing, open `index.html` in a browser.

## Page conventions

- The page is the single element marked `data-print-page`, with a fixed pixel `width` and `height` and `overflow: hidden`. Its size is the output size.
- 10×15 cm photo paper is 1200×1800 px (300 dpi). Keep text and logos 84 px (7 mm) from every edge: borderless photo prints crop a few millimetres.
- Body text is at least 38 px (about 9 pt in print).
- Use the brand basics: Montserrat, ground `#FEFAF5`, ink `#2A1D0F`, green `#2E6F40`, and the logotype from [`assets/brand`](../brand/gredice-logotype.svg). Croatian copy addresses the reader as "ti", like the public site.
- Build the page from the game pieces in [GAME_UI.md](../../GAME_UI.md#pieces) at print size, about 2.2 times their on-screen measurements: cream cards with a thick rim that is thicker along the bottom, candy pills and number tokens, medallions holding artwork, and sockets for items. Take tones, rims and inks from `packages/game/src/shared-ui/game-pieces/GamePieces.module.css`, so a colour means the same as in the game. Keep the game's type: Montserrat, weight 800 on pieces.
- Reuse the game's artwork, such as `packages/ui/src/GameIcons/assets`, before generating new images.
- Reference images and the logotype with relative paths so the page works from a file URL.

## Add a new asset

1. Copy an existing folder to `assets/print/<new-name>/` and delete its rendered PNG.
2. Edit the copy and layout in `index.html`.
3. Generate illustrations (below), then run `pnpm print:render <new-name>`.
4. Add the asset to the table above and commit the folder, including the rendered PNG.

## Illustrations

Illustrations follow the game's party style in [GAME_ART.md](../../GAME_ART.md#the-look): chunky rounded toy forms with smooth shading and clean saturated role colours, not faceted low-poly. `illustrations.json` records the style references, the shared style text, and the prompt for each image.

The green-tomatoes illustrations were generated with the Codex CLI's built-in image generation, on `gpt-6.3-astra` at `xhigh` reasoning. The style references are game icons that show the same subjects, `harvest-crate` and `first-fruits` from `packages/ui/src/GameIcons/assets`. To generate a new set the same way, work in a temporary folder outside the repo:

```bash
mkdir -p /tmp/print-art
sips -s format png packages/ui/src/GameIcons/assets/harvest-crate.webp --out /tmp/print-art/style-harvest-crate.png
sips -s format png packages/ui/src/GameIcons/assets/first-fruits.webp --out /tmp/print-art/style-first-fruits.png
cd /tmp/print-art
codex exec -m gpt-6.3-astra -c model_reasoning_effort=xhigh --skip-git-repo-check -s workspace-write -i style-harvest-crate.png -i style-first-fruits.png - < prompt.txt
```

`prompt.txt` asks for the images by filename: what each attached image is (in the order of the `-i` flags), the shared style text, then one numbered description per image. To restyle existing artwork, attach it too and name it as the composition to keep. Pass the prompt on stdin as shown; `-i` consumes a prompt given as an argument.

Generated images are not reproducible: a new run gives new artwork, so regenerate only when the artwork should change. Then prepare each image for the page:

```bash
pnpm print:prepare-image /tmp/print-art/hero-bag.png assets/print/<name>/images/hero-bag.png
```

This clears the colour that generators leave in fully transparent pixels and trims the transparent margins, so `object-fit: contain` sizes the artwork rather than its empty border. Partially transparent pixels are kept as they are.
