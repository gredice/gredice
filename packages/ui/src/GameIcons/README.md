# Rendered game icons

Use `@gredice/ui/GameIcons` for the garden's illustrated actions and objects.
The images share chunky toy forms, beveled edges, matte materials and soft
lighting. Use the current game models as references for objects players see
in the garden. Choose colors appropriate to each object. Warm wood and gold suit
specific materials and meanings, such as a wooden basket or a trophy.

- `assets/*.webp` contains the selected transparent rendered artwork, generated
  with the built-in image tool. Original prompts and reference descriptions are
  recorded in `assets/prompts.json`. The updated artwork uses the prompts and
  current game references in `assets/garden-art-refresh-prompts.json`.
  The shared backpack and basket match their public HUD copies byte-for-byte.
  The public shopping basket also uses those same basket bytes.
  The backpack uses lossless WebP encoding for browser compatibility.
  The three-arrow recycling artwork is shared by the drag target and sunflower
  history. Its [prompt](assets/recycle.prompt.json) records the source and the
  matching PNG at the original Garden texture URL.
- Exports retain `SVGProps<SVGSVGElement>`. An SVG frame embeds the bitmap, so
  existing sizing, titles, accessibility attributes and event handlers still work.
- Static imports let Next.js and Storybook bundle and cache the assets. There
  are no production CDN dependencies.
- Generated assets are trimmed only in their empty alpha margins, downsampled to a maximum
  content edge of 320px and padded by 8px. WebP preserves full-quality alpha.
  The reused backpack retains its original 512px dimensions and padding.
- `GameRaisedBedIcon` keeps the physical ID as real, contrasting text, including
  numeric zero. Its existing width reservation and upper inset remain in place.
- `login-garden-hero.webp` uses a 480 × 320 content area for the garden sign-in card.
- Keep the default outline appearance of `RaisedBedIcon` unchanged.

Review `packages/ui/Icons/GameIcons` in Storybook beside the HUD backpack
and basket, at 16–64px and in light/dark themes. The story checks that every
bitmap loads and that physical identifiers stay clear of artwork and nearby text.

Review related destinations as a group: bed details use Journal, Tools and
Information; plant details use Seedling, Journal and Tools. Their shared
`RaisedBedDetailsTabsList` is rendered in the icon story, including historical
plants without actions. Camera and History cover adjacent photo and past-action
controls. Keep compact status indicators and standard utility controls legible.

## Plant care and lifecycle

`GameWaterIcon`, `GameThermometerIcon`, `GameHeartIcon`, `GameLightningIcon` and
`GameHealthIcon` cover soil readings, neighbour relationships and plant health.
Water, lightning, sun, moon and snowflake share their exact source bitmaps with composed weather icons
through `gameWeatherArtwork`; keep these assets in one place.

`GamePlantStatusIcon` covers all 12 plant statuses and an unknown-state fallback.
It keeps Croatian labels in `@gredice/js/plants`. Related states compose a base
image with a calendar, magnifier, red cross or shovel. No status text, dates or
transition rules are baked into artwork. Use `aria-hidden` beside visible labels.

Review `packages/ui/Icons/PlantStatusIcons` for the full before/after set at
20–64px, on light and dark backgrounds, alongside actual recommendation controls.
The full game icon inventory includes a dedicated Plant statuses group.

The same `GamePlantStatusIcon` is used by admin status selectors, planting
controls, approvals and history; farm bed previews, greenhouse lists and status
requests; and the public harvest timeline, calendar and growth controls. Keep
status values and localized labels owned by each workflow. Render icons with
`aria-hidden` beside visible status text, and use 20px in compact controls, 24px
in menus and 32px in timeline badges. Plain-text notification messages may still
use emoji because they cannot embed UI components.

## Advent calendar

`GameSantaHatIcon` is the calendar's own icon, on its HUD button and in its
header; `santaHatArtwork` exposes the bitmap for image viewers. `GameBellIcon`
is the reminders button. The bell is plain, with no seasonal trim, so other
reminder and notification controls can reuse it. Prompts are recorded in
`assets/santa-hat-prompts.json` and `assets/bell-prompts.json`.

## New Year

`GameFireworksIcon` is the toy rocket of the New Year fireworks, on their HUD
button and in the header of their start dialog. Its prompts are in
[`assets/fireworks.prompt.json`](assets/fireworks.prompt.json).

## Account menu

