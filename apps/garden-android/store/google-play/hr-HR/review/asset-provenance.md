# Asset provenance

## Feature graphic

Original Gredice artwork generated for this repository on 2026-08-03 from a Garden runtime screenshot and checked-in block references. The 2026-12-09 refresh used the built-in ImageGen tool to carry the composition into the current rounded Garden style. The original graphic was the edit target. The current game screenshot, Garden island icon, and watering-can block render were visual references. The graphic is a text-free illustration of the game.

The original is available at revision `fe0ef9561` with SHA-256 `2c98da1fd29dc378160fb1bfc68a2f7ddde20942a63711528fdb7b1c92bfafd9`. The current references are `docs/game-party-style/in-game-after.png`, `packages/ui/src/GameIcons/assets/garden-island.webp`, and `apps/garden/public/assets/blocks/top-down/WateringCan_1.webp`.

The December 9 render was cropped centrally to the listing aspect ratio, then resized to 1024 × 500 and saved as opaque RGB PNG. Its SHA-256 was `8944c8fdafdc57dd34441ae0e0b2819b4d2d2ea50e626d60b4480318086728b3`.

On 2026-12-16, an [ImageGen edit](../graphics/garden-model-refresh-prompts.json) smoothed the exposed soil inside the empty bed. All pixels outside the bed are unchanged. The SHA-256 for `feature-graphic-1024x500.png` is `e644ec80060e749cde214cbeddd1c60e1218ee507e8d4f79a2f4efb53cb9a0c6`.

<details>
<summary>December 9 refresh prompt</summary>

> Use case: style-transfer. Asset type: Gredice Garden Android Google Play landscape feature graphic. Edit the existing first image, preserving its true orthographic camera, single square lawn island, proportions, three distinct rectangular wooden raised beds, small round-canopy tree at back left, low rail fence at left, wooden lattice trellis at back right, and small cool-blue watering can in front. Keep the three original bed states: larger bare-soil bed at back-center, established plants in left bed, neat seedlings in right-front bed. The second image shows real updated Garden geometry and materials, the third image supplies the approved rounded 2D asset rendering and the fourth shows the actual compact watering-can silhouette. Re-render the original island to look recognizably like the current game: gently beveled grass over warm-soil blocks, legible matte honey-wood rails and posts with visible soil, rounded muted grass greens, round tree canopy with a simple trunk, soft chamfers and simple painted surfaces. Keep all six silhouettes and three beds in the same positions and count. Broad warm-ivory background matching image one, very subtle studio gradient, soft restrained light and grounded shadow. Use the same distant scale with the full island and shadow occupying the horizontal central 45–47% and vertical middle 65%; broad empty margins on all sides in the final 1024×500 crop. Keep the square lawn straight-edged and softly eased, preserving its original orthographic orientation. The complete result is a simple landscape feature graphic with no text, logo, watermark, UI, border, people, animals or extra objects.

</details>

## Phone screenshots

### Garden captures from 2026-12-16

Screenshots 01 and 02 retain the original headings and phone frames. The screens show the Garden scene and HUD at `c4615946f`, captured locally with Playwright and SwiftShader using an adaptation of the raised-bed close-up fixture. The sample garden has two beds, a tree, fencing, a trellis and a path. The close-up shows nine items in the basket using public catalogue pictures for chard, carrots and tomatoes. The fixture supplied sample account data without sensor readings. Each 390 × 828 viewport was captured at 2× and fitted into the 597 × 1268 opening in the original 1080 × 1920 image.

| File | SHA-256 |
| --- | --- |
| `01-build-your-garden-1080x1920.jpg` | `c97de544be43d567ba89ba0df2e17528b2b53516c938b86ee56dc42b115cb4f2` |
| `02-plant-and-care-1080x1920.jpg` | `fea853b62c3d43ca95257a4e6bdf7e4491017d5737b684c8685ff380c5175c88` |

### Original Play listing assets

The four original 1080×1920 images came from the live Croatian Google Play listing for `com.gredice.vrt.twa` on 2026-08-03 and were converted from RGBA PNG to opaque JPEG without changing their content. Version 2.0.1 retires the old basket and benefits images (03 and 04). They show an earlier checkout and a free-delivery claim that does not reflect the [current delivery zones](https://www.gredice.com/dostava).

- `01-build-your-garden-1080x1920.jpg`: `https://play-lh.googleusercontent.com/54OKn8HwsqXB528hd_QbykafegK4TijWI7EMKuhaeOWr4SBrqWcMjfXVvQD3_bGER346qTQ3JfjmLanIatqQ=s0`; SHA-256 `462581e5cc3ed7bf872e97e4b874900620fa4e877e7132262cc0c98156a0c94d`
- `02-plant-and-care-1080x1920.jpg`: `https://play-lh.googleusercontent.com/9BqsaAfCoiSxJszm2gbzA-QLDMeyWwbwsjL2ntUlinxagZYyLPOIZO5Nj5IMy98A9_dO3hSOE44SGmtByOzorg=s0`; SHA-256 `ad1c8961cccc12216ce1d9f50d254c101cc1b26b60f95910f59ba88f2e70a579`
- `03-basket-1080x1920.jpg`: `https://play-lh.googleusercontent.com/1LJWpO1zFvJuun1W6LAQkTPU2mjaLreaTr0XOfiYSCpM62nI5tkwUVwHpLRhocJWkhqOunWYDY2513Sg9XAcvVA=s0`; SHA-256 `72c4ba96386437fe0878d19275550e40f03db6b5dc902d21147b9b7cd2be09c5`
- `04-benefits-1080x1920.jpg`: `https://play-lh.googleusercontent.com/QuLL6i0YHBmWAsQiHo75pC0aYDEdg9b5SaMbYN93GeQP46RW5iGlUU1fkWZlWhLq3OorPneQwCR7S_qwm-hd5fQ=s0`; SHA-256 `f9fe06da61daab3f531de5054a9706b01d2d2ebe75ce23c79407239b5b084ac4`

Use only the two refreshed Garden captures above for the 2.0.1 listing.