`GameGardenIcon`, `GameGardenPlanIcon`, `GameProfileIcon`, `GameSettingsIcon`,
`GameContactIcon` and `GameLogoutIcon` cover the garden account menu. The garden
island is shared by sandbox gardens and the return to 3D view; the parchment
plan represents the 2D view. Playground gardens stay in a submenu on mobile and
desktop, with create on the same row as the submenu trigger. Use 24px with
`shrink-0` and `aria-hidden` beside visible menu labels, including the existing
mailbox and seedling icons.

Review `packages/ui/Icons/GameAccountMenuIcons` for the menu composition in light and
dark themes, and `packages/ui/Icons/GameIcons` for the 16–64px comparisons.
The Garden workspace showcase includes the same menu preview. Menu navigation,
account selection and sign-out behavior remain owned by `@gredice/game`; review
the real garden and account switcher in `packages/game/HUD/GardenAccountMenuItems`.

## Profile and settings

The settings navigation, mobile selector and section headings share these icons:
Settings, Trophy, Sunflower, Delivery, Mailbox, Gift, Garden, Profile, Receipt,
Controller, Lock and Speaker. Use 24px beside menu labels and 32px beside section
headings; mark decorative artwork `aria-hidden` so labels remain searchable and
are announced once. Keep selector labels as plain text and pass artwork through
`SelectItems.items[].icon`.

The seven new rendered objects use the same processing as the existing artwork.
`assets/settings-prompts.json` records their built-in image generation prompts,
except Speaker: it was redrawn as a loudspeaker with sound waves, because the
speaker cabinet read as a camera beside the photo control in the HUD, and its
prompt now lives in `assets/prompts.json`.
`GameSunflowerIcon` uses the approved bundled 3D mascot from `SunflowerVisuals`;
settings do not depend on the CDN. The legacy 2D SVG has been retired.

Review `packages/game/Modals/OverviewNavigation` at mobile and desktop widths in
light/dark themes. The Garden workspace showcase includes the same navigation.

## Public website

`GameLeafIcon`, `GameLocationIcon`, `GameCommunityIcon`, `GameGlobeIcon` and
`GameIdeaIcon` cover plant facts, delivery and public feature cards. The plant
disease and pest artwork is generic category illustration, not diagnostic
photography. Those two assets retain a 768px content edge for 192px page visuals;
compact category cards use the same artwork at 40px.

`assets/www-prompts.json` records the exact selected prompts and style references.
The public calendar, blossom, harvest crate and basket use the shared artwork.
The forecast compositions share their sun, moon, snowflake, cloud, lightning,
and water artwork with the standalone icons through `gameWeatherArtwork`.

Public pages use `PublicGardenIllustration` to reuse the existing delivery, sowing
and raised-bed-care compositions. Keep real catalog images and public garden
previews; illustration fallbacks only render when the existing image is absent.
Hide artwork beside visible labels, but keep currency units accessible.

Review `apps/www/Visuals/PublicVisuals` in light/dark themes at 24–96px, with larger
editorial examples and actual public card components. The searchable game icon
inventory includes these shared exports under Public-site artwork. See
`docs/www-visual-audit.md` for source routes, decisions and retained content emojis.

WWW opts into `variant="game"` on OperationImage and OperationCategoryIcon for
category controls and image fallbacks. Other consumers keep the default variant.

## Public attribute cards

Ruler, Soil, Timer, Weight and Tag use five transparent 384px assets, generated
with the built-in image tool and recorded in `assets/attributes-prompts.json`.
They preserve the generated alpha and are resized/encoded to WebP only.
`GameSowingDepthIcon` composes the ruler and soil without another bitmap.
These exports use the same SVG props and decorative `aria-hidden` convention as
other game icons. Public attribute cards use 24px; review 24–96px in PublicVisuals.

The tag does not encode a real product identifier. Keep `BarcodeValue` and
plant-density grid diagrams as data-driven information. Do not replace them with
static artwork. `PlantGridIcon` in `../GridIcons` composes the approved shallow
soil tile and planting-spot artwork using an SVG pattern driven by the exact
plant count. It supports 25/36 and larger densities without clamping to 16 or
creating one DOM node per plant. Numeric labels remain next to compact icons.
The plain Grid1/4/9/16 exports remain available for general grid geometry.
Generation prompts live in `../GridIcons/assets/density-prompts.json`.
`apps/www/Attributes/PublicAttributes` documents the real plant,
operation, seed and block cards, including missing and zero values.
