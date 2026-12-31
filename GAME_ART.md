# Game Art Guide

Use this guide for anything that renders inside the 3D garden: models,
materials, colours, lighting, motion and generated block images.
[GAME_UI.md](./GAME_UI.md) covers the HUD and other in-game interface drawn
over the scene.

## Status

Proposed 2026-11-22. Since 2026-11-23 the catalogue and the renderer follow
this guide on the `design/party-game-style` branch: every model in
`assets/game-assets.json`, the light for every time of day and weather,
contact shadows, motion, water, crops and the seasonal colours. The audit,
what is implemented, the remaining gaps and the open art decisions are in
[docs/game-party-style.md](./docs/game-party-style.md).

`assets/scripts/generate-party-core.py` and the
`assets/scripts/party-pass-*.py` scripts are the sources of the restyled
models: their shapes, bevel sizes and colours. They share the helpers and
role colours in `assets/scripts/party_style.py`. The 18 animals and the
farmer avatar come from `assets/scripts/party-animals.py`, which rebuilds
them to [Animals](#animals) and [Avatar](#avatar).

Since 2026-11-24 the renderer also follows [Weather](#weather): one weather
system, mounted from `packages/game/src/scene/weather/WeatherLayers.tsx`,
draws every state. The old cloud billboards and shadow mask, the old rain
streaks, the grey morning-mist wisps, the wet overlay copies (per prop and
instanced on blocks), the lightning light flash and the
`weatherStyle=legacy` switch are retired.
What is still open is listed under "Not done yet" in
[docs/game-party-style.md](./docs/game-party-style.md).

## The look

A sunny toy diorama. Chunky rounded objects in clean saturated colours with
painted textures, on one continuous floor, lit warm from one side with cool
shadows, that bounce a little when touched. The
reference is the toy-like look of modern party board games such as Super Mario
Party Jamboree.

- Borrow rendering principles only. Never copy that game's characters, logos,
  board spaces, interface motifs, sounds or specific props.
- Gredice shows a real garden. Stylise a tomato plant's shape and colour, but
  it must still read as a tomato plant.
- Show what happened in the real bed. A plant that failed ("Neuspjela") stays
  in its field as a dead one, dry and collapsed, until it is removed.

## Shape

One tile is one unit. The default camera zoom is 100 pixels per unit.

- Bevel every edge the camera can see. Nothing keeps a 90° edge.

  | Part | Bevel radius |
  | --- | --- |
  | Terrain caps and large masses | 0.06 to 0.08 |
  | Timber, posts, crates, most props | 0.035 to 0.055 |
  | Parts smaller than 0.15 units | 0.015 to 0.03 |

- Shade smooth, with weighted normals on bevelled boxes. Faceted low-poly
  shading is retired.
- Build each object from a few large masses: rounded boxes, spheres, capsules.
  Aim for six or fewer on a 1×1 prop.
- Prefer one soft form over a cluster of spheres. A tree or bush canopy is a
  single rounded dome with at most one lighter cap, not a bunch of balls.
- Parts that meet should not cut through each other. Planks stop at a post
  and sit slightly back from its face.
- Make it chunky. Thicken thin parts by about 1.5×, enlarge heads, fruit and
  flowers by 1.2× to 1.4×, and shorten tall thin shapes.
- No visible part is thinner than 0.03 units, which is 3 pixels at the default
  zoom. Structural timber is at least 0.12 thick.
- Loose leaves and dry grass on props are the exception to the bevel and
  thickness rules. They are single open faces with a double-sided material,
  like the leaves and blades the game draws on trees and lawns: a folded leaf
  of eight triangles, or a tapered blade that arches outward, dark at the root
  and bright at the tip. Pile them over a closed inner mass and give them
  normals that follow it, so a heap shades as one soft form. `Model.leaf` and
  `Model.blade` in `assets/scripts/autumn_props.py` build both.
- Props grow from or lie on the ground itself. Do not put a gravel island, a
  leaf bed, a patch of snow or any other base under plants, leaves, nuts,
  figures or tools: it reads as a coaster on a lawn and hides the tile the
  player chose. A post goes straight into the ground, with no plinth, slab or
  cross under it. This holds in every season. A pedestal that carries the
  object, such as the leg of a round table, is part of it and stays.
- Model the large detail: a plank gap, a lip, a cap. Paint the small detail:
  grain, blades, pebbles. See [Textures](#textures).
- Check the silhouette at the far zoom of 75 and in all four rotations.
- Check directional props from the garden camera at `[-100, 100, -100]`.
  If a new prop shows its back, set a half turn in
  `@gredice/js/gardenBlockDefaultRotation`. Automatic placement searches
  the original footprint, so defaults use zero or two quarter turns.
  Keep model axes and saved rotations intact.
- Footprint, pivot and object names do not change when an asset is reshaped.
  Keep a 1×1 prop inside 0.9×0.9 units, as in
  [docs/autumn-art-direction-2026.md](./docs/autumn-art-direction-2026.md).

## Terrain

- The floor reads as one continuous surface. Adjacent blocks at the same
  height show no bevel, gap, outline or alternating tone between them.
- Only exposed edges are shaped: the outer rim and height steps get the 0.06
  to 0.08 bevel and show the soil body underneath. The cap overhangs the soil
  by 0.03 to 0.04 units. Ramps, corners and stairs get the same edge: it
  follows the slope down their sides. Where a neighbouring slope rises to
  meet it, a grass, soil or sand edge tapers away and a stone or gravel edge
  keeps its size and sinks into the slope; it never ends in a point. A
  stair's upper step ends its edge flush with the riser. A soil, sand or
  grass ramp or corner takes the weather of the flat block it continues: in
  rain it is as wet as the ground and the lip beside it.
- The magic snow block (`Block_Snow_Falling`) is a snow block on a body of
  ice. Its top and lip are the snow of the snow blocks beside it, so a snow
  field stays one surface; only its exposed sides differ, in the flat ice
  blue role where the others show soil. Snow falls over the whole patch of
  snow it lies in (`entities/magicSnowfallAreas.ts`), the same flakes as
  the weather's snowfall, and snow lies there whatever the weather: the
  patch and everything standing in it take the full snow cover, which fades
  out over the next two to three tiles (see "Weather > Snow"). It has no
  glow and no texture.
- A dragged block looks like a placed one (user feedback 2026-11-26). A
  terrain block picked up or dragged in from the HUD wears the same lip and
  soil or stone body, rimmed on every side as its own small island, and the
  hole it leaves gets walls like a real gap
  (`entities/terrainRim/terrainRimDragPlacements.ts`).
- Where lawn meets a path, the grass forms a low raised bank (about 0.03
  high) that rolls onto the path along an edge that wanders instead of
  following the grid.
- The default lawn uses scattered tuft sprites. The optional
  [Meadow experiment](./WORKSPACE.md#comparing-grass-on-a-device) replaces
  grass tufts with a continuous field of short, tapered blades. These thin
  open faces are a bevel and minimum-width exception specific to the field.
  Keep darker roots, yellow-green tips and broad variations across tile
  boundaries. Shorten the grass at banks, beds and exposed edges. Let prop
  shadows fall across the blades, bend the tips together in gusts and
  shorten them as snow settles. Wildflowers keep their seeded locations
  with the blooms and pollinator targets raised together above the grass.
- Ground textures are projected in world space so they line up across blocks.
- The lawn's light and dark patches are one fixed pattern for the whole
  garden, read at the height of a floor-level lawn (0.4 units). A raised or
  sloping lawn wears the patches of the floor below it. On WebGL each
  renderer draws the pattern once into a 1 MB texture that covers the
  32 × 32 units around the origin and mirrors beyond them
  (`entities/helpers/grassPatchFields.ts`), because working it out for every
  pixel took more than half of a frame's GPU time. To change the pattern,
  change the noise in that file and its WGSL copy in
  `scene/webgpu/opaquePreviewMaterials.ts`, then run
  `grass-patch-fields.spec.tsx`.
- Rim lips and grass banks are a few pixels across, so they work the
  ground's tonal patches out at their vertices and blend them in between,
  where the block tops show them per pixel
  (`entities/terrainRim/terrainEdgeMaterial.ts`, #5925). With the pattern
  per pixel their thin triangles shaded an edge pixel about four times, and
  on the high-target garden that took nearly a quarter of a low-tier frame.
  A new thin piece that continues a ground top uses this edge
  material. The cost is fine detail on the lip. A lip's vertices run across
  it, not along it, and a straight run of lip is merged into one strip, so
  along the run the lip shows one tone blended between its two ends. The
  lawn's broad patches still meet the top without a seam, but fine pattern
  stops where the lip begins: sand ripples, soil and moss specks and snow
  islands do not run onto it. Against per-pixel lips that differs by up to
  about 18 of 255 on sand and swamp lips, 10 on grass lips and 3 on banks.
  Frost, snow and the wet look stay per pixel on both.

## Mulch

Built 2026-11-30 (owner feedback: the flat mulch tiles looked bland). Coconut
and hay were redesigned on 2026-12-01, each the owner's pick from three
options; wood stays as built.

- A mulch tile is a low bed in a darker tone with pieces lying on it, in
  four tones of its role. Each of the three reads by shape as well as
  colour:

  | Mulch | Pieces | Colour |
  | --- | --- | --- |
  | Wood | Flat bark chips with cut corners, laid every way | Amber-brown, a few pale cut faces |
  | Coconut | Shaggy locks of coir, each a brush of three or four tapered fibres, combed around a whorl like the hair on a coconut shell, over soft cushions | Chestnut red-brown, never yellow, salmon or pink |
  | Hay | A dense thatch of fine straw, 180 stalks to a tile, most of them eight times as long as wide and more, combed one way with one stalk in four fallen across | The hay role with a deeper shade and paler dry stalks, over a deep straw bed |

- Hay is an owner-approved exception, decided 2026-12-01. The owner chose
  the dense fine thatch over the chunkier options, knowing that it breaks
  two rules of this guide:
  - its stalks are single flat faces with no bevelled sides, against
    "Bevel every edge the camera can see" in [Shape](#shape);
  - at 0.034 wide they are under the smallest detail this guide allows, 0.1
    units across in [Textures](#textures), so hay reads as a texture more
    than as single pieces.

  The exception covers hay only. Wood, coconut and any new mulch keep both
  rules.
- Because the stalks are flat and take the same light, tone carries the hay:
  its four tones are set wider apart than on chunky pieces, and stalks near
  each other mostly share a tone, in broad soft drifts like a painted
  texture, not an even speckle. A stalk leans very little, and no face
  looks down: a face turned from the sun takes the cool shade tint and
  shows as grey litter. `restyle_mulch` turns every face of a mulch model
  up when it builds it.
- Mulch tiles side by side are one bed. The game draws the bed, shaped to
  the neighbouring tiles, and lays the model's pieces on it. Pieces along a
  side with no mulch neighbour are left out, and the rest hang up to 0.06
  over the bed edge, so a bed has a ragged edge instead of a straight one.
- Neighbouring tiles turn their pieces so the layout does not repeat: chips
  and coir by quarter turns, straw by half turns like a chessboard. A half
  turn keeps the way the straw is combed, so a bed is combed from end to
  end; quarter turns would weave it into squares. The coir whorl sits off
  the tile's middle, so the quarter turns move it on every tile. Rotating a
  mulch block turns its pieces.
- A layout must not aim pieces at a tile corner or frame the tile with
  pieces along its sides. Both show as a repeated figure over a large bed.
  So does anything that stands out once per tile: straws crossed into a
  lattice, or a few bright pieces on top.
- Fibres are never thick, even curls in a light tone on a dark bed, and
  straws are never short and thick: the first read as worms, the second as
  chips of potato (owner feedback 2026-12-01).
- In a raised bed the same pieces fill the bed up to its frame and stay
  inside the frame's inner faces, on a whole-bed patch and on single fields
  at the bed's edge. A single mulched field shows fewer, larger pieces,
  because pieces at tile scale turn into noise on a field.
- Pieces are 0.02 to 0.06 high, so props still stand on mulch. On medium
  and high a tile alone or in the middle of a bed draws at most 400
  triangles. A tile round inner corners draws more: joined on all four
  sides with no mulch on its diagonals, it draws every seam piece and four
  corner arcs, up to 446 triangles for wood (the last row of the table
  below).
- The low quality tier draws a lighter mulch (#5926): fewer pieces, chips
  and coir locks drawn larger, so the bed stays covered and each mulch
  keeps its look.
  - Each mulch has two picks. A tile joined on every side, and a whole
    raised bed, draw the bed pick, picked to cover the middle of a bed
    evenly; every other tile draws the edge pick, picked to keep its ragged
    edge, cover a tile alone and meet the tiles beside it without a bare
    strip. One pick cannot do both: a bed's middle and its edge need the
    pieces in different places. The edge pick covers most beds whole: any
    bed up to two tiles wide, and the outer ring of a larger one.
  - Wood keeps 14 of its 24 chips in the bed pick, about 60% of its
    triangles, and 16 in the edge pick, about 70%. Coconut keeps 66% and
    73% with all four cushions, and hay 55% in both. With 12 chips, parts
    of a bed's middle keep only about 68% of their cover. The edge pick
    also has to cover the corners where four tiles meet: at 67%, wood's
    ring round an edge tile's middle and a side of a lone tile fall to
    about 67% and 68%, and at 68%, coconut's ragged edge and an edge tile's
    middle to about 77%. Coconut's bed pick keeps 66%, not 65%, since a
    lock by the rounded corner no longer grows past where medium and high
    draw it.
  - A tile's pieces change when it becomes joined on every side, or stops
    being, as it switches pick: placing or lifting one tile also reshuffles
    some pieces in the middle of the tile beside it. Medium and high only
    add or drop the pieces along the joined side. Measured on the first
    picks, keeping the pieces within 0.2 of a tile's middle the same in
    both picks left one side of a lone wood tile with 66% of its cover and
    coconut's ragged edge with 76%, so the low tier accepts the reshuffle.
  - A kept chip or coir lock is drawn up to a quarter larger across and as
    high as before. It grows from its middle, a side or a corner, whichever
    lets it grow most while every tile draws it exactly where medium and
    high do, at every size on the way: no tile that draws it leaves it out,
    and none that leaves it out, such as the rounded corner of a tile
    alone, draws it. So the ragged edge, the rounded and inner corners, the
    turns between tiles, the raised-bed frame and the snow overlay work as
    on the other tiers, and a piece along a tile edge grows inward. The
    chip over a tile's middle keeps its size: it lies in the same place on
    every tile, and grown it stands out once per tile. Straw keeps its
    size: a thicker straw reads as a chip of potato.
  - Each pick keeps the barest part of what it covers as covered as it can,
    measured over the way the game lays the tiles. The bed pick measures
    rings from a tile's middle out to where tiles meet, toward the sides
    and toward the corners (coir and chips turn by quarter turns, so all
    four sides count as one; straw by half turns, so only opposite sides
    do), and the strip along each side of a raised bed's frame. It
    measures each corner of a tile, where four tiles meet, and the band
    round it out to 0.35 on its own: three of the four tiles round such a
    corner show the same corner of their layout there, so a corner left
    bare goes bare on every corner of that turn, a lane of bare spots
    across the bed, and pooled with the other corners it would not show.
    The edge pick measures the ragged edge along each side, inner corners,
    a tile alone side by side, rings from a tile's middle, the band round
    each corner where four tiles meet, and each joined side and corner on
    its own, by what lies across it (a tile of either pick) and how many of
    the sides beside it are open. It has about twice as many zones, so a
    zone's worth falls faster as it goes bare than in the bed pick, and
    many well covered zones cannot outweigh one bare seam.
  - So no bare strip frames the tiles of a bed, no bare ring circles the
    whorls and no bare spot marks where four tiles meet, such as the
    middle of a bed of two by two. Unit tests check that at least 80% of
    the cover every piece gives is kept by each band of a bed's middle and
    its corners; by each band, seam and corner of the tiles at the edge of
    beds of two by two, three by three and five by five, strips two tiles
    wide and rows, each laid on all four turns; round each corner where
    four tiles meet in those beds, a bed of eight by eight and the strips,
    each corner on its own, within 0.2 of it and from there out to 0.35;
    by each side of a tile alone and of a bed's ragged edge; by the frame
    of a raised bed; and by every way a tile can be joined.
  - Each tone spends about its share of the triangles, so the mulch keeps
    its colour.
  - A single field in a raised bed keeps every piece on every tier. It
    shows only a few large pieces, and the lighter set would leave one
    chip on it.
  - Medium and high draw every piece, unchanged. Constrained devices on
    auto draw the lighter mulch, as they draw compact plant leaves. A custom
    profile draws it when its ground decorations are off, as the low
    tier's are. No setting is saved for it.
  - Mulch patches are built in code, not loaded as models, so model LODs
    do not simplify them; the lighter mulch is their low detail. Frost
    never lies on mulch, and the low tier draws no frost.
  - `selectReducedMulchPieces` in `reducedMulchPieceSelection.ts` makes
    the picks. The game does not run it: `pnpm --filter @gredice/game
    generate:reduced-mulch` writes them to `reducedMulchPieceTable.ts`, and
    a unit test fails until the table matches the models.
- Triangles per patch, low tier / medium and high. A ground tile's range
  runs over the sides its neighbours can be on.
  `measureMulchTriangles` in `packages/game/src/data/mulchAssets.unit.ts`
  measures them and the test pins them.

  | Patch | Wood | Coconut | Hay |
  | --- | --- | --- | --- |
  | Ground tile alone | 182 / 246 | 238 / 292 | 166 / 232 |
  | Joined on one side | 209–225 / 289–305 | 251–260 / 314–338 | 179–191 / 259–291 |
  | Joined on two sides in a line | 234 / 330 | 246–255 / 333–342 | 174–188 / 270–308 |
  | Joined on two sides at a corner | 224–240 / 320–336 | 252–261 / 336–348 | 184–198 / 292–318 |
  | Joined on two sides round an inner corner | 239–255 / 335–351 | 267–276 / 351–363 | 193–213 / 293–333 |
  | Joined on three sides | 246 / 358 | 253–262 / 340–349 | 182–194 / 308–340 |
  | Joined on every side | 226 / 386 | 230 / 356 | 198 / 362 |
  | Whole raised bed | 450 / 770 | 458 / 710 | 394 / 722 |
  | Raised-bed field, alone and among mulched fields | 134 and 66 | 94 and 92 | 86 and 78 |
  | Most on any tile, over every way it can be joined | 318 / 446 | 320 / 416 | 248 / 402 |

  The field row is the same on every tier.
- The dark warm tones are authored a step warmer than they should look: the
  sky fill adds blue to a top face and would turn them pink.
- The layouts and tones are in `assets/scripts/mulch_layouts.py`, which
  checks them and draws a top-down preview when run on its own.
  `party-pass-terrain.py` builds the models from it, and
  `packages/game/src/entities/raisedBed/mulchPatchGeometry.ts` lays the
  pieces on the bed.

## Raised bed number plate

Built 2026-12-07 (owner request: show the bed's physical id as on the real
beds at the farm).

- A raised bed with a physical id carries a grey plate with that number, in
  the upper right corner of a wall, like the plates on the real beds: the
  number right-aligned over a line that runs in from the left.
- The plate hangs on the wall that faces the lower right of the screen. On a
  bed that runs away from the camera that is its short end, on a bed turned
  a quarter it is the long side. It moves with the camera's quarter turns,
  so the number is readable from all four rotations. A bed without a
  physical id has no plate.
- The plate is plate grey with rounded corners (radius 0.03) and bevelled
  edges, 0.24 high and 0.03 proud of the planks. A strip of wood shows below
  it and above it, under the wall top, and a gap of 0.02 separates it from
  the corner post. It is 0.38 wide for one or two characters, 0.5 for three
  and 0.58 for four or more, where the number shrinks to fit.
- The number and its line are Montserrat 800 in cream, painted into the
  texture of the plate's face and lit like the plate. The digits are about
  0.125 high: 11 pixels at the default zoom and 8 at the far zoom of 75.
  Check both zooms when changing the size.
- The owner picked this plate on 2026-12-07 from four options. The others
  were a blue enamel plate with a cream rim, a cream plaque with a dark
  number and a green pill badge.
- The plate has no snow or wet overlay and casts no shadow.
- Code: `raisedBedNumberPlatePlacement.ts` places it and
  `RaisedBedNumberPlate.tsx` draws it, both in
  `packages/game/src/entities/raisedBed/`, for the placed bed in
  `entities/RaisedBed.tsx` and the instanced beds in
  `entities/AdditionalEntityInstances.tsx`.

## Water

Built 2026-11-26 (user request: waterfalls on the edges of water blocks).

- Water is lit and opaque, in the water role, with a rounded foamy lip on
  every exposed top edge.
- Water is drawn in one pass, which works because it hides its own far faces.
  Only the shallow end over a slope is see-through. Water that has both such
  an end and a rounded lip is drawn back faces first, so the far lip shows
  through it (`waterLipsShowThrough`). Compare both ways from several sides
  before setting `forceSinglePass` on another see-through part: flat sheets
  keep their picture, glass with thickness does not.
- Every exposed side is a waterfall: the lip foams, soft light streaks slide
  down the wall and the water churns white where it lands. A side next to
  water or terrain as high as the water stays still.
- A fall lands on the highest surface below it: a block top, a ramp's slope
  or toe, a stair step or lower water, with a scalloped foam skirt and a
  rolling ring on the landing. Water standing on a taller block pours over
  that block's grass lip first, so the lip never cuts the fall. Water
  stacked above the ramp or corner it fills pours over the ramp's crest and
  slopes the same way, never behind its soil. Off the island edge the fall
  carries on past the island base and fades into a little mist.
- Water never freezes, so falls keep flowing in winter. Once the quality
  tier draws snow on the grass, landing foam on terrain melts away and a
  spill lifts over the snow on its lip; on bare grass neither happens.
- The motion rides the water surface's scene-time lease, holds still under
  reduced motion and fixed time, and the low tier drops the second noise
  octave, the foam ring and the mist.
- Code: `packages/game/src/entities/waterfall/` and the waterfall parts of
  `entities/waterBlockMaterial.ts`. Details are in
  [docs/game-party-style.md](./docs/game-party-style.md), the render cost
  in [docs/game-scene-performance.md](./docs/game-scene-performance.md).

## Watering can

Rebuilt 2026-12-01 as the "galvanised classic", the owner's pick from three
options.

- A classic galvanised garden can: an oval zinc drum with a swaged base hoop
  and a riveted band, a rolled rim, a half hood over the front of the
  opening, a long straight spout with a big brass rose, and a carrying arch
  over the top with a wooden grip.
- Zinc is the dominant colour, brass the secondary and the timber grip the
  accent:

  | Part | Role |
  | --- | --- |
  | Drum, hood, spout, strut and carrying arch | Galvanised zinc |
  | Rose | Holiday gold, as brass |
  | Rose holes, painted as flat dots | Iron |
  | Grip | Timber, dark |
  | Water in the open half | Water |

- One mesh per colour: `WateringCan_Body`, `WateringCan_Handle_Grip`,
  `WateringCan_Rose_Head` and `WateringCan_Rose_Face_Dots`, with
  `WateringCan_Water` for the water. `wateringCanParts` in
  `packages/game/src/entities/WateringCan.tsx` lists the lit parts with
  their materials; the placed can, the instanced renderer and the snow
  overlay count all read that list.
- The can is a redesign, not a reshape, so it is the one prop whose object
  names changed. Four parts of the old can (`WateringCan_Base_Ring`,
  `WateringCan_Fill_Rim`, `WateringCan_Spout` and `WateringCan_Handle`) are
  now shapes of the zinc body, and `WateringCan_Handle_Grip` is new. The
  spout points along +X and the draw scale stays at 0.35.
- The whole silhouette, from the back of the handle to the brass rose,
  is centred on the tile pivot. It measures 0.88 × 0.33 units and stands
  0.59 high. The drum sits on the floor with its contact shadow 0.21 units
  behind the pivot along −X.
- 2,616 triangles, down from 2,892.
- `restyle_watering_can` in `assets/scripts/party-pass-props.py` builds it,
  modelled in game units.

## Advent pine

Dressed after the Advent artwork on 2026-12-18, the owner's pick from two
options: the deep snow of one and the decorations of the other. The numbers
are in `adventPineDesign` (`packages/game/src/entities/pineAdventLayout.ts`).

- **Tree**: the pine itself is not changed. A pine is always drawn as four
  skirts of leaf sprays, on every quality tier and outside the garden; the
  smooth three-tier model under them is never shown as it is
  (`resolveFoliagePreview`). An art preset under comparison can still
  replace the sprays, and the dressing then follows the model's three tiers.
- **Snow**: one cap for each tier, from under the tier above down to a
  rolled lip. The lip leaves the tier's hem green: 40% of the tier's height,
  at most 0.19 units. It hangs into the hem in lobes, up to about half of
  it, with a notch between two lobes. The snow is 0.05 units deep at the
  fixed winter cover and thinner with less lying snow (see
  [Snow](#snow)). Under the star the tip keeps a thin cover.
- **Light string**: a thin gold wire pinned in the snow's notches, twelve
  pins shared between the tiers by their width, hanging between them in
  swags over the green hem. Warm lamp bulbs hang from it every 0.125 units.
  Each bulb has a soft halo in lantern glow, which stays warm on green
  where the lamp's yellow turns lime. Bulbs and halos glow a little by day
  and fully at night.
- **Baubles**: 24, one for every day of Advent, each with a gold cap.
  Holiday red is the dominant colour and hangs under each pin, holiday gold
  is the secondary and hangs under the middle of each swag, and one bauble
  on each tier is the enamel blue accent.
- **Advent**: every opened day adds one bauble and a twenty-fourth of the
  lights. Baubles hang a tier at a time from the bottom. The string lights
  up tier by tier from the bottom. On each tier both start at the front and
  go round to the back.
- **Facing**: the snow, the lights, the baubles and the star keep their
  front toward the camera, whichever way the tree and the garden are turned,
  so the first of Advent are always in view and the flat star never shows
  its edge. Only the crown turns with the block.
- **Leaves under the snow**: a spray stands off its tier by more than the
  snow is deep. Under a cap each tier's own leaves lie down on the tier
  (`pineAdventLeaves.ts`), so none sticks out through the snow at any turn
  of the tree or on a quality tier with fewer, larger sprays. The hem under
  the snow's edge and the hem of the tier above stay as they are, and so
  does the whole tree without snow.
- Draw calls: the snow, the baubles, the bulbs and the halos are one draw
  each, and the wire and the bauble caps share one.

## Firework boxes

- The seven boxes (`FireworkBox*`, made by
  `assets/scripts/generate-firework-boxes.py`) are one family: gold trim, a
  round cream label with a picture on each side and a red-tipped fuse on the
  front corner. They differ in body colour, body shape and the figure on the
  lid, which shows the firework that comes out. A new box needs its own
  silhouette, not only a new colour.
- `_Body` and `_Lid` always show. The lid's origin is its hinge. `_Glow` (the
  mouths of the tubes) and `_Spark` (on the fuse) are drawn only while the box
  fires. The spark may reach past the 0.9×0.9 footprint.
- At night a firing box paints its light: a glow over the tubes and a warm pool
  on the ground. Do not give it a lamp. A lamp that comes and goes changes the
  number of lights, every lit material compiles again, and a phone freezes for
  a second at the tap.
- Snow lies on the lid and the steps and leaves the labels and the figure
  clear (`snowPresets.fireworkBox`), because those tell the boxes apart.
- Prices, texts and rules: [docs/firework-boxes-2026.md](./docs/firework-boxes-2026.md).

## Colour

- Choose colours by how they look on screen. The scene lights a sunlit top
  face to about 3.2 times its albedo, so the albedo you author is darker than
  the colour players see. `screen_to_albedo` in `assets/scripts/party_style.py`
  converts an on-screen target to the albedo to author, and `PALETTE` in
  `assets/scripts/generate-party-core.py` lists the core albedos next to their
  targets.
- On screen, main surfaces have saturation 0.55 to 0.85 and value 0.7 to 0.95
  (HSV).
- Neutrals such as stone and white paint: saturation 0.10 to 0.25 with a cool
  or warm tint. Never pure grey, pure white or pure black.
- The darkest on-screen colour is rich soil at a value of about 0.55. Darkness
  comes from shadow, not from colour.
- Greens lean yellow. No olive.
- Each prop uses one dominant colour, one secondary and one small accent.
- Do not paint shading, highlights or ambient occlusion into colour.

Colour roles, as the sRGB colour a sunlit face shows on screen:

| Role | On screen | Roughness |
| --- | --- | --- |
| Grass | `#7bd03a` | 0.7 |
| Path | `#e0a765` | 0.8 |
| Terrain soil body | `#b9693a` | 0.8 |
| Bed soil | `#8f5530` | 0.85 |
| Timber, light | `#f2a53a` | 0.55 |
| Timber, default plank | `#dc8427` | 0.55 |
| Timber, deep accent | `#9c5424` | 0.55 |
| Trunk | `#b56a3c` | 0.6 |
| Canopy, base and highlight | `#43b93a`, `#6fd040` | 0.55 |
| Moss | `#78cc58` | 0.6 |
| End grain | `#f2c674` | 0.6 |
| Crop leaf, base and highlight | `#5fc93a`, `#a4e352` | 0.5 |
| Stone | `#b3bdd3` | 0.6 |
| Steel, tinted blue | `#8fc0ee` | 0.3 |
| Galvanised zinc (neutral) | `#bfd2b0` | 0.4 |
| Plate grey (neutral) | `#938b82` | 0.4 |
| Water | `#35b4ff` (shows `#33adf4`) | 0.12 |
| Ripe red | `#f23b2c` | 0.25 |
| Carrot orange | `#ff8a1c` (shows `#ef821a`) | 0.4 |
| Sunflower petal, light and shade | `#ffd31c`, `#ffb300` (show `#efc61a`, `#e5a100`) | 0.45 |

These are the values used in the example scene. Extend the table when a new
role is needed instead of inventing a one-off colour.

No lit albedo shows the four brightest targets: the tone map compresses and
desaturates them. `screen_to_albedo` keeps such a target's hue and
saturation and lowers its value until it round-trips, so these roles show
the colour in brackets. Before 14 December 2026 it clipped the channels
instead, and carrot orange showed salmon `#fd8a88`, water `#88b4fd` and the
petals `#fdd388` and `#fdb388`; models built with those roles before then
still do until they are rebuilt. `python3 assets/scripts/party_style.py`
lists the roles that are out of reach.

Galvanised zinc is a pale sage neutral, greener and quieter than steel, for
dull weathered metal such as the [watering can](#watering-can). Steel stays
the role for bright tools and blades.

Plate grey is the painted metal of the
[raised bed number plate](#raised-bed-number-plate) and the garden brazier: a
warm dark neutral at the dark end of the value range, so a cream number or a
bed of embers reads on it. It is warm because the plate mostly hangs on a
shaded wall, where the shade veil turns a cool grey such as iron bright blue.

Moss is softer and lighter than the canopy, so a moss cushion reads apart
from leaves and lawn. End grain is the cut face of a round log, with nut
caramel rings: paler than the timber roles, so it reads as fresh wood rather
than orange, and saturated enough to stay warm under the shade veil, where
cream turns lilac. The faces of split firewood mix light timber with it.

### Seasonal roles

Seasonal and holiday colours use these roles, decided 2026-11-23. They follow
the same rules as the base roles: seasons change hue, not brightness or
saturation. `SEASONAL_ROLES` in `assets/scripts/party_style.py` and
`packages/game/src/scene/seasonalRoles.ts` hold the same values with the
albedo to author, and `AUTUMN_REMAP` and `SEASONAL_REMAP` in
`party_style.py` map every old seasonal colour to a role.

| Season | Role | On screen | Roughness | Use |
| --- | --- | --- | --- | --- |
| Autumn | Canopy gold, amber, orange, red | `#f0c832`, `#f09a38`, `#ee6c2b`, `#e44a2e` | 0.55 | Deciduous canopies and loose leaves, in this order after the summer green. Red replaces the old russet brown. |
| Autumn | Leaf pile | `#d9733a` | 0.6 | Body of a leaf pile or leaf bed, under leaves in the four canopy colours |
| Autumn | Pumpkin, light and shade | `#f0803a`, `#f2a640`, `#e2662a` | 0.4 | Pumpkins and squash, also for Halloween |
| Autumn | Hay, base and shade | `#f2cb5a`, `#dcab48` | 0.8 | Hay, straw, dry grass, seed heads, wicker; the shade is also the straw of dead crops all year |
| Autumn | Apple red | `#ec3c3a` | 0.3 | Harvest apples |
| Autumn | Nut caramel, acorn cap, conker | `#dc9a4c`, `#c28a50`, `#c4683a` | 0.45, 0.6, 0.35 | Acorns, chestnuts, conkers, mushroom caps, hedgehog; acorn cap is also the dry leaves of dead crops all year |
| Autumn | Terracotta | `#e4764a` | 0.4 | Seasonal terracotta pots |
| Autumn | Aster violet | `#c05ddc` | 0.6 | Asters and other autumn flowers |
| Autumn | Textile rust | `#e45f3a` | 0.8 | Blanket stripes, patches, bunting |
| Autumn | Cream (neutral) | `#f2e4c6` | 0.8 | Linen, paper, mushroom stems, ribbons |
| Autumn | Enamel blue | `#3f8ff0` | 0.35 | The cool accent next to warm props: enamel, a work shirt |
| Autumn | Iron (neutral) | `#8a95b5` | 0.4 | Dark metal: rake heads, pans, wheels |
| Autumn | Lantern glow | `#f2b84a`, emissive `#ffb43a` | 0.5 | Lanterns, embers, pumpkin lanterns |
| Halloween | Purple, lime | `#9a4ce0`, `#b4e22e` | 0.4, 0.45 | Halloween accents, beside the pumpkin roles |
| Halloween | Ghost lilac (neutral) | `#e2d4f2` | 0.75 | Ghost sheet, cobweb |
| Any | Ink violet | `#5c4590` | 0.5 (animal eyes 0.35) | Small facial features only: eyes, smiles, snowman coal. Never black. Animal eyes, nostrils and smiles share the glossy eye material ([Animals](#animals)). |
| Winter | Snow (neutral) | `#d6e2f2` | 0.8 | Snow cover, snow blocks, snowman |
| Winter | Ice blue | `#6ac6f0` | 0.15 | Ice, icicles, the body of the magic snow block |
| Winter | Rime, light rime (neutral) | `#c6e4f8`, `#e2f2fe` | 0.85 | Frost patches on the ground; light rime for their edge band and the frost veil |
| Winter | Evergreen | `#42b848` | 0.55 | Pine and fir needles, wreath greenery |
| Winter | Holiday red, gold | `#dc2f4c`, `#f2c040` | 0.35 | Gift boxes, ribbons, ornaments, stars |
| Winter | Warm lamp | `#f2cc66`, emissive `#ffd36b` | 0.5 | Fairy lights, winter lamps |
| Winter | Aurora teal, violet | `#3ad6c4`, `#9c63ec` | 0.15 | The aurora band inlaid in magic ice, which glows at night. Nothing else. |
| Spring | Spring green | `#8ee04e` | 0.5 | Fresh leaves and buds |
| Spring | Blossom pink, blossom white (neutral) | `#f26aaf`, `#f2d4e2` | 0.5 | Cupped petals and their pale centres on deciduous crowns |

Summer uses the base roles. Wood keeps its shared wood profiles in every
season. The two glow roles give the colour the glowing part shows by day and,
separately, its emissive colour.

### Timber

Use the same golden timber in every season (#5919). All three roles are
satin, with roughness 0.55 and metalness 0. Most props need only the
default plank. Use the other tones to distinguish parts at garden zoom.

| Role in `party_style.py` | sRGB albedo | Use |
| --- | --- | --- |
| `timber_dark` | `#855224` | Default plank for raised beds, fences, posts, animal homes and tools |
| `timber_light` | `#9d6a28` | Alternating boards, crate slats, sign boards and trim |
| `timber_deep` | `#5f3723` | Bridge stringers, bench supports, pegs and fasteners |

Deep timber uses the walkway peg colour. A sunlit face has HSV value 0.61,
above the 0.55 floor. Both the bridge and the bench keep their three tones.
The dog house uses the shared planks and trim, with the same doorway shadow
as the other animal homes. Bark, fresh end grain and mulch have their own
roles. Avatar wood keeps the portrait hues and uses the same satin finish.

Assign solid timber slots in `assets/timber-materials.json`. The Blender
passes and `assets/apply-bridge-wood-palette.py` read that map. The latter
updates existing sources without rebuilding their meshes, or checks them
with `-- --check`. For mixed vertex colours, use the same roles in the
autumn and harvest passes. Re-export affected models, refresh their cache
versions, block images and release manifests. `timberAssetPalette.unit.ts`
checks the exported slots against the walkway, the runtime palette in
`woodPalette.ts` and the sunlit colours above.

## Textures

- Use textures sparingly, and only where a flat colour looks empty: soil,
  paths, wood, bark and stone. Grass stays close to flat, with soft tonal
  patches at most. Tree and bush canopies, crops, steel, enamel, fruit, petals
  and water stay flat colour.
- A texture should read as a slightly richer version of the flat colour, not
  as a pattern. Busy marks such as individual grass blades or leaf shapes were
  tried and rejected.
- Paint them, do not photograph them. Use two or three close tones around the
  role colour and large soft shapes: broad patches, gentle layers, a few grain
  lines. No noise, no speckle, no photo sources.
- Generate them with the image model and keep the prompts. The current set and
  its prompts are in `assets/game-textures`.
- A mark may carry a small highlight and shade from the upper left. Nothing
  larger than a mark is shaded, and no shadow or ambient occlusion is baked.
- Keep texture quieter than lighting. The lightest and darkest tone stay
  within about 15% of the role colour in value, so the three lit values of a
  block still read first.
- Shapes are at least 0.1 units across. Smaller ones turn into noise at game
  scale.
- Textures tile, at about 256 pixels per unit. Ground textures cover 2×2 units
  so repetition is hard to spot.
- Direction follows the object: grain along a plank, bark up a trunk, grass
  blades pointing up the screen.
- One shared texture per role, reused by every asset. Do not add a texture for
  a single prop.
- Where code changes the colour (seasonal foliage, colour variants of one
  prop), author the texture as light and dark variation that multiplies the
  role colour, so the colour stays controllable.

## Materials

- Metalness is 0 on everything. The scene has no detailed environment to
  reflect, so metalness only darkens colour. Metal reads through a light, cool
  albedo and low roughness.
- Roughness by band:

  | Band | Roughness | Use |
  | --- | --- | --- |
  | Matte | 0.75 to 0.85 | Soil, terrain, fabric, rope |
  | Satin | 0.5 to 0.6 | Wood, leaves, painted surfaces, stone |
  | Gloss | 0.25 to 0.45 | Fruit, enamel, glazed pots, steel |
  | Wet | 0.1 to 0.2 | Water, glass |

- One material per colour role. Reuse shared names such as `Material.Planks`
  so a palette or texture change is one edit.
- Flat-colour roles use base colour factors, not textures.
- Emissive is for lamps and flames only.

## Lighting and rendering

Scene code owns these. Assets must not compensate for them.

- Neutral tone mapping at exposure 1.
- At midday every block shows three clearly different values: the sunlit top,
  a lit side at about 0.6 of it, and a shaded side at about 0.4 of it, tinted
  cool.
- One warm key light, a hemisphere fill with a cool sky and warm ground
  bounce, and a small cool ambient fill. No flat white ambient light. The
  values are in `packages/game/src/scene/gameArtStyle.ts`, one set per time
  of day, applied by `scene/atmosphereLighting.ts`.
- The key always comes from the camera's side of the garden, high enough to
  light the tops and low enough to light one side, even under a summer noon
  sun. A sun or moon behind the garden is mirrored to the front, so one
  visible side stays lit and shadows fall away from the camera. The key
  follows the camera itself, not the stored rotation.
- Flat faces under an orthographic camera show one flat colour, so form has to
  come from bevels. A shared sky rim (`scene/skyRimShaderChunk.ts`) lights the
  edges of rounded surfaces, and a subtle height gradient
  (`scene/surfaceGradientShaderChunk.ts`) lights the sides of props a little
  darker and cooler near the floor and lighter toward the top. It leaves
  up-facing faces and the bottom layer of terrain alone, so the floor stays
  continuous. The sides of raised terrain steps take a little of it.
- Light alone cannot turn a green or orange surface blue-violet without
  darkening it. The same chunk adds a shade veil (`gameShadeVeil`) to faces
  the key does not reach: it cools and lifts their fill. By day it depends
  on which way the face points. A shaded side or underside takes a light
  veil with a little periwinkle, so it stays warm: a soil side stays
  red-brown and a gold canopy's underside amber. A cast shadow on an
  up-facing face takes a stronger blue tint and no added periwinkle, so it
  reads blue-violet on sand (about hue 250, saturation 0.17) and stays green
  on the lawn. Sunlit faces and emissive glow keep their colour. The day
  veil switches off under the even light of cloud and fog.
- At night the veil is stronger, so shaded sides and cast shadows read
  blue-violet, and it also grades the faces the key reaches
  (`gameShadeVeil.night.lit`): less red, a little more blue and a screened
  periwinkle. The night key is about half the midday key, so tops sit at
  about 0.8 of their midday value; the grade makes them read as night
  instead of a dimmer midday. Grass turns a cooler green (about hue 120),
  sand a pale grey-beige and the path a mauve brown.
- The veil covers lit standard and Lambert materials, so lawn blades,
  ground decorations and terrain marks match the ground they sit on.
- Shadows are soft, tinted blue by the fill, and never black.
- Every standing object has a soft contact shadow, including on the quality
  tier without shadow maps. Give a group of small parts one small blob each,
  so the ground between them stays bright.
- Meadow grass (the `enableGardenMeadow` flag) keeps clear of a prop's
  footprint. Set a wide, low or off-centre prop's shape in `meadowFootprints`
  (`packages/game/src/entities/groundDecorations/meadowTiles.ts`), so blades
  touch its edge without growing through it. Other props clear a circle of
  0.18 units.
- Every time of day stays light and colourful. Dawn, sunrise, morning,
  sunset, dusk and night are brighter versions of their mood, never dark,
  murky or grey. See [Time of day and seasons](#time-of-day-and-seasons).
- Overcast, rain, snow and fog keep their saturation and stay light. They
  shift toward blue-violet; they do not go grey. The one exception is the
  backdrop behind the island, which goes a soft grey under high cover with
  rain or storm (see [Clouds and overcast](#clouds-and-overcast)).
- No post-processing pass is required for the look.

## Time of day and seasons

Decided 2026-11-23: every season and every time of day gets the bright party
look. Nothing is a muted exception.

- Night is a light, saturated blue-violet, like a party board at night, not
  a dark scene. Every block, colour and silhouette still reads, and a grass
  top still looks green. Lamps, lanterns and other emissives glow clearly
  against it.
- Water does not glow at night. Pond and stream water keeps under half of
  its light (`waterNightLight` in `scene/waterColorState.ts`), so it sits
  about level with moonlit sand, above the lawn and well under stone. Swamp
  water is already darker than the land around it and keeps its light.
- Sunrise and sunset glow warm peach, coral and gold. Dusk turns lilac.
  Morning is fresh and clear. None of them dims the scene much below midday.
- Shadows at every time of day stay soft and tinted, never black.
- Seasons change hue, not brightness or saturation. Autumn is clear orange,
  red and gold. Winter is clean blue-white snow with warm accents. Spring is
  fresh light green with blossom pinks. Summer is the base palette.
- Trees and shrubs use folded leaves by default on every quality tier.
  Low and constrained devices use fewer, broader leaves. At orthographic
  zoom 120 or below, every deciduous crown uses this lighter geometry from
  its first shadow pass. Closer views on Medium and High add more blades.
  The tree detail switch still allows a comparison with smooth models.
- In spring, the round tree and bush carry five-petal flowers. The seasonal
  maple and autumn shrub carry smaller four-petal flowers. They open on the
  returning foliage and last until summer. Bare branches, the shrub's low
  layer of fallen leaves and evergreens stay clear.
- `assets/scripts/spring_blossom.py` builds one flower in garden units for
  each model. `scene/springBlossom.ts` places copies on the exposed surface
  of the current crown, with fewer on the smaller stages. Petals share the
  leaves' draw, satin finish, movement and shadows on every quality tier.
  The spring tree carries up to 14 flowers of 20 triangles each. Its
  320-triangle dome defines the shape for the leaf clusters and doubles
  as the visible crown when tree detail is explicitly disabled.
- Wildflower clusters on grass thin out during early autumn. They are gone by
  the start of mid-autumn and return in spring.
- In winter the round tree is bare: branches only, no crown ball, and lying
  snow settles as thin lines on the branches (see [Snow](#snow)).
- The last leaves of a tree or bush sit on the limb or twig tips that carry
  them: each tip they cover ends inside the leaves, and none sticks out of
  their top. Never a ball between the limbs, a cap on one stalk or a leaf
  mat on the ground. The sparse round tree is its crown shrunk in place on
  top of the limbs; the sparse bush is one cushion on two twigs beside two
  bare ones.
- Seasonal and holiday collections (autumn, harvest, Halloween, winter)
  follow the same colour, roughness and metalness rules as everything else.
  They take their colours from the seasonal roles in
  [Colour](#colour), not from the muted palette that
  [docs/autumn-art-direction-2026.md](./docs/autumn-art-direction-2026.md)
  described before.
- Check every change at dawn, midday, dusk and night, and in each season.

### The New Year fireworks

One show, seen from the ground, may leave the bright night above. Nothing
else does.

- A violet veil (`newYear/scene/newYearNightVeil.ts`) deepens only the sky
  behind the garden, from `#0d0730` overhead to `#2b1a6b` at the horizon.
  Bursts would wash out on the garden's own night. Blocks and plants keep
  the light they have.
- The bursts shine on the garden as one glow through the scene's own ambient
  light, smoothed over about a third of a second, so a barrage never flashes
  the ground. With reduced motion this glow is off.
- Stars are soft round lights in clear party colours. Only their cores may
  come near white.
- The veil, the light, the night and the camera all go back when the show
  ends. See [docs/new-year-fireworks.md](./docs/new-year-fireworks.md) for
  the timeline and for how to hold the show at one second.

## Weather

Proposed and built 2026-11-24. Weather is part of the toy diorama: chunky, rounded,
smooth-shaded props in clean saturated colours that read at a glance, never
a grey filter over the garden. The shapes come from the team's weather icons
(`packages/ui/src/GameIcons/assets/` and
`packages/game/src/hud/components/weather/icons/assets/fog.webp`): a puffy
cloud, a blue teardrop, an ice-blue six-arm snowflake, a yellow zigzag bolt
and rounded fog bands. Take their shapes and colours, not their faceting.

The visual target is
[docs/game-party-style/weather-scene.html](./docs/game-party-style/weather-scene.html)
(`?weather=clear|cloudy|overcast|rain|heavyrain|storm|snow|fog|windy`,
`&time=midday|sunset|night`, `&seed=`, `&t=` to freeze, `&zoom=`,
`&quality=`, `&rm=1`, and buttons for each). Its numbers below are at the
default zoom of 100 on a 1280 × 800 view.

### Three layers

| Layer | What | Size | Where |
| --- | --- | --- | --- |
| Sky props | Clouds and the overcast deck (top band only), sky mist rolls, wind swooshes, the bolt | Pixels: they keep their size when the camera zooms | Clouds in the top band; the rest in free sky (below) |
| Particles | Raindrops, snowflakes | Pixels; their count follows the screen's pixel area | The whole view, depth-tested (the magic snow block's flakes: over its patch only) |
| Ground effects | Cloud shadows, wet look, puddles, splash rings, snow cover, ground mist, rim mist rolls | World units, like the garden | In the garden |

Weather has to read from the ground layer alone: on a farm that fills the
screen there is no free sky, so shadows, drops, rings, puddles, the wet
look, mist and snow cover carry the state.

- **Free sky.** The garden footprint is the on-screen silhouette of the
  terrain and every standing object (from the stacks: block positions and
  heights). Standing objects are soft forms: full width to 70% of their
  height, half width at the top, not boxes. The terrain is raised by an
  animal's height (a cow 1.4 units) only on tiles within its day range of
  its home block, so a garden without roaming animals keeps its real
  silhouette. A sky prop keeps 14 px plus its own drift clear of the
  footprint and of other sky props, placed in order: the band, the bolts,
  the sky mist rolls, then the swooshes. It may be cut by a side or the
  bottom edge by up to a quarter of its size, never by the top edge. A slot
  that overlaps the footprint moves outward from the view centre; if no free
  sky is left the prop is not drawn (the bolt falls back to its short 96 px
  form, see [Storm and lightning](#storm-and-lightning)). Recompute on every
  pan, zoom, rotation and resize.
- **The cloud band.** All clouds live in the band across the top of the
  view (top 30%, up to 35% under full cover; see
  [Clouds and overcast](#clouds-and-overcast)). It is the only sky prop
  allowed over the garden, and there only by 10% of the view height at
  most, at half opacity. Its lower edge is set per screen column (the band
  share, or 10% of the view height below the garden's top in that column,
  whichever is higher), then smoothed. Clouds are never placed beside or
  below the island. Swooshes and sky mist rolls keep to the free sky below
  the band; the bolt hangs from the deck's lower edge.
- No sky prop crosses a raised bed, plant, animal or item. Clouds drift
  sideways through the band at their own speeds and wrap around off-screen;
  they never leave the band.
- Sky props and the band are off in the third- and first-person avatar
  views. Particles and ground effects stay.

### Colour roles

Weather props are unlit: the shader writes the colour below and takes no
scene light, so weather stays light at every light level and never changes
the static cache's lighting. They need no albedo (`screen_to_albedo` is not
used). Each role has a value per time of day; dawn and dusk blend the
neighbouring sets like the light frames do. Bolt and storm values are the
same at every time unless listed.

| Role | Midday | Sunset | Night |
| --- | --- | --- | --- |
| Cloud fair, lit and shade | `#f8f6ff`, `#c4cbf5` | `#ffeee2`, `#d7abd8` | `#cbcaf8`, `#8f92de` |
| Cloud overcast | `#eceafd`, `#a6acec` | `#f6e4ee`, `#b8a0dc` | `#c6c2f4`, `#8a86d8` |
| Cloud rain | `#e4e6fd`, `#9ca6ea` | `#efe0f0`, `#aa9cdc` | `#c0c0f4`, `#8488da` |
| Cloud storm (violet) | `#ddd6fb`, `#968ce2` | `#e8d8f4`, `#9e88d8` | `#bcb2f2`, `#7e72d2` |
| Cloud snow | `#f2f5ff`, `#b6c4f2` | `#fbeef4`, `#c8b2e2` | `#d4d6fa`, `#9aa2e6` |
| Cloud rim | `#fbfaff` | `#fff6ea` | `#e2e2ff` |
| Storm sky, top to bottom | `#8a84de`, `#aca6ee`, `#dcd4f8` | `#8e82d6`, `#b49ad2`, `#e8c8cc` | `#574bb6`, `#6a62c8`, `#887ed4` |
| Cloud shadow tint (multiplies light) | `#c3c9f8` | `#d4c2f2` | `#c2c4f6` |
| Mist and mist low | `#e3defc`, `#c4c2f4` | `#f8dcea`, `#e6c4dc` | `#b2b0f0`, `#9796e2` |
| Raindrop leading end and body | `#a2dcff`, `#2f9aff` | `#b4d4ff`, `#4f94f8` | `#e0f2ff`, `#a8dcff` |
| Splash ring and ring edge | `#f2faff`, `#4fb2ff` | `#fff6f6`, `#6aa6ff` | `#e4f2ff`, `#9ed2ff` |
| Puddle deep and light | `#5ab8ff`, `#bfe6ff` | `#8f9ff0`, `#f6d2dc` | `#7d84e4`, `#c6ccff` |
| Flake core and edge | `#fbfcff`, `#b4cbf6` | `#fff8f4`, `#d2bfee` | `#f2f3ff`, `#a6b0f0` |
| Icon flake face, rim, glint | `#8fd6fa`, `#4aa6ee`, `#e2f6ff` | `#9cd4fa`, `#6a9cee`, `#f4f0ff` | `#a6dcff`, `#6c8cec`, `#eef6ff` |
| Wind swoosh | `#fbfcff` | `#fff8f2` | `#dcdeff` |
| Bolt face, side, light | `#ffd31c`, `#ffb300`, `#fff3a6` | same | same |
| Bolt glow on its cloud | `#fff2d0` | `#fff2d8` | `#fff2d0` |

- Cloud lit faces may sit at saturation 0.03 to 0.11, below the neutral
  floor, because they are the brightest thing in the sky; the shade side
  carries the colour (0.2 to 0.45). Never `#ffffff`. Mist stays at 0.10 to
  0.35, lilac, never milky white or grey.
- Bolt colours are the sunflower petal roles. Puddles lean on the water
  role. Snow cover stays the winter snow role.

### Clear

- No clouds while cloudy is under 0.05. The sun disc and its glow by day; a
  crescent moon and about 28 small stars at night (2 to 3 px, opacity about
  0.85 on a clear night), hidden as cloud grows (`(1 − cloudy / 0.6)^1.5`).

### Clouds and overcast

User feedback, 2026-11-24: clouds keep the soft, foggy look of the old
clouds, sit only in the top part of the view, look more realistic and vary
more, and full cover is one continuous deck. These rules replace the solid
toy-puff clouds of the first target.

- **Place.** Clouds live only in a sky band across the top of the view:
  the top 30% of the screen height, up to 35% under full cover. Never
  beside or below the island, never in the middle of the view. When the
  garden fills the view, the band may hang over the garden's far edge by
  at most 10% of the view height, and stays translucent there (half
  opacity).
- **Look.** Soft, misty, semi-transparent volumes, like the old cloud
  layer: no hard outline and no toy-icon puff. Body opacity 0.55 to 0.9,
  fading to 0 over the outer 15 to 25% of each cloud. Gentle volume
  shading: lit, light tops, lavender-grey bases, a soft brighter rim toward
  the sun. Realistic cumulus and stratocumulus silhouettes: irregular
  tops, flatter, slightly ragged bases, thin wisps between larger clouds.
  Build them from soft layered lobes or a sky shader with analytic falloff;
  no hand-drawn noise textures. In the game one screen-space shader draws
  every band cloud and the deck from seeded soft lobes in two passes: over
  the sky, and translucent over the garden.
- **Variance.** No two clouds alike: seeded shapes from several lobe
  layouts, width 180 to 520 px, height 0.25 to 0.5 of the width, opacity
  and tone ±10%, different heights inside the band, and drift at 0.6 to
  1.4× the base speed so near and far clouds pass each other. Cap per tier:
  high 10, medium 7, low 4 separate clouds, plus the deck.
- **Cover.** Cloudy under 0.05: none. 0.05 to 0.3: one to three scattered
  clouds. 0.3 to 0.7: more, starting to group. 0.8 and over (overcast):
  one continuous cloud deck across the whole top band, edge to edge with
  no gaps of sky, a soft undulating lower edge, a few brighter and darker
  masses inside it and slow drift. Rain and storm grey the deck as below;
  storm stays a little darker, still light. The sun or moon
  is behind the deck (gone at 0.85) and stars hide. Thunder always brings
  the deck (cover at least 0.86), so the bolt has a lower edge to hang
  from even under little cloud.
- **Haze.** Clouds add a faint haze at the top of the view: up to 10 to
  15% toward the cloud tone at the band, fading to nothing by mid-screen.
  The garden itself stays clear; ground mist belongs to fog.
- **Rain and storm sky.** User feedback 2026-11-26: under high cover with
  rain or storm the backdrop has less colour. The sky gradient and the band
  and deck colours (lit, shade and rim, so the haze too) move toward a soft
  grey at their own luminance, so the sky gets no darker
  (`gameWeatherSkyGrey` in `scene/gameArtStyle.ts`, applied by
  `scene/weather/sky/skyGrey.ts`). The amount is the island's cover curve
  (full from cover 0.75) times the wet amount: rain over 0.2 → 1, or the
  damped storm amount, whichever is more. Rain takes the reported cover, so
  a shower at cover 0.5 keeps most of its colour; a storm takes the cover
  its deck draws (thunder brings the deck at 0.86 or more), so a storm
  reported as partly cloudy greys like an overcast one. Light rain at high
  cover gets part of it, heavy rain and storm all of it. Strength and grey:
  0.8 toward `#d3d7de` at midday, 0.65 toward rose-grey `#dcd5de` at
  sunset, 0.5 toward slate blue `#a9b0d6` at night, so a rainy night still
  reads as night. Clear, partly, dry overcast, fog
  and snow skies are unchanged. The island, its fog colour, the rim mist,
  rain drops and puddles, the bolt and its glow and the avatar views keep
  their colours. The roles table holds the colours before greying.
- **Light on the island follows cover.** User decision 2026-11-25: lower
  cover keeps the island brighter, high cover stays as dark as before. One
  curve gives the share of the cloud, rain and storm light the garden takes
  (`gameWeatherLightRig.coverDimming` in `scene/gameArtStyle.ts`, applied by
  `resolveWeatherCoverDimming` in `scene/atmosphereLighting.ts`): a monotone
  cubic through 0 → 0, 0.2 → 0.03, 0.4 → 0.16, 0.6 → 0.5, 0.66 → 0.6 and
  0.75 → 1. It scales the key loss and fill boost, the lavender fill and
  ground tint, the fade of the key's cast shadows, and the depth fog,
  ground mist, back haze and mist rolls that come with rain, snow or
  thunder (`resolveIslandFoggy`).
- From cover 0.75 up the share is exactly 1, so high cover looks as before,
  the presets' 0.75 (snow) and 0.85 (cloudy, light rain, rain) included.
  The live symbols' 0.66 keeps 60%, 0.6 keeps half and 0.4 about a sixth,
  close to the sunny garden.
- The climb from 0.66 to 0.75 is steep on purpose. A key that has come back
  only in part opens the day shade veil (`gameShadeVeil.keyShareStart` and
  `keyShareEnd`) while the lit sides still get too little direct light to
  stay out of it, so every face takes the veil and orange soil and cream
  walls turn pink. The curve crosses that band between the presets and the
  live covers, never at one.
- Fog that is its own weather holds the share at 1 (fog over 0.15 not
  brought by rain, snow or thunder, fully held from 0.6), so fog and mist
  days do not change. At night the cloud's fill boost stays at every cover
  (`coverDimming.nightFillHold`), so a lower-cover night is never darker
  than a full-cover or clear one; it only gets its key, colour and clarity
  back.
- The sky keeps its own cover rules: the deck, the storm colours, the band
  haze, the bolt and the moving cloud shadows (only the rain and storm grey
  reuses the curve). Thunder still brings the
  deck, so a storm under light cover shows a full deck over a sunny island.
- **Motion.** Clouds and the deck fade and grow in over about 1.5 s
  (250 ms and no drift under reduced motion); no spring pop.
  Each drifts sideways toward the side of the screen the wind blows to
  (more with wind), the same way as the cloud shadows, and changes shape
  very slowly. Overcast must not read as midday: the continuous deck, the
  haze and the moving cloud shadows are all required.

### Cloud shadows

- A separate layer of soft ellipses over the garden, not tied to the
  visible clouds (those sit in the top band and cannot project onto the
  garden). High 6, medium 4, low 0. Partly cloudy uses three, overcast all.
- Radius 1.65 to 2.05 world units (×0.85 to 1.15 each), 0.66 to 0.8 as wide
  as long, a solid core inside half the radius and a soft edge to the
  radius. They run in three lanes 2.4 units apart along the clouds' drift,
  a second shadow half a lap behind the first, so sunny gaps pass between
  them. The drift is sideways on screen toward the band's side (the side
  the wind blows to) at every turn of the view, so shadows and clouds
  always move the same way (user feedback 2026-11-26); in the avatar views,
  where the band is off, they run along the wind.
- Speed (0.16 + 0.05 × wind class) units per second, 0.6× under overcast.
  One resolver drives the band too (`resolveCloudDrift` in
  `scene/weather/windClass.ts`): the band drifts a third as fast on screen
  as the shadows at the default zoom (100/3 px per unit), so the far clouds
  pass slower than the shadows under the near ones.
  They fade in and out over 1.4 units at the garden edges.
- Strength (the share of the shadow tint): 0.85 at midday, 0.7 at sunset,
  0.5 at night, ×0.9 under overcast (the target's 0.72 read too faint
  under the game's softer light), ×0.8 in heavy rain, ×0.65 at full snow,
  gone in fog. In the target about 13% of the garden is in shadow at
  a time when partly cloudy and 22% under overcast, and the garden's mean
  luminance drops 4% and 11%. A shadow never goes darker than the tint.
- The shadow is a blend between the unshadowed and the fully shadowed
  light, so the static cache's two captures (no response, full response)
  still reproduce it.

### Rain and heavy rain

User feedback, 2026-11-24: drops are smaller and more realistic than the
first target's fat teardrops.

- **Drops** are slim, falling raindrops as the eye sees them in motion: a
  thin streak 2 to 3 px wide with a slightly brighter, rounded leading end
  and a tail that tapers and fades. 14 px long in rain and 18 px in heavy
  rain, at any zoom. A light, saturated sky blue at opacity 0.55 to 0.75,
  so the garden shows through; no cartoon teardrop head and no glint.
  Camera-facing, depth-tested, no drops above 2.7 units (fade from 1.9).
- **Fall** 7.5 units per second (750 px/s), 9 in heavy rain, slanted by
  (0.45 + 0.75 × wind class) units per second sideways.
- **Count** 840 × tier (high 1, medium 0.7, low 0.35) × rainy^1.3 × the
  view's pixel area over 1280 × 800: about 840 drops in heavy rain and 430
  in rain on high. Smaller drops need more of them to read as rain. The
  count is continuous, no steps.
- **Garden budget.** Drops and rings change at most about 6% of garden
  pixels by more than 30 in RGB. The revised target measures rain 0.6% and
  heavy rain 1.2%, so slim drops leave plenty of room. Never denser than
  6%, at any time of day.
- **Splash rings** where drops land on ground or bed soil, never on props:
  a light ring with a blue edge, radius up to 0.12 units and thinner than
  the first target, 0.45 s each with a small impact dot in the first
  quarter. About 29 at once in heavy rain on
  high, half on medium, none on low. No crowns or spikes.
- **Puddles** on path and bare soil only, never on grass, beds or snow:
  flat one-piece shapes with a smooth wobbly outline (two harmonics, 10%
  or less), 0.2 to 0.6 units long, a sky-reflection gradient, a light rim,
  a glint and two ripple rings every 0.9 s. They appear as wetness passes
  0.25 to 0.85 and grow from 55% to full size.
- **Wet look**: richer, never darker. Saturation +22% at full wetness,
  roughness toward 0.26, a sky-coloured sheen of about 7% on up-facing
  faces. No darkening, no near-black overlay, no hash speckle. Wetness rises
  and dries slower than the rain itself. It lives only in the
  weather-integrated base-ground material: flat ground blocks (grass, sand,
  dirt, dry and swamp ground, stone, gravel, polished stone, snow), their
  ramps and corners, and the terrain rim and verge. Stone, gravel and
  polished-stone angles and stairs and props show no wet look:
  their wet overlay copy was retired on 2026-11-25, because it cost 24 draws
  and about 19,000 triangles on a full farm for 0.1 to 0.2% of the pixels.
- Heavy rain is rain at 0.8 or more: longer streaks, more slant, all
  puddles full. The garden never goes grey or dim; only the backdrop greys
  (see [Clouds and overcast](#clouds-and-overcast)).

### Storm and lightning

- Between strikes a storm must differ from heavy rain: a darker deck with a
  hint of violet in its shade (the grey keeps a little of it, more while a
  storm builds), stronger wind (leaves, sway).
- **The bolt** is the lightning icon: a chunky zigzag, extruded and
  bevelled, face and side in the petal yellows. 150 px tall at any zoom,
  about 0.46 as wide. It hangs from the lower edge of the overcast deck
  (thunder always brings the deck), its top tucked into the cloud, leaning
  outward about 10°, and it never touches or ends over the garden. Strikes
  alternate sides.
- **Timing.** It grows down from the cloud in 90 ms, holds with one damped
  width bounce of 22%, and pulls back up into the cloud between 0.42 and
  0.62 s. Its cloud glows warm only around the bolt's root: a soft
  fall-off from the root, at most 40% toward the glow role and held there
  for the first 0.2 s, radius about 60 px (smaller on a small screen to
  stay inside the flash budget, about 33 px on a 390 × 844 phone), fading
  by 1.1 s.
- **Schedule.** One strike every 7 to 11 s, never closer than 6.5 s, one
  flash per strike, never a double flicker.
- **Safety.** No light, exposure, fog or sky change, no halo, no screen
  flash, no impact ring, spark or strike point in the garden. The area
  whose relative luminance changes by 0.1 or more stays under 2% of the
  frame and inside one 341 × 256 px window under 21,800 px (WCAG 2.3.1).
  The target measures 0.85% by day and 1.5% at night, in one 170 × 200 px
  box.
- **No free sky.** Thunder always has a cloud: the bolt slides along the
  deck's lower edge to free sky; only if there is none does a shorter,
  96 px bolt hang over the garden's far edge, and only where its tip stays
  inside the band's over-garden strip (at most 10% of the view height below
  the garden's top) and it crosses no standing object. Where nothing fits,
  as on a farm that fills the view, the strike shows only the warm glow in
  the deck (`skyLayoutRules.boltOverGardenShare` sets the strip). The bolt
  fades in over the first fifth of its height below the deck's lip, so its
  root melts into the cloud. Thunder with little cloud still shows the deck
  for it.

### Snow

- **Flakes**: soft two-tone discs of 7, 9.5 and 12.5 px (50%, 35%, 15%), a
  light core, a tinted edge and a small highlight, so they read on sky and
  on snow cover alike. They fall 55 to 90 px/s, sway 0.18 units sideways
  and drift with the wind (0.08 + 0.26 × wind class units per second).
- **Icon flakes**: 12% of the flakes are the snowflake icon, six rounded
  arms each with a V of branches and a round hub, 20 to 26 px, an ice-blue
  face, a darker bevel rim and a glint toward the upper left, spinning at
  0.6 rad/s in either direction. They are drawn as a vector shape (a
  distance field) on one quad, crisp at any size and with no texture.
- **Count** 520 × tier (1, 0.6, 0.3) × snowy × the view's pixel area over
  1280 × 800 (about 415 at snowy 0.8 on high).
- **Cover** comes from accumulation, not snowfall. Snow that is setting in
  or melting is an even, translucent dusting whose opacity ramps smoothly
  with the amount on each face, worked out per pixel so the mesh's
  triangles never show: from about 0.6 cm to full at about 3.6 cm on a
  path (`snowCoverRules` in `snow/snowShader.ts`). Grass settles more slowly
  (`grassSettleCm` in `snow/snowPresets.ts`, the same on every grass tile,
  rim lip and verge): green below about 1 cm, a light see-through dusting at
  2 cm (about 45% of the cover), about 80% at 3 cm and full from 3.5 cm,
  well before the ground's full cover takes over at 5.4 cm.
  Melting runs the same way back. Grass snow lies flat while the dusting is
  see-through and grows its thickness between about 2.9 and 3.5 cm
  (`snowCoverRules.settleThicknessFrom`), so tile joints draw no light lines
  and the ground snow takes over without a step. It settles on faces that
  look up (normal from 0.22 to 0.62: walls, trunks and cut ends stay bare),
  keeps a light floor of 0.62 so it
  stays clean blue-white, folds over the terrain rim as a rounded lip on
  the rim geometry (never a band at a fixed world height) and shows no green
  rim line: a rim that full cover is not yet deep enough to fold over keeps
  the dusting it had, on every kind of ground. On a ramp or corner it folds
  down onto the toe the same way, with no band or line along it. Crops keep most of their green (0.15 to
  0.3 cover), and flowers their colour: at most a see-through dusting of about
  a third (`snowPresets.flower`). Mulch stays in sight through light snow and
  is covered by about 8 cm. A
  canopy's lighter cap is covered completely, so no green crescent shows.
  About 14 small four-ray sparkles twinkle on full cover (2.6 s each).
  They hold no render lease. They twinkle only on frames another lease
  renders (falling snow, fauna, plant sway) and hold still when nothing else
  renders, so lying snow on a clear, still day keeps no frame loop running.
- **Ground depth**: the ground (blocks, rim lips, verges) draws all its
  snow in its own material, from the first dusting the quality tier shows:
  light snow as the see-through dusting above, then full cover from 5.4 cm
  on grass. It takes no overlay shells (they remain a fallback where the
  integrated surface is unavailable). Its snow lies at one even depth on
  each face, the amount times `maxThickness`. Its soft patches are in the
  shade only: world noise worked out per pixel (`noiseScale`,
  `noiseInfluence`), with no bumps in the surface. A snowed field then
  merges into a few large faces with one skirt along each straight edge of
  their outline (`entities/greedyBlockGeometry.ts`), as bare ground does.
  The zero-width strips that close a ramp's or corner's creases as the snow
  lifts (`bridgeWeatherCreases`) stay only where a crease still shows, and
  without snow, when they never open, the ground draws none
  (`entities/greedyBlockStrips.ts`). Contact shadows on the flat cubes lie on its top
  (`contactShadowCubeSnowCrest`). Local cover is deeper toward its patch, so
  the 8×8 chunks it reaches keep their tiles; they still share their draw
  with the rest of the ground.
- **Snow steps** take the ground's snow, not a prop's: while snow lies, flat
  treads out to the tile edge replace the model
  (`entities/winterStepsSnowGeometry.ts`), so the cover runs on from tile to
  tread at one depth and hides the ice nosing. Bare, the nosing shows. Snow
  stands upright on a snow lip that is only half a block above the ground
  beside it (`createTerrainRimUprightLipProfile`): folded over so low a lip,
  deep snow buried its face and the steps melted into one slope. A higher lip
  keeps the fold.
- **Snow on a prop** is a thin shell over its model, drawn 0.004 units toward
  the camera (`snowCoverRules.shellDepthBias`), never with a GPU depth offset:
  that moves with the zoom, the pixel density and the GPU, and let snow break
  through walls as hard-edged patches. Where a face takes no snow the shell is
  not drawn. Where a snowy top ends, its slab shows a shaded side; where two
  faces of one top meet, the snow runs on. Give parts that meet in one top the
  same snow, so no step shows between them.
- **Local cover**: the magic snow block keeps snow lying on its patch
  whatever the weather (`snow/localSnowCover.ts`). The cover is full over
  the patch (the bounding rectangle of the snow blocks joined to the magic
  block), thins to a dusting over the first tile past its edge and fades
  out as a see-through dusting by the third tile, with round corners; it
  never ends at a line. Every snow surface takes the larger of the weather's
  cover and the local cover, so on a snowy day the patch is part of one
  blanket. The ground (blocks, rim lips, verges) draws it in its own
  material, per pixel, which is what makes the fade soft, together with the
  weather's (see "Ground depth"), so the two never hide each other. Props,
  trees and bushes wear a cap within about a tile of the
  patch and a thinning dusting on their tops through the fade. A new patch grows its cover in about a
  second, a removed one melts away, and a patch that grows or moves a few
  tiles glides to its new place (`LocalSnowCoverField`); switching to
  another garden shows that garden's cover at once. Up to 8 patches take
  cover at once (further ones snow without it; the profile metadata counts
  them). Contact shadows, the animals' too, rise over it. A plant that
  wears any of it holds still, as under weather snow; trees, bushes, pines
  and tulips breathe as a batch, so one such plant holds its batch still. It
  hides with the weather visuals. Sparkles, puddles, leaves and waterfalls
  do not react to it.
- **Local snowfall**: over the same patch the magic snow block draws the
  flakes of normal snowfall (the same discs and icon flakes, sizes, colours,
  fall speed, sway and reduced motion) in a field 3.5 units tall that fades
  out over 1.5 tiles past the patch and as the flakes land
  (`magicSnowfallStyle` in `entities/magicSnowfallAreas.ts`). It has no wind
  drift, so the flakes stay with the patch. Density is 1.6 flakes per unit³
  × the tier's snow multiplier, up to 420 discs and 60 icon flakes: 90, 54
  and 27 flakes over one tile on high, medium and low. It falls whatever the
  weather and adds to weather snowfall.
- **Bare trees**: in winter the round tree has no crown, only its branches,
  and no orange shows anywhere on it. Each tree goes bare between about 30
  November and 5 December and leafs out between about 23 and 27 March (leaf
  retention at or below 0.1, spread by 0.03 per tree: `autumnBareRetention`
  and `autumnBareRetentionSpread` in `scene/autumnCanopy.ts`). Its contact
  shadow keeps only the trunk blob. Lying snow settles as thin lines along
  the tops of the branches and caps on their tips (`snowPresets.treeBranches`:
  faces within about 50 degrees of up are fully covered, fading out by about
  70 degrees, so the branches stay whole against snowy ground). The crown
  returns in spring as the sparse stage and is fresh
  green from its first day.
- **Advent pine**: in winter (from 21 December, or in a winter or holiday
  garden) it keeps a fixed cover of 0.7 whatever the weather. In spring,
  summer and autumn it follows the lying snow like every other overlay
  (`entities/pineAdventSnow.ts`). Its snow is a cap on each tier, not the
  overlay on its leaves (see [Advent pine](#advent-pine)).

### Frost

Rebuilt 2026-12-02 (owner feedback: the old pixel-grain tint did not read as
frost). Frost is the light, icy look of a cold clear morning, not thin snow:
the ground keeps its colour and shows through.

- **When.** Below 0 °C forecast air temperature, full at −4 °C
  (`scene/cold/coldWeather.ts`). None on low or auto-constrained quality,
  with stale or fallback weather, in rain (gone by rain 0.2) or under snow
  (snowfall, or 3 cm lying).
- **Where.** The ground that frosts: the integrated base-ground material
  (grass, sand, dirt, dry and swamp ground, flat stone and gravel, their ramps
  and corners, the terrain rim and verge) and the raised-bed soil. Faces that
  look up frost (world normal up from 0.3 to 0.75); soil sides stay bare.
  Props, crops, mulch, water and the grass-tuft sprites stay unfrosted:
  frost on props would need an overlay copy of every part, the cost that
  retired the wet overlays.
- **Patches.** Broad painted rime patches in world space, so they run on
  across blocks and beds: see-through (0.38 toward rime at full strength)
  with a lighter band just inside each edge, over a whitening veil of 0.13
  on all frosted ground. Colder means more patches: the patch threshold
  moves from 0.77 at first frost to 0.65 at full. Rime and light rime are
  the winter roles in [Seasonal roles](#seasonal-roles). Frost changes the
  albedo before lighting, so it follows the light like snow: ice blue-white
  at midday, peach at sunrise, lavender at night. No per-pixel grain.
- **Sparkles.** Four-ray sparkles on the patches only, upright on screen at
  every camera rotation: at most one per 0.5-unit cell, in half of the
  cells, up to 0.085 units half size. Each twinkles once every 2.6 s like
  the snow sparkles (grows in over the first 12% of its cycle, gone by 32%),
  then moves to a new place in its cell. Like the snow sparkles they hold no
  render lease: they twinkle only on frames the scene renders anyway and
  hold still otherwise (`scene/cold/FrostSparkleClock.tsx`).
- `scene/cold/frostSurfaceShader.ts` holds the patch and sparkle numbers.
  `/debug/profile/game?mode=frost` (or `mode=frost-night`, and
  `&temperature=` in °C) shows it on any garden profile.

### Fog and mist

- **Ground mist** in the lit materials: rounded bands 1.45 units apart in
  depth, broken into pills about 2.5 units long along the screen axis,
  sliding sideways at about 0.2 units per second, faster with wind. Every
  row varies its width, pill rhythm, density and place in its row, and a
  slower second wave makes the pills uneven, so a big farm shows mist
  patches, not stripes; where more than about four and a half rows show at
  once the bands soften toward the mist floor (to 55%). Densest at the local ground,
  gone 0.42 units up. At most 0.45 on the ground between objects and 0.3 on
  any bed, plant, animal or item.
- **Back haze** by screen height, not world depth: none below the view
  centre, rising to at most 0.2 near the top edge, the same at any zoom or
  garden size.
- **Mist rolls** are soft mist banks drawn like the band clouds: soft lobes
  with compact support added together (a long, low base lobe and two or
  three humps), low-frequency value noise that only roughens the soft edge,
  and a smooth fade over most of each lobe's radius. No mesh, no outline, no
  texture. Unlit two-tone shading in the mist roles: lighter top, `mistLow`
  toward the base. All rim and sky rolls are one instanced draw of quads;
  each quad lies along the roll's axis and turns its height to the camera.
- **Rim rolls** lie along the outer terrain rim, 1.7 to 2.3 units long with
  a gap between rolls, centred 0.36 outside the edge and 0.26 below the
  grass top, so the dense body hangs just under the soil and only the thin
  top of the mist overlaps it. Core opacity 0.92 × fog; the edges fade to
  nothing. The quad clears the grass lip and the soil body from the game
  camera. **Sky rolls**: soft fog-icon bands 240 to 300 px long in free sky,
  core opacity 0.6. At storm fog (0.35) both show only as a faint haze, and
  under light storm cover they follow the cover curve with the ground mist.
  Slide, bob and noise drift stop under reduced motion.
- Fog hides the sun (0.3 to 0.8) and removes cloud shadows. It keeps its
  hue: lilac by day, peach-pink at sunset, violet at night. Fog takes 40%
  of the key light (`keyFogLoss`), as in the target, so the garden keeps
  its shape and colour under the mist instead of going flat and grey. The
  fog a storm or a shower brings follows the island's cover curve (see
  [Clouds and overcast](#clouds-and-overcast)); fog of its own does not.

### Wind

- One wind scale everywhere: the API class 0 to 4. Every consumer
  (clouds, rain slant, snow drift, sway, leaves, swooshes, audio) reads the
  blended live value through one helper, not the debug override alone.
- **Swooshes** from class 1.3: 1 + 1.3 × (class − 1.3), at most 4 on high,
  2 on medium, 1 on low. A 190 px ribbon at least 5 px thick that ends in a
  curl of about one and a quarter turns. Over 2.6 s it draws itself on along
  its length and erases from the tail while drifting 60 px downwind, then
  rests 0.9 s. Free sky only; it may blow in from beyond a side edge. Faded
  by snow and by rain (×(1 − 0.6 × rainy)).
- **Leaves**: (class − 0.8) × 3.2, at most 14, about 20 px, tumbling across
  the view in the season's canopy roles. None in snow.
- **Sway**: plants lean and sway in gusts in proportion to the class; the
  grass and ground decoration sprites wobble on the same class, at 30% under
  reduced motion and not at all in calm air.

### Blends

- Every amount damps toward its target as in `scene/weatherBlend.ts`.
  Counts, opacities, colours and sizes are continuous functions of the
  blended amounts: nothing pops at a threshold. A cloud that joins fades
  and grows in over about 1.5 s.
- Wetness follows at 0.6× and snow cover at 0.5× the blend speed. Puddles
  fade as snow cover grows. The storm tint follows a damped storm amount,
  not the discrete thunder flag; the bolt itself stops at once.
- Check rain to snow, clear to storm, fog to partly cloudy and overcast to
  clear while they blend, not only the end states.

### Time of day and seasons

- Midday, sunset and night use the role sets above; every state stays
  light and colourful at each. At night clouds are lilac and still visible,
  rain turns pale (`#a8dcff`) so it reads on violet, and flakes stay bright.
- At night cloud takes only a quarter of its daytime share of the key and
  adds a quarter of its fill boost (`cloudNightScale` in
  `scene/gameArtStyle.ts`). With the full share the violet night fill lit
  the garden alone and washed soil pink and grass mint.
- The cover curve applies at every hour. Under lighter cover a sunset moves
  toward the clear sunset. A night keeps its cloud fill and gets back key
  and colour, so it stays at least as light as a clear night, with green
  grass and orange soil. Snow under cover 0.75 or more keeps exactly its
  full-cover light.
- Seasons change hue only. Spring and summer rain use the roles above;
  wind leaves take spring green and blossom pink in spring, the base canopy
  greens in summer and the four autumn canopy roles in autumn, beside
  `AutumnLeaves`. Winter: bare round trees with snow lines on the branches,
  snow cover and flakes, no puddles on cover, no leaves. Snow can fall on a
  green garden and lie without snowfall.

### Never hide the garden

| Limit | Value |
| --- | --- |
| Sky props over the garden footprint | None, except the band |
| Band | ≤ 10% of the view height, top edge only |
| Rain and splashes | ≤ about 6% of garden pixels changed by > 30 RGB |
| Mist on beds, plants, animals, items | ≤ 0.3 |
| Mist on the ground | ≤ 0.45 |
| Back haze | ≤ 0.2, top of the screen only |
| Snow on crops | ≤ 0.3 cover |
| Bolt over the garden | Never, except the 96 px fallback on the far edge, inside the band's strip and off every object; else the deck glow only |
| Lightning flash | No light, fog or sky change; ≤ 2% of the frame |
| Cloud shadow | Never darker than the shadow tint |

### Reduced motion

`prefers-reduced-motion` goes through one shared hook for every weather
renderer.

| Effect | Reduced motion |
| --- | --- |
| Rain | Falls at 1.4 units per second, slant at 20%; no splash rings or puddle ripples |
| Snow | Falls at 25% speed; icon flakes do not spin; no sparkles |
| Frost | Patches stay; no sparkles |
| Clouds | Fade in and out over 250 ms; no drift or shape change |
| Cloud shadows | Move at 40% speed |
| Bolt | No growth, bounce or glow: fades in over 1 s, holds 0.6 s, fades out over 1 s |
| Mist | Bands and rolls stand still |
| Wind | Swooshes fade in and out in place; no leaves; sway at 30% |

### Quality tiers

| | High | Medium | Low |
| --- | --- | --- | --- |
| Top-band clouds, plus the overcast deck | 10 + deck | 7 + deck | 4 + deck |
| Cloud shadows | 6 | 4 | 0 |
| Raindrops (heavy, 1280 × 800) | 840 | 590 | 295 |
| Splash rings | 29 | 14 | 0 |
| Snowflakes (snowy 0.8) | 415 | 250 | 125 |
| Swooshes | 4 | 2 | 1 |
| Mulch triangles per tile in a bed (wood, coconut, hay) | 386, 356, 362 | 386, 356, 362 | 226, 230, 198 |

Each layer is one instanced draw (clouds: at most three draws including
the deck).
No new fields in saved custom quality profiles: derive caps from the tier
and reuse the rain and snow multipliers. Mulch follows the tier, and a
custom profile follows its ground decorations (see [Mulch](#mulch)).
Weather animation uses scene-time leases and the vertex shader, never a
free-running frame loop. An ambient effect that may stand still when
nothing else moves (the snow sparkles) takes no lease and advances only
while the scene renders continuously (`useSceneContinuousRenderReader`).

### Verify

1. Open the target and the game side by side: every state at midday,
   sunset and night, and at dawn and dusk in the game.
2. In the game, check the default island and the fauna-heavy farm at zoom
   75, 100 and the closest zoom, on a 390 × 844 phone view and in all four
   rotations: free-sky props never touch the footprint, clouds stay in the
   top 30 to 35% and cover the garden by at most 10%, overcast is one
   continuous deck, and weather still reads from the ground layer on the
   farm.
3. Measure rain coverage and the lightning flash area against the limits
   above, by day and at night.
4. Turn on reduced motion and check each row of its table.
5. Check low, medium and high, and the avatar views.
6. Check the blends listed above.
7. Sweep cover under storm, rain and overcast (`weatherReplace` with
   `cloudy` 0.4, 0.6, 0.66, 0.85 and 1.0, midday and night), and check
   `mode=snow` and `mode=cloudy`. From 0.75 up the garden matches the
   previous look; at 0.4 it reads close to the sunny garden. Lit soil sides
   stay orange at every cover the game uses (`atmosphereLighting.unit.ts`,
   "lit sides stay out of the day shade veil"). Fog and mist do not change.

## Motion

- Placing, picking up, dropping and clicking a block answer with squash and
  stretch that preserves volume: when height scales by `s`, width and depth
  scale by `1 - (s - 1) / 2`. The values are in
  `entities/helpers/bounceMotion.ts`. Harvest drops in the same way.
- A block squashes toward the point it stands on. Terrain does not hop when
  clicked, so the floor keeps reading as one surface.
- A click, pickup or landing bounce plays on the block where it is and never
  remounts it, so it never blocks a gesture: a block can be picked up
  mid-hop, and the first click of a double-click hops while the second
  still turns it. Only a new placement's drop starts the block fresh.
- A pop overshoots by 6% to 10% and settles within 450 ms. Hover scales to
  between 1.06 and 1.09.
- Living things breathe at rest: 2% to 3.5% at about one cycle every four
  seconds, each with its own phase. Canopies, crops, flowers and animals
  qualify. Props and dead crops do not.
- An animal has several things to do, at least four of its own, and one
  answer to a player who comes close. One without a house moves on after
  each act; one with a house may stay in it. Two of a kind never move in
  step.
- Use `sceneSpring` and scene-time invalidation, and keep idle motion in the
  vertex shader for batched geometry. Never add a free-running frame loop.
- Honour `prefers-reduced-motion` with an instant change or a fade.

## Animals

Decided 2026-11-24. Animals are toy figurines, like the pieces of a modern
party board game, and speak the character language of the team's avatars
(`packages/ui/src/Avatar/assets`): big heads, large glossy ink eyes with a
white glint, blush, a small friendly mouth where it fits, simple markings and
warm saturated colour. Cute, not baby-ish. Take the avatars' shapes, not their
faceted shading, and never copy another game's characters.

Animals are rebuilt from scratch, never smoothed in place.
`assets/scripts/party-animals.py -- --asset Cow` runs the design module
`assets/scripts/party_animals/cow.py`, built on the shared kit in
`party_animals/kit.py`: primitives with clean topology, the face kit, leg,
foot, wing and tail builders, markings, and the checks below. All 18 animals
have a module; Cow and Cat are the templates. A new animal gets its own
module. The garden avatars have theirs in `party_avatars/` (see
[Avatar](#avatar)). `party-pass-animals.py`, the earlier in-place pass, is
retired.

Keep a helper that one animal needs in its module. Add to the kit only what
is general, as a new function or an opt-in option, and rebuild every animal
afterwards: each must give a byte-identical GLB.

### Rig contract

- Node names, transforms, parents, animations and material names never
  change, and `glbdiff` stays `ok`. Only mesh data changes, and which of the
  asset's existing materials a node uses. Three exceptions were decided on
  2026-12-02 (#5922):
  - A clip that, by decision, cannot show on the new model: its module may
    write that clip on existing nodes, with the same name, frames and frame
    rate, keyed on every frame and starting and ending on the rest
    transforms, so the code that plays it and every node transform stay as
    they were and `glbdiff` differs only in that clip. `frog.py` writes
    `Frog_Blink` this way (see below).
  - Moving a pivot to its joint (the slug, below): the pivot's translation
    changes and each of its children's changes back by the same amount, so
    every node keeps its rest-pose world transform, and names, parents,
    rotations, scales, mesh names, clips and materials stay. The entity code
    that poses the pivots changes with it.
  - The bat's folding wing: `bat.py` moves `Bat_WingElbowPivot_*` onto the
    elbow and `Bat_WingHandPivot_*` onto the wrist (only their translations
    change; the rest rotations stay identity) and writes the keys of those
    four pivots in `Bat_Flap` and `Bat_Roost` (`set_wing_joints`,
    `set_wing_clips`), so a rebuild reproduces them. A rig diff of the bat
    against the branch point shows exactly those four translations and
    eight channels, and no other change.
- Keep one material per node. three.js loads a node with several materials
  as a `Group` holding one mesh per material, named after the mesh data, not
  the node. The generated `GameAssets.tsx` types each mesh node as a
  `THREE.Mesh`, and code that finds a node by name to hide or recolour it
  (cow coats) or matches its mesh name (`horseAppearance.ts` looks for
  `Horse_PintoPatch_`) would get the group or miss the name. Each material
  is also a separate draw. A face that needs another colour borrows a
  neighbouring node (the cow's blush is on `Cow_Forehead`) or an existing
  material recoloured for the job (`Material.Goat.Collar` is the goat's pink
  for its collar, nose and blush). Only nodes that already have several
  materials in the source (`Dog_Body`, `Dog_Head`) keep them.
- A node the design does not need keeps a hidden 12-triangle nub inside a
  neighbour (`hidden_nub`). Never make a nub of the only mesh under a pivot
  that a clip or the code moves: the motion disappears. The sheep's chewing
  moved nothing until `Sheep_Jaw` became a chin roll. The last exceptions,
  the frog's lids, the slug's `Slug_MiddleBody`, `Slug_Foot` and lower
  feelers and the bat's elbow and hand wing nodes, were settled on
  2026-12-02 (#5922): the frog's lids stay hidden but nothing moves them,
  and the others are real meshes on pivots at their joints.
- A node a clip animates keeps its role. Only nodes nothing animates may
  take another job: `Cat_Eyelid_*` hold the cat's glints because no clip
  moves them; a blink clip would need the glints moved first.
- The frog blinks with its eyes, not lids: a lid sliding 0.07 down, as the
  old `Frog_Blink` did, cannot cover an eye big enough for the glint rule.
  `Frog_Blink` (12 frames at 24 fps, shut from frame 5 to 8, as before)
  squashes each `Frog_Eye_*` along the head's up axis toward the height of
  its eye dome's centre, down to 0.1 of its height: every point moves
  closer to the dome's centre, so the top of the eye sinks under the green
  dome like a lid coming down, nothing stands off the dome, and a thin ink
  line is left. Each `Frog_EyeGlint_*` shrinks onto its own centre and
  takes the same squash: about half size at frames 2 and 11 and gone from
  frame 3 to 10, while the eye is at about half its height or less, so it
  never reaches further past its eye than at rest and never sits on the
  green. `Frog_Eyelid_*` stay hidden nubs and nothing moves them.
  `frog.py` writes the clip on every rebuild, and its
  check prints how much eye shows in each frame from the game camera's
  height and any glint off its eye (`BLINK`).
- The eight winter animals (`WinterFox`, `WinterStoat`, `WinterRoeDeer`,
  `WinterReindeer`, `WinterRobin`, `WinterOwl`, `WinterWoodpecker`,
  `WinterPenguin`) have no clips: `entities/winterRig.ts` finds their nodes
  by name and poses them, and `entities/winterActPoses.ts` adds what they do
  between walks and flights (grazing, pouncing, preening). Those acts tip
  the whole body on a carrier and turn the legs back against it, so feet
  stay planted. Every mesh node is a joint with its origin on its
  pivot. `<Name>_Body` is the root; `_Head`, the legs (`_LegFL`, `_LegFR`,
  and `_LegBL`, `_LegBR` on the four walkers), `_WingL`, `_WingR` and
  `_Tail` are its children; `_EarL`, `_EarR`, `_EyeL` and `_EyeR` are the
  head's; each `_GlintL` or `_GlintR` is its eye's only child. The fox
  alone has `WinterFox_TailTip`, the white brush tip, as its tail's only
  child, so the sleeping fox can tuck the tip under its chin. It curls
  to whichever side faces the camera (`entities/winterFoxCurl.ts`). A blink
  squashes the eye nodes, the glints with them, and hides the glints while
  the eyes are shut. Each animal's module (`party_animals/winterfox.py` and
  so on) builds the whole rig in an empty file (`FROM_SCRATCH`);
  `party_animals/winter.py` holds the rig builder, the code poses
  (`woodland_poses`, `stoat_poses`, `bird_poses`: keep them in step with
  `winterRig.ts` and `winterActPoses.ts`) and the checks. Run the checks
  after a new act: a joint that has only ever turned a little may open.
  `playwright.winter-behaviours.config.ts` in `apps/garden` captures every
  act at six moments. Three things in the game depend on the models and change
  with them: the stoat's white fur vertex colour, which
  `winterAnimalGeometry` swaps for brown outside winter; the three outline
  points `penguinSlide.ts` tips the penguin over; and the fox's nose and
  tail tip in `winterWildlife.unit.ts`.
- Design in the pose players see: the stored pose for animals that code
  poses (cow), the idle clip's first frame for clip-animated animals (cat).
  A .blend with clips on NLA tracks opens with a clip evaluated into the
  pivots it drives, so its loaded state is not the rest pose the GLB
  carries; use `clip_pose_space` to design and `glb_rest_pose` before code
  pose checks on animals that have both clips and code poses.
- Author legs, feet, wings and tail slices in their own pivot frames, so
  every clip and procedural rotation moves them cleanly.
- Some rigs keep pivots at the model origin: the bat's wing root pivots.
  A joint there cannot hide inside a sphere on the pivot. Cut where the
  relative motion only slides along the surface and let an overlapping pad
  stand clear of the body by more than the parts move. A panel on a pivot
  that turns about the model origin, away from its joint, fans out as a
  spike (the bat's first wings did at the top of every flap), so a segment
  that folds needs its pivot on its joint.
- The slug's pivots sit at its joints (moved there from the model origin
  for #5922). Its body is four segments cut on shared rings from one loft:
  `Slug_Head`, `Slug_MiddleBody` under the mantle, `Slug_RearBody` and
  `Slug_Foot`, the tail end of its foot. Each body pivot is on the ground
  on the centre line: the head's at the joint behind it, the rear's and the
  foot's at the joint in front of them, the middle's halfway between its
  two joints, and the mantle's above the middle's, so the mantle turns with
  it. The eye stalks and the lower feelers (a stalk with a round knob,
  forward, out and up from the face's front corners, so they never read as
  legs) turn about their roots in the head. Past each joint a segment
  carries a dome into its neighbour: one ring of the neighbour's section
  shrunk toward its widest line (`JOINT_DOME`, 28°) and a pole, like a ball
  on the pivot, shrunk by more than the joint bends, so a bend never opens
  a gap. The segments take the uncut loft's normals, so the cuts do not
  show at rest. The pivots are siblings, so `slugRig.ts` carries the head
  and rear pivots on the middle's two ends and the foot pivot on the rear's
  back end, and the joints stay closed while the middle and foot stretch.
  The module moves the pivots on every build (`place_pivots`) and rounds
  the locations, so it gives the same GLB from this rig or from the old one
  with every pivot at the origin. Its checks print, for every code pose,
  the seam step at each joint (how far a joint ring stands out of its
  neighbour, at most 0.012), each segment's lowest point (the feeding dip
  sinks the face 0.026; nothing lifts), the mantle's clearance and the gap
  between the eyes at the independent feeler wobbles. A slug arriving or
  leaving fades with an ordered dither on the pixel (`slugFade.ts`), never
  by blending: blended, the domes inside each joint show through as bands.
- The bat's wing folds at the elbow and the wrist. Each wing is three
  membrane panels, one per segment on the pivot that turns it: the arm on
  the root pivot, the forearm on the elbow pivot, the hand on the hand
  pivot. Bones run along the leading edge and fan from the wrist to the
  three finger tips; the joints are on the bone axis, and every joint is a
  ball centred on its pivot (the upper arm's and forearm's end caps at the
  elbow, the cream thumb knob at the wrist that holds the open bone ends),
  so it stays closed at any angle. The elbow seam runs straight back from
  the elbow. The hand seam runs from the wrist diagonally back to the
  trailing edge next to the arm panel, so the hand panel holds the membrane
  behind the forearm out to the fifth finger and takes it along when it
  folds. A forearm panel that reached back to the fifth finger stayed
  behind as a bare, pointed corner once the hand swept back. The arm
  panel's back corner is cut the same way (the forearm and hand panels fill
  it while the wing is spread), and the forearm panel's back edge stays
  inside the arm panel's when the elbow folds. Each outer panel reaches
  0.06 under the inner one. The clips only turn the forearm and hand back
  over the inner panel, never forward off it, and the hinge about the long
  axis lifts a seam by less than half the membrane's thickness, so no gap
  opens. `Bat_Flap` keeps the wing spread through the downstroke and folds
  it on the upstroke, the hand trailing down, which brings the wing tip
  about a quarter closer to the root; `Bat_Glide` leaves the joints at
  rest. The R wing is an exact mirror of the L wing. `batAsset.unit.ts`
  checks the pivots, the fold, the seams in every clip, that the forearm
  panel never trails the folded wing, and the mirror.
- Feet stand on the ground at rest, within 0.03 model units in clip poses.
  Facing does not change. The size rule is in [Proportions](#proportions).

### Proportions

| Body type | Examples | Head to body volume | Body length to height | Visible leg |
| --- | --- | --- | --- | --- |
| Farm animal | cow, horse, goat, sheep, piglet | 0.55 to 0.7 (cow 0.66 with muzzle) | 1.35 to 1.5 (cow 1.43) | 10 to 15% of height (horse about 18%, set by its knee pivots) |
| Pet | cat, dog, rabbit | 0.85 to 1.1 (cat 0.95) | 1.25 to 1.4 (cat 1.31) | under 15%, mostly socks |
| Bird | chicken, small bird | 0.6 to 0.9 | one egg, about 1.2 | short capsule legs on round feet |
| Small critter | frog, squirrel, slug, bat, hedgehog | 0.8 to 1.2 | one bean | stubs, often hidden |
| Insect | bee, ladybug, butterfly | not applicable | one rounded body | none or tiny |

- One soft superellipsoid per body and per head (`blob`), exponents 0.8 to
  0.95, the belly side flatter (0.55 to 0.75), the rump 4 to 12% wider than
  the chest. Never a cluster of spheres.
- Leg pivots fix how long a body must be, so a short body reads short by
  height, not by cutting its ends: raise the back into a full haunch, fill
  the low chest that holds the front leg tops, and let a pet's head reach
  back over the chest. A long low body reads as a log (the first pilot cat
  was 1.73).
- Head and body overlap directly, at least 0.05 model units at rest and in
  every clip (cow 0.125, cat 0.12). No neck lump: a neck node stays hidden at
  rest and only fills the joint when the head dips to graze. The horse is
  the exception: its mane rides on `Horse_NeckPivot`, which grazing pitches
  67°, so it keeps a thick, flared neck under the mane. Measure its neck in
  the body and its head in the neck.
- Heads may grow about the head pivot, but never past the body's volume.
  Round-faced animals (cow, piglet) may have a head wider than the body (cow
  1.24 against 0.98). Long-faced ones (horse, goat, sheep) keep the head
  narrower than the body, or they turn into bobble-heads.
- Size (decided 2026-12-03, #5921): at its runtime scale an animal's height
  and length stay within about 10% of the model the redesign replaced (the
  GLB at the branch point, `32f6305e9`), in game units, so pens, homes and
  paths still fit. Width may grow with the bigger heads. Retune the runtime
  scale to meet it, never shrink the model: cow 0.59, sheep 0.44, goat
  0.365, chicken 0.30, cat 0.33 and rabbit 0.32. The horse (1.0), piglet
  (0.44), dog (0.46), critters and insects keep theirs. The farm animal
  scales are in `entities/farmAnimals/farmAnimalModelScales.ts`, the cow's,
  cat's and rabbit's in their entity files. Recorded exceptions:
  - horse height +11% (a taller head);
  - goat length −10.7%, and its horn tips stand 10.5% higher (+9.2% by
    extent);
  - cat length −22.4% and height −18.7% by extent: its head and ear tops
    (0.40) are where they were, but the old cat's raised tail stood 0.10
    above its ears, and the cat may be no taller than the dog; its width
    falls with them (−11.0%);
  - piglet width +21%, dog width +16% and cow width +15%;
  - slug, bee and butterfly height (+13.7%, +15.1% and +36.1%, which is
    0.017, 0.010 and 0.013 game units): the decision keeps the critter and
    insect scales, and the question it answered listed these heights.

  Pairs by height, top above ground: horse/cow 1.24, piglet/chicken 1.25
  and dog/cat 1.00, in the order horse > cow > goat ≥ sheep > piglet >
  chicken (the goat is taller than the sheep only by its horn tips).
- A world-unit constant that follows a model moves with its scale by the
  same ratio: gait cycle distances, swim depths, walk and resting bobs, hop
  stride and heights, the grounding-shadow half sizes and cutoff height
  (`actorGroundingShadowRegistry.ts`) and a walk clip's playback ceiling set
  against a gait cycle (the cat's `catWalkAnimationMaxTimeScale`, 1.45 →
  1.84). Opacity and the footprint growth factor do not move. Speech-bubble
  and heart heights stay over the model's top, which a bigger head raises:
  the cow's 1.4 and 1.32 stand 0.115 and 0.035 over its horn tips, as at the
  branch point. Check every home in the game (see [Verify](#verify-1)).
- From behind, a big-head animal reads as a head on a body. That is the toy
  style (decided 2026-12-03, #5921): ears, horns, tails, manes and back
  markings tell the animals apart from behind. Do not blend head normals
  into the body to hide the join. The one fill is the cow's, at no triangle
  cost: the front of its loaf's upper half widens by up to 25% and rises by
  up to 0.06 (`shoulders` in `cow.py`), so from behind it shows shoulders
  under the head, not a ridge. `Cow_Body` stays 0.975 wide
  (`cowAsset.unit.ts`: 1.04 or less).
- `proportion_report` measures closed volumes, so judge by eye where it
  cannot: a wool bonnet shell (sheep) is not counted. A small critter whose
  head pivot only nods a few degrees may carry the whole head-and-body bean
  on the head node, with the body node a nub (bat); the ratio does not
  apply, and wing, tail and leg roots must stay buried through the nod.
- Insects and other critters under about 20 pixels on screen read by
  silhouette and colour blocks first. Their faces follow the insect
  exception in [Budget and detail](#budget-and-detail).

The hedgehog (`hedgehog.py`, 2,208 triangles) is a small critter: a bean
body, a big cream head ball (head to body volume 0.81) with the critters'
eyes, glint and blush, a short snout with an ink nose button, small round
ears with a pink lining at the top corners of the face, and acorn-cap
mitten feet. Its spines radiate from the face like the avatar's: 22 tufts
in rows, 8 on the head and 14 on the body. Each tuft is the tangent hull of
a buried, open base circle and a round tip (`tuft`), 8 segments round,
wider across than it stands, and leans away from the face so each row lies
over the roots of the next. Rows alternate their tufts, and the tallest,
biggest tufts run along the middle of the back, so from behind the coat is
one round dome with a spiky outline. Only the outline tufts (the crown row
over the face, the outer flanks and the rump) have a nut caramel tip,
starting where the side meets the round tip; a tip on every tuft reads as an
even grid of dots from behind. The tufts stand on a conker cap whose fringe
of nine rounded points (six rim vertices each) frames the face. The spines
are the one exception to "no spikes on the head silhouette"; the cheeks
stay clear, and it has no smile. Its rig has one material,
`Material.Hedgehog.Palette`, which reads the "Color" attribute, so every
node keeps it and each face carries its colour as a vertex colour
(`rebuild_coloured`); the ear lining is a vertex-coloured pad, which needs
no lining node. Its one roughness, 0.55, serves coat, face and eyes; the
modelled glint carries the eyes' shine. Because the eyes, glints and
linings share the head primitive, the game keeps the hedgehog at its
authored geometry at every distance (`cloneHedgehogModel` calls
`keepAuthoredModelDetail`): the derived model LOD would sink those pads
under the head. `check` measures attachment and proportions on the closed
core forms (bean, head ball, snout), since the tufts' open bases sit inside
the body. Its glints are islands of `Hedgehog_Head`, so the kit's
thickness report gives that node the glint floor and `head_island_report`
picks the glints out by their vertex colour, holding them to 0.02 and every
other head island to 0.03. `hedgehogModel.unit.ts` bounds each mesh's box
turned with its node, so the crown tufts stand at most 26° either side of
the top, with the ears just outside them, keeping the sniffing head inside
0.25 wide. Its clips are idle, walk and sniff; code poses the rest
(`hedgehogActs.ts`). To roll up, the body turns its smooth front down to the
ground, so spines come round to where the face was, and the head shrinks
inside.

### Face kit

Tune faces to the game camera, which looks down at about 30 to 35 degrees,
not to a front view. Features in the lower half of a head shrink and hide
from that camera.

- Eyes (`eye`): tall ovals, 28 to 32% of head height on farm animals and
  about 36% on pets, about 20 to 24% of head width, set wide (0.2 to 0.27
  head widths from the centre) so both read in three-quarter views. Put the
  centre at or above the middle of the head (cow 0.2, cat 0.065 above the
  head centre); the surface there already tilts the pad toward the camera.
  Ink violet `#5c4590`, gloss 0.35, domed. Never black.
- Critters at a runtime scale of 0.28 or less (squirrel 0.2, frog and slug
  0.21, bat 0.25, small bird 0.28) and the hedgehog, drawn at its own size,
  have big eyes, about half the head height (the small bird's about 60%),
  sized when the glint floor was 0.03. Their glints are 0.02 game units
  across where they show (0.07 to 0.1 model units on the small critters),
  0.38 to 0.46 of the eye's width, with ink all round them. The chicken, at
  0.30, has a pet's eye.
- Where a behaviour pitches the head down, the camera sees the crown: eyes
  high on the face and big ears standing out level from the upper head, lining
  up, keep eyes, pink and gold in view. Seen from the game camera, about 35
  degrees above the ground, a forward-facing face has lost about half its view
  by 40 degrees down and turns edge-on near 55 to 65 degrees (at 64 degrees
  the cow showed mostly its crown, horns and ears, with little eye). Keep a
  lowered face at 40 degrees or less. Where the muzzle must still reach the
  ground, lower the head by moving its pivot in code as well as pitching it:
  the cow's graze (`cowGrazePose` in `entities/cows/cowPose.ts`) pitches
  `Cow_NeckPivot` 45 degrees down, drops it 0.25 and moves it 0.1 forward, and
  tips the head 5 degrees back up, so the face looks 40 degrees down and the
  muzzle rests 0.043 model units above the hoof soles (0.018 at the top of a
  breath), clear of the front legs. `procedural_report` applies the position
  offsets as well as the rotations, so check such a pose there.
- Glint (decided 2026-12-03, #5921): `#fff4dc` at the upper left, the same
  world direction for both eyes, at least 0.02 game units across where it
  shows (`kit.GLINT_MINIMUM`; every other visible part keeps the 0.03
  floor), about 0.4 to 0.5 of the eye's width (critters about 0.4) and fully
  inside the eye. `eye` places its glint `glint_raise` of the eye height up
  and `glint_side` of its width out. At the defaults, 0.24 and 0.2, a glint
  about half the eye's width hangs over the rim and is clipped thinner, so
  pass smaller values: cat 0.17 and 0.12, chicken, cow and horse 0.18 and
  0.12, goat 0.18 and 0.11, sheep 0.2 and 0.15, dog 0.23 and 0.12. At the
  defaults the horse's left glint touched the rim, and the cow's was 0.34 of
  the eye's width and could not grow there. Modules that build their own eye
  (`rabbit_eye`, the piglet's `glossy_eye`, the squirrel, hedgehog, small
  bird, frog and slug) or their own glint (the bat's `glint`) place it the
  same way. Check it straight down the eye's normal: no glint pixel may
  touch anything but the eye.
- Iris only where the species needs colour to read, such as the cat's green.
  Raise the ink pupil so the iris shows as a crescent at least 0.03 game
  units tall below it, at the runtime scale. A thin ring all round vanishes.
  The cat's pupil (`PUPIL` in `cat.py`) is half the eye's height, raised 0.2
  of it, and leaves 0.031 to 0.032 straight down each eye; its old 0.6
  raised 0.18 left only 0.027 once the scale went from 0.42 to 0.33.
- Blush (`blush`): a pink oval below and outside each eye, about 0.4 of the
  eye height and 0.8 of its width. On pink skin it uses the stronger blush
  role, or it disappears (piglet). An asset with no pink material uses a
  cheek marking of the species instead (the small bird's white cheek).
- Mouth (`smile`): an ink tube only where it stays 0.03 game units thick,
  measured across the tube at its narrowest, not as 2 × radius × scale: a
  tube of n segments is r(1 + cos(180°/n)) across there, 1.81r for 5
  segments and 1.90r for 7. The cow's five-sided smile takes radius 0.0285
  at scale 0.59 and the sheep's 0.038 at 0.44 (0.030 game units each).
  Leave it out where it cannot (the cat), or where the tube would be wider
  than about 15% of the muzzle and read as a moustache (the dog and goat).
  Never a low-contrast line in a skin colour.
- Muzzle: one smooth form, 70 to 75% of head width on farm animals, gloss
  0.45, ink nostrils. Dark animals get a large light muzzle that frames the
  nose. A muzzle that shares its material with the blush keeps the 0.45
  (horse; `Horse.tsx` leaves it out of the fur roughness). A flat disc such
  as a pig snout is a revolved form, not a cube-sphere, so its rim does not
  show corners up close (`snout_disc` in `piglet.py`).
- Beaks (`beak`): a rounded cone from inside the head, curling a little
  down, flattened top to bottom, its tip at least 0.03 game units across.
- Antennae: a thin `tube` with a ball tip, both at least 0.03 game units
  across at the runtime scale, except on insects.
- Ears with a lining that follows their outline, where the rig has a lining
  node: `slab_leaf_ear` (cow; an even slab with a pad lining that has its own
  clean rim), the sheep's pillow ear, `cone_ear` (cat) and the rabbit's
  ear. Turn the lined face up and forward so the colour shows from the game
  camera. The goat, piglet, horse and dog have no node for a lining under
  the ear pivots the code moves, so their ears are one colour. A pad
  lining stands higher above the ear than the ear's facets sag (0.018 on the
  bat's 12-segment ear), or ridges show through it.
- Do not point an ear's axis at the camera's elevation of about 30°: it
  shows only its edge from the side and reads as a horn. Use a nearly level
  ear with its face up (piglet, about 13°) or one steeper than about 60° with
  a folded tip. No round sticker pads, no spikes or cheek tufts on the head
  silhouette.

### Legs, feet, wings and tails

- Legs (`pivot_leg`): round capsules, 10 segments, the top sphere centred
  on the hip pivot. A top buried in the body takes `arc=1`, which saves
  about 48 triangles a leg for the rims. Move a leg only along the pivot's
  swing axis (local X) to tuck it under the body. The top reaches at least
  0.02 into the body in every pose.
- Two-segment legs (horse knees, frog hind legs): `limb_segment` from the
  hip to a ball centred on the knee pivot, then `pivot_leg` on the knee with
  a top radius about 0.95 of the ball, so the knee never opens or z-fights.
  The horse's thigh is a cone a little narrower than the knee dome, open at
  both buried ends, that ends inside the lower leg's dome: 20 triangles and
  no knee ball.
- Legs with no hip pivot: the dog's code swings `Dog_Leg_*` about their own
  middle and moves `Dog_Paw_*` on their own. Use `mid_pivot_leg` with the
  top buried deep in the body, closed paws, and check `joints` at the swing
  extremes with the paw offsets the code applies.
- Feet (`pivot_foot`, `hoof_profile`, `paw_profile`): revolved about the leg
  axis, the top rim ending on the leg radius, so leg and foot meet on one
  clean circle. Only for a foot under the same pivot as its leg. Hooves are
  wider than the leg (cow 0.19 against 0.145). Pet paws are tall white
  socks. Hoof and paw rims are outlines the camera sees up close, so give
  them more segments than the leg: `pivot_foot_rings` with `HOOF_RINGS`
  (1, 8, 16, 16, 12, 10: a coarse sole, 16 segments on the wall and rim,
  stepping back to the leg's 10; 114 triangles) or a paw set such as the
  rabbit's `PAW_RINGS`.
- Where a clip leaves the legs at a stored tuck (the cat's idle keeps 0.663
  rad), keep the legs short and the feet under the body so the tuck reads as
  a stance.
- Wings (`wing_panel`): one rounded teardrop panel per wing node, rooted at
  the wing pivot just inside the body, the flat face toward the camera.
  Butterfly wings are a fore and a hind panel per side. Each bat wing is
  three rounded pillow panels with bones, one per segment, on the root,
  elbow and hand pivots (see [Rig contract](#rig-contract)).
- Tails (`sliced_tail`): one Catmull-Rom curve through the tail pivots, cut
  into one tube per pivot node on shared rings, buried in the body at the
  root. Joints are spheres centred on the pivots. A colour tip meets its
  neighbour on a shared ring with a joint ball (`collar="ring"`), which
  leaves no sawtooth at the seam. Give the slices the normals of the uncut
  tube (`shared_normals` in `horse.py`), or every pivot shows a band, and
  check that short, thick slices face outward (`_orient_by_vote`). No kinks,
  gaps or zig-zag seams in any pose. A tuft or puff at the end is light or a
  body colour and hangs no lower than the hock, or it reads as a fifth foot.
- Horns: short and chunky, still rising at the tip. A tip that levels off or
  hooks forward folds into a ring from the game camera.

### Markings

- Coat patches, bibs and bellies are decals (`decal`): smooth outlines from
  2 or 3 harmonics with amplitudes of 0.16 or less, 14 or more segments (18
  to 20 on big patches, with a coarser interior through `inner_segments`)
  and 3 rings, lifted 0.012 to 0.02 above the body (more on a coarser body;
  the cow uses 0.02) with the rim tucked 0.012 to 0.014 under it. With fewer
  rings or less lift the body shows through. Check that the plateau clears
  every body vertex under it whenever the body's resolution changes: at
  body resolution (5, 7, 5) one vertex stood 0.0006 above the cow's rump
  patch and showed as a cream dot at zoom 500; at (7, 9, 7) the patch clears
  by 0.0035. A big patch on a curved body also needs enough inner points to
  keep its flat inner triangles above the body: the goat's saddle takes 16
  (`PATCHES` in `goat.py`); with 12 a withers vertex stood 0.0025 above it
  and showed as a cream speck while the goat browsed.
- Few, bold patches that wrap over the back, since the camera sees the back
  first: 2 to 4 patches covering 30 to 40% of the top view. No straight-edged
  outlines. Only put a marking where a game view sees it: the cat's bib sat
  behind its head and its belly faces the ground, so both are nubs now.
- Spots are for species whose markings are spots (ladybug, frog back spots):
  `spot`, few and big, at least 0.06 game units across. No polka dots on
  fur. Insects are the exception (see [Budget and detail](#budget-and-detail)):
  their spots are 0.011 (the butterfly's outer wing spots) to 0.029 game
  units across (the ladybug's).
- Stripes that go all the way round (bee stripes, collars) are
  `band_decal`s, with both edges tucked like a decal.
- Where parts must read as one surface, give them the underlying form's
  normals as custom normals; the glTF export keeps them. A decal the runtime
  recolours to the body colour (the horse's pinto patches on five of six
  coats) otherwise shows its outline through the shading, and a neck that
  blends into head and body shows a seam (`adopt_normals` and
  `blend_normals` in `horse.py`).
- A marking node stays under the same pivot as the body it lies on. Coat
  variants share one geometry (the cow test pins the shell at 0.035 or less).
- Dark animals carry light accents at the face and the ends (muzzle, socks,
  tail tip), so they still read at night.

### Colour and materials

| Role | On screen | Roughness |
| --- | --- | --- |
| Cream fur, light and shade | `#f2e0c0`, `#eddab8` | 0.8 |
| White fur, light and shade | `#f2ddbe`, `#e8d4b5` | 0.8 |
| Brown patch | `#c46c3a` | 0.8 |
| Slate patch (the "black" cow) | `#73708f` | 0.8 |
| Pig skin pink | `#f6929a` | 0.6 |
| Muzzle and snout pink | `#f6a59a` | 0.45 |
| Inner ear and blush | `#f59a92` (cat `#f49aa6`) | 0.8 (cat 0.55) |
| Blush on pink skin | `#f0647f` | 0.8 |
| Horn | `#efbd62` | 0.55 |
| Hoof | `#8e6f80` | 0.55 |
| Eye ink, nostrils, smile | `#5c4590` | 0.35 |
| Glint | `#fff4dc` | 0.35 |
| Cat iris | `#a8dd5a` | 0.35 |

Cream and white are warmer than they look in the file: the cool fill takes
saturation off them on screen. The earlier `#f0e6d6` white showed 0.05 to
0.06 at noon against the 0.10 floor for neutrals; these values show 0.11 to
0.15. Sample them in the game.

Pig skin is a pastel below the 0.55 saturation floor for main surfaces; a
saturated pink read lipstick red. Cool pinks drift toward lilac on screen,
so author pinks about 10 degrees warmer than the target. The value floors
apply to the sunlit colour: the shaded half of a dark accent, such as the
goat's charcoal beard, goes darker like everything else in shade.

Flat colour only, no textures. Author on-screen colours through
`screen_to_albedo` (`apply_colours`). Where code overrides a colour (cat fur,
horse variants, rabbit coats, bird, bee, butterfly and ladybug colours, cow
coats), author the runtime albedo itself so the file matches the game, and
keep the material names the code looks up. Where code also sets roughness,
it keeps the face kit's gloss on ink, glints and muzzles (`Bees.tsx`,
`Horse.tsx`).

### Budget and detail

- About 3,800 rendered triangles per farm animal, pet or chicken, never
  more than 15% over (4,370), and about 2,000 per small critter, small bird
  or insect, never more than 15% over (2,300) (decided 2026-12-03, #5921).
  Spend above about 3,450 only where an outline is large on screen. The cow
  renders 4,338 (4,782 in the file with both coats), the horse 4,240, the
  sheep 3,590, the rabbit 3,444, the cat 3,436, the dog 3,432, the goat
  3,418, the piglet 3,408 and the chicken 3,216; the critters and insects
  1,950 to 2,294 (the small bird 2,154).
- Spend triangles where the camera sees an outline: head and body
  silhouettes, ear and lining rims, hoof and paw rims. Save them on hidden
  parts: buried leg tops (`arc=1`), soles, decal interiors.
- The outline bar: at the runtime scale, zoom 500 and DPR 1, the 95th
  percentile of the outline error against a resolution-32 build of the same
  module stays at about 1.5 CSS px or less on heads and muzzles and about
  2.5 on long bodies. Measure it on each part's outline mask from the game
  camera at 8 rotations, 4× supersampled, raising only the parameters being
  tuned in the reference. The cow measures 1.4 on its head, 1.7 on its
  muzzle (front view) and 2.0 on its body; the horse 1.5 on its head, 1.8
  where the head crosses the body or meets the neck, 0.5 on its muzzle and
  2.3 on its body; the sheep 1.1 on its head and 1.8 on its fleece; the goat
  1.5 on its head and 1.35 on its body. The other animals measured under
  the bar at their resolutions.
- Cube-sphere resolution 6 or 7 for big bodies and heads (7 on the goat's,
  sheep's, piglet's, dog's and rabbit's heads and the piglet's body), 8 for
  the heads that fill the screen at the closest zoom (cow, horse), set per
  axis for long bodies (`blob(res=(7, 9, 7))` on the cow and horse,
  `(6, 8, 6)` on the goat), 6 for the cow's wide muzzle, 4 or 5 for other
  muzzles, 2 or 3 for small parts. The horse's revolved muzzle takes 28
  segments, its swept neck 24 and the sheep's fleece 48 round the girth. 10
  segments for legs (the kit's `LEG_SEGMENTS`), 16 on hoof and paw rims, 6
  for horns with the buried root left open, 8 for other tubes
  (`TUBE_SEGMENTS`), 8 to 10 for tails, 14 to 20 for ears and decal
  outlines.
- A mesh node that holds a glint stays under 60 triangles. The model LOD
  (`scene/modelLodGeometries.ts`) leaves meshes under 60 triangles as they
  are and simplifies the rest; simplified, the sheep's and small bird's
  glints lost about half their area at the far tier and the dog's 88%. A node
  with two glints takes 9 segments, 27 triangles each (`GLINT_SEGMENTS` in
  `dog.py`, `sheep.py` and `birdsmall.py`): `Dog_Tag`, `Sheep_EyeGlint_L`
  and `BirdSmall_Pupil_L` hold 54. The insects fall outside this:
  `Bee_BodyHighlight` (both bee glints) and `Ladybug_Eye_L` and `_R` (eye
  white and glint) hold exactly 60. On WebGL they keep all of them: an animal
  is one skinned draw there, and its parts of up to 60 triangles stay as
  authored at every tier. Native WebGPU and the entity previews still
  simplify them, the bee's to 44 and 16 triangles at the medium and far tiers
  and the ladybug's eyes to 40 and 42 at the far tier. The hedgehog's glints
  are islands of `Hedgehog_Head`, which the game keeps at its authored detail
  (`keepAuthoredModelDetail` in `hedgehogModel.ts`).
- On WebGL every opaque part of an animal is in one draw (see
  [docs/game-fauna-world.md](./docs/game-fauna-world.md#one-draw-per-animal)),
  so a separate part costs triangles but no draw. A part keeps its own draw
  when it is transparent, textured, vertex coloured or mirrored by a negative
  scale. Materials that differ in more than colour, roughness and metalness,
  such as side or emissive colour, split the animal into one draw per kind.
- No visible part thinner than 0.03 game units at the runtime scale (cow
  0.59, cat 0.33, chicken 0.30; the scales are in the entity code and
  `farmAnimals/farmAnimalModelScales.ts`), glints 0.02 (see
  [Face kit](#face-kit)), checked across the part. The check measures each
  part's own extent, so look at mostly buried parts such as ear linings from
  the side as well, and measure a curved tube across its section (see the
  mouth). A small blob is checked like any part: at the cat's 0.33 the
  nose's height and depth must each reach 0.091 model units. Grow those and
  keep the width, with a stronger taper (`NOSE`, `NOSE_TAPER` in `cat.py`),
  so it stays a small triangle; a uniform 1.24 times read as a pink pad.
- Insect exception (confirmed 2026-12-03, #5921; the faces stay): at the
  bee's 0.095, the ladybug's 0.085 and the butterfly's 0.108 runtime scale,
  0.03 game units are 0.28 to 0.35 model units, a third of a ladybug's
  shell. Body, head and wing masses meet the 0.03 floor. The rest, as the
  kit's thickness check measures it in game units: eyes 0.014 to 0.017
  wide, antenna stalks 0.009 to 0.012 with 0.011 to 0.014 tips, legs 0.008
  (bee) to 0.014 (ladybug; the butterfly's are hidden), the bee's stinger
  0.014, mouth and blush 0.008 to 0.009 (the bee's smile tube is 0.004 at
  its narrowest), pupils 0.009, glints 0.004 (ladybug) to 0.007 (bee,
  butterfly), spots 0.011 (the butterfly's outer spots) to 0.029 (the
  ladybug's) and the butterfly's wing bands and abdomen stripes 0.022 to
  0.028. 0.01 game units is 5 CSS px at zoom 500 and 1 px at zoom 100, so
  these read as colour blocks at the default zoom.
- Smooth shading, no modifiers, no geometry nodes. Shapes that meet do so
  on purpose: overlapping, tucked under, or on a shared circle.

### Verify

1. Run the module. The runner prints the size in game units at the runtime
   scale against the branch point (`size_report`: length and height beyond
   10% are marked `<--`, width only says how much it grew), the proportions
   (`proportion_report`), the triangles against the budget, the thickness at
   the runtime scale (glint nodes are listed with their own 0.02 floor,
   `floors` in `thickness_report`) and,
   for every clip at 8 frames (`clip_report`) or every procedural pose
   extreme (`procedural_report`), the foot height, how deep legs, head and
   tail sit in the body, any foot clipping and any `joints`. Fix every
   `LEG GAP`, `HEAD FLOATS`, `TAIL GAP` or `JOINT GAP`. Procedural poses
   apply the rotation, position and scale offsets the entity code writes,
   with three.js semantics (`apply_pose`), including body bob and breathing.
   Read the checks from a run without `--glb-dir`: exporting first leaves
   the clips' state changed and moves a few lines (the bat's, the cat's).
2. Export with `export-game-assets.py`, check that `glbdiff` is `ok`, bump
   the version and run the asset and fauna tests.
3. Look at a contact sheet in four rotations and in the clip poses, then in
   the game: `/debug/animals` (herd and path buttons) and the `fauna-heavy`
   profile at midday, sunset and night (`&mode=night`), at the far zoom and
   at the closest zoom (500), where faceting on outlines shows. Bees fly only
   by day (`isBeeActive`), so check them in the late afternoon, and bats
   only at night. `/debug/entities/<Name>` shows only the animals that are
   blocks: cow, goat, horse, rabbit and sheep.
4. After a size or scale change, check the homes on `/debug/animals`. The
   page reads its layout from localStorage `gredice.debug.sandbox.animals.v1`
   (its buttons write it). Put each home in all four rotations and look at
   zoom 100 and 500, by day (each animal's `home`, `doghouse`, `pillow` or
   `idle` button) and at night (focus the debug HUD's Time slider, press
   Home for midnight, then Shift+Right for each hour). Nothing may cross a
   wall or roof, and at night the dog's tail stays behind the dog house's
   round back vent: with `dogHouseNightRestInset` 0.35 the tip stays 0.006
   behind it at the clip's farthest frame, and 0.36 lets it out. The model
   LOD keeps a tier until a model is 12% past the threshold
   (`selectModelLod`), so check small animals after a fresh load and after
   zooming out and back: at zoom 100 on Medium the cat (76 px) and the
   chicken (70.5 px) load at the medium tier and stay at the far tier after
   a zoom-out, and their eyes and glints read at both.

Known exceptions, from the clips and code rather than the models:

- The cat's PreyWatch and Crouch put its paws 0.14 below the ground and
  LayDown, LyingIdle and StandUp 0.21 (the clips lower the body pivot; the
  pillow hides it).
- The cow's breathing lowers its feet 0.025 (the code scales the body pivot,
  legs included) and its trot bob lifts them 0.033. The horse's trot lifts
  all four hooves up to 0.059 (the clip raises the body pivot 0.04).
- The squirrel's Forage puts its front paws 0.08 to 0.11 below the ground
  (the clip lowers the body 0.05 and pitches it 10° while the paws dig);
  Bound and Scamper each have one front-paw frame at about −0.04.
- In the goat's browse pose the head reaches only 0.027 into the body;
  `Goat_Neck` fills the joint.
- The piglet's wallow rolls its body pivot 0.2 rad each way, which dips the
  feet on one side below the ground.
- At home the cow's rear half stands under its shelter roof with its body
  through the trough, the sheep's back passes under the fold's gate rail,
  the rabbit sits on the hutch ramp and the goat's hind legs stand on the
  shelter platform. All of these were there at the branch point.
- Facing straight away from the camera, a big-head animal's head rises
  above its speech-bubble anchor on screen, so the bubble's tail lands on
  the head (the cow's did at the branch point too). Since the bigger heads
  of #5874 the sheep's and piglet's bubbles also cover up to about 9 and 6
  px of the head's top at zoom 100 in back views.

## Avatar

Every profile avatar a player can pick (`packages/ui/src/Avatar/assets`) has
a figure the player walks round the garden as: the portrait come to life as
a toy. `FarmerAvatar`, the gardener of the `farmer-male` portrait, is the
default, for players with no avatar, a custom picture or an unknown one, and
for the farm's own farmer. The figures follow the
[Animals](#animals) rules where they apply to a person: built from scratch
on the kit, one soft form per mass, the face kit, flat colour, nothing under
0.03 game units.

- Recognisable first. A player must match the figure to the portrait at a
  glance from the game camera: the silhouette (hat, hair, ears, wings,
  beard) and the portrait's colours carry it, then the outfit and the face.
- One family. Every figure shares the rig, the proportions (about 2.5 heads
  tall, a big head with fuller cheeks overlapping a pear-shaped body, no
  neck), the face kit and the finish, so a cat, a robot and a grandma stand
  together. Animals are toys on two legs, like their portraits, except the
  bugs and the frog, which move as what they are (see [Kinds](#kinds)).
- The top of the figure carries it. The camera sees the crown, hat, hair,
  ears and shoulders first.
- Round limbs. Each segment starts on a ball centred on its pivot, so no
  pose opens a joint.
- The portraits' face in the game's face kit: oval ink eyes set wide with a
  glint at the viewer's upper left, big blush, a small ink smile, a round
  nose, short brows or none. Tune it to the game camera:
  - The smile is about as wide as the nose and well below it. A wide smile
    close under the nose reads as a moustache from above.
  - The inner end of each brow is the higher one. Level or lower, the brows
    read as a frown under the fringe.
  - Glasses are thin rims round the eyes, never over them.

### The default figure

Rebuilt 2026-12-07, the owner's pick from three options.

- The portraits' sun hat, worn far back: a tall soft crown, half of it
  under the green band, and a wide brim that slopes down all round and
  frames the head from behind. It is tipped 24° back, so the front of the
  brim rises clear of the face for the game camera.
- Fluffy chestnut hair: a fringe in two tufts under the brim, side locks,
  and a cap behind the ears. The cap stays low at the back, where the brim
  comes down over it; hair standing through a brim shows as a brown patch.
- Round bib overalls with one wide pocket, straps over the shoulders and
  down the back, square gold buckles, and the portraits' open collar. Long
  sleeves and mitten hands. Tall wellingtons on a sole: the trousers' knee
  ball sits in the boot's open top, so the boot turns about the knee.

These parts are the shared builders in `party_avatars/figure.py`
(`overalls`, `limbs`, `head`, `face`, `sun_hat`), and the gardeners reuse
them.

### The avatars

Every built-in portrait has its figure, captured next to its portrait in
`docs/garden-avatars-2026/<avatar id>.png`.

| Avatar | Asset | Kind | Reads as |
| --- | --- | --- | --- |
| `farmer-male` | `FarmerAvatar` | figure | The default: straw sun hat worn far back, chestnut hair, green bib overalls |
| `farmer-female` | `FarmerFemaleAvatar` | figure | The template for new figures: sun hat, two plaits with ties, overalls |
| `bearded-farmer` | `BeardedFarmerAvatar` | figure | Big chestnut beard and moustache, red gingham shirt |
| `grandpa-gardener` | `GrandpaGardenerAvatar` | figure | White drooping moustache, silver tufts under the brim, a little belly |
| `grandma-gardener` | `GrandmaGardenerAvatar` | figure | Red-orange flowered headscarf knotted behind the ear, grey-white curls |
| `flower-gardener` | `FlowerGardenerAvatar` | figure | Wreath of white and pink flowers, long wavy dark hair |
| `orchard-keeper` | `OrchardKeeperAvatar` | figure | Red apple on the hat band, long dark curls, warm brown skin |
| `young-farmer-boy` | `YoungFarmerBoyAvatar` | figure | Child proportions, tousled sandy hair, freckles |
| `young-farmer-girl` | `YoungFarmerGirlAvatar` | figure | Child proportions, two low bunches, big blush |
| `teen-gardener` | `TeenGardenerAvatar` | figure | Green baseball cap worn backwards |
| `braided-gardener` | `BraidedGardenerAvatar` | figure | Terracotta zigzag headband, two thick plaits to the chest |
| `bald-gardener` | `BaldGardenerAvatar` | figure | Bare crown with a horseshoe of hair, round green glasses |
| `rain-gardener` | `RainGardenerAvatar` | figure | Yellow sou'wester and raincoat |
| `winter-gardener` | `WinterGardenerAvatar` | figure | Green ribbed beanie, chestnut beard |
| `beekeeper` | `BeekeeperAvatar` | figure | Cream hat with a veil round the sides and back, the face left open |
| `botanist` | `BotanistAvatar` | figure | Big round head of brown curls, a leaf above the ear, round glasses |
| `garden-chef` | `GardenChefAvatar` | figure | Tall pleated toque with a herb sprig, dark moustache |
| `garden-robot` | `GardenRobotAvatar` | figure | Ivory helmet, violet visor with amber eyes, a sprout on top |
| `wooden-robot` | `WoodenRobotAvatar` | figure | Blocky honey-wood head, moss on the crown, a wind-up key |
| `butterfly` | `ButterflyAvatar` | flyer | Hovers on big orange, yellow and teal wings with dotted borders |
| `bumblebee` | `BumblebeeAvatar` | flyer | Round striped bee in a brown hood, buzzing cream wings |
| `ladybug` | `LadybugAvatar` | crawler | Red spotted dome on six plum legs, upright antennae |
| `garden-frog` | `GardenFrogAvatar` | hopper | Squat green frog in a leaf-green bucket hat, cream chin and belly |
| `hedgehog` | `HedgehogAvatar` | figure | Crown and back of soft spines round a beige face, a leaf on top |
| `rabbit` | `RabbitAvatar` | figure | Tall pink-lined ears through the brim of a sun hat |
| `garden-cat` | `GardenCatAvatar` | figure | Marmalade tabby with a green neckerchief, ringed tail |
| `fox-gardener` | `FoxGardenerAvatar` | figure | Tall pointed ears either side of a green cap, bushy tail |
| `mushroom-sprite` | `MushroomSpriteAvatar` | figure | Huge red toadstool cap with cream spots, a leaf collar |
| `garden-gnome` | `GardenGnomeAvatar` | figure | Tall pointed red hat, big cream beard, belted green tunic |

### Colours

Colours are the on-screen colour of a sunlit face, authored in each
module's `COLOURS`. The gardener portraits' palette, shared by every figure
that wears it:

| Role | On screen | Roughness |
| --- | --- | --- |
| Straw, crown and brim | `#f4c152`, `#f9d470` | 0.55 |
| Forest green: overalls and hat band, pocket | `#379a50`, `#55b76c` | 0.8 (band 0.55) |
| Cream shirt, collar | `#f2e4c6`, `#fbf0d8` | 0.8 |
| Skin | `#f9be82` | 0.55 |
| Blush and nose | `#f5976a` | 0.6 |
| Chestnut hair and brows | `#9c5630` | 0.55 |
| Boots, soles | `#a8603a`, `#8f5530` | 0.55 |
| Gold buckles | `#eeb432` | 0.35 |
| Eye ink and smile, glint | `#5c4590`, `#fff4dc` | 0.35 |

- The portraits paint their green and chestnut at a value of 0.31 to 0.46,
  darker than [Colour](#colour) lets a surface be. The figures keep the
  hues and lift the value to about 0.6, the guide's darkest. That is under
  the 0.7 of main surfaces on purpose: it is the portraits' green, and it
  stands apart from the lawn.
- The eyes are ink violet like every face in the game, not the portraits'
  dark brown. Dark markings (spots, stripes, a visor) are ink violet or a
  rich dark brown, never black.
- Creatures take their colours from the garden animal of the same kind
  where there is one (`party_animals/`), so a cat avatar and a garden cat
  read as the same cat.

### Rig

`entities/avatar/GardenAvatar.tsx` poses ten pivots in code (body, head,
shoulders, elbows, hips, knees) and reads their rest heights from the
model. Every figure has the same pivots, named after its asset
(`<Asset>_BodyPivot` and so on) at the positions in `RIG` in
`party_avatars/figure.py`, under `<Asset>_Root`. No code names a mesh node
or a material: they are each design's own, named for what they hold, under
the pivot whose motion they follow (head, hair, hats and antennae under the
head; clothes, wings, shells and tails under the body).
`gardenAvatarModels.unit.ts` pins the pivots for every figure.

`FarmerAvatar` predates the family and keeps the old figure's node and
material names (17 materials, one per node), so some no longer describe
what they hold:

| Node or material | Holds |
| --- | --- |
| `Mouth_L`, `Mouth_R` | The blush |
| `Mouth_C` | The smile |
| `Neckerchief` | The collar |
| `OverallWaist`, `OverallLeg_*`, `LowerLeg_*` | Trousers, thighs, shins |
| `ShirtRed`, `ShirtPlaid` | The cream shirt, the collar |
| `OverallsNavy`, `OverallsLight` | The green overalls, the pocket |
| `SkinShadow` | The pink of blush and nose |
| `Eyes` | The ink of eyes and smile |
| `Neck`, `SleeveStripe_*`, `ShirtPlaid_*`, `SunflowerBadge`, `SunflowerCenter` | Hidden nubs. Two carry `Sunflower` and `SunflowerCenter`, which no part uses, so the names stay in the file |

Renaming these and dropping the nubs is possible, since no code names them.
It changes `assets/game-assets.json` and the generated `GameAssets.tsx`.

### Kinds

Four avatars are not two-legged figures (the owner's call, 2026-12-08):
the bugs move as bugs and the frog hops. Each kind has its own pivots
(`FLYER_RIG`, `CRAWLER_RIG`, `HOPPER_RIG` in `party_avatars/figure.py`)
and its own motion (`entities/avatar/gardenAvatarBugRig.ts`). Pivot names
and parents are the contract; each design places its own pivots, since the
code moves every pivot relative to its rest transform.

| Kind | Avatars | Pivots under the body | At rest | Motion |
| --- | --- | --- | --- | --- |
| `flyer` | `bumblebee`, `butterfly` | head, `WingPivot_L/R` | Hovering, the lowest point at least 0.25 above the ground, at most 1.70 tall | Wings beat by species (the bee buzzes, the butterfly flaps slowly), the body bobs and tips forward when moving; perched, the wings beat slowly and the butterfly folds them up |
| `crawler` | `ladybug` | head, `ElytraPivot_L/R`, `LegPivot_L1`–`R3` | On six feet, 0.40 to 0.60 tall | Alternating tripods; the legs splay under a crouch and tuck in seated; the shell opens in the air |
| `hopper` | `garden-frog` | head, `FrontLegPivot_L/R`, `HindLegPivot_L/R` | Sitting on four feet, 0.50 to 0.85 tall with its hat | One hop per game unit: the body rises 0.28 model units, the hind legs kick back and the hands reach forward; it sits up when seated |

- Seated poses stand on their own: the game crouches a seated avatar, but
  these kinds ignore the crouch on a seat. On a bench, a beach chair or the
  boat, the code lifts the body 0.2 model units, onto the seat where a
  seated figure's seat rests.
- The camera follows the kind: the first-person eye is at 1.0 for a flyer,
  0.42 for the ladybug and 0.5 for the frog (1.2 for a figure); the
  third-person camera comes in closer to the two small kinds, in
  proportion; the speech bubble floats lower over them.
- Each kind's module returns its kind's poses from `poses()`
  (`flyer_poses`, `crawler_poses`, `hopper_poses`), and `check` calls
  `kind_check`. Keep those poses in step with the code.

### Size and budget

- At its runtime scale of 0.697 the default figure is 1.65 game units tall,
  0.84 wide across the brim and 0.75 deep. Every figure stands 1.39 to 1.70
  tall with its lowest point on the ground; wings or a big hat may be
  wider. The collision radius is set in code and is the same for all.
- About 7,000 triangles, never more than 8,000: more than an animal's,
  because the avatar views show the figure from two tiles away. The default
  has 6,806.
- Eye glint nodes stay under the 60 triangles the model LOD starts to
  simplify at.

### Switching

`gardenAvatarAssets.ts` maps each profile avatar id to its asset;
`resolveGardenAvatarAsset` turns the stored `avatarUrl` into the asset and
falls back to `FarmerAvatar`. Each GLB loads only when it is worn.

- `GameScene` reads the signed-in player's profile (the query the HUD
  shares) and mounts the avatar once it has it, so a returning player loads
  only the model they wear. A profile query that cannot run (offline)
  mounts `FarmerAvatar`, and the avatar stays mounted when the profile
  arrives later.
- `useGardenAvatarAsset` decides what an avatar wears, for the player and
  for every visitor. Nothing renders until a model has loaded, so a load
  never suspends or throws into the scene, and a picked model that cannot
  load falls back to `FarmerAvatar`. A newly picked model goes on only once
  its GLB has loaded, with the worn one on meanwhile and kept when the load
  fails. Each model is tried once per pick. Picking it again retries, and
  so does a model another avatar has loaded since. The new rig takes the
  current pose on its first frame (seated, mid-stride or mid-jump), so
  changing the avatar never resets the walk.
- In a public garden the host gives the viewer the player's avatar
  (`localAvatarUrl` on the presence controller; www reads the signed-in
  profile). Without it, `PublicGardenViewer` reads a profile the host has
  cached under `['currentUser']`, and a visitor signed out walks as
  `FarmerAvatar`.
- Visitor presence carries the profile avatar id of the model on screen
  (`avatar: 'garden-frog'`) and whether the visitor sits (`seated`, on a
  seat or in the boat), so other visitors see each one as their own avatar
  in the right pose. It never carries a user id or profile image URL; the
  API accepts only lowercase words joined by hyphens. The default avatar
  and standing are left out. `GardenVisitorAvatar` shows a visitor once
  their model has loaded and swaps in place when they change avatar. Each
  visitor has its own `Suspense`, so a loading visitor never hides the
  player's avatar. An id this build does not know (a newer avatar) shows
  as `FarmerAvatar`, so a new avatar needs no API change.
- Rollout: the visitor entry in Redis keeps the shape older API versions
  read, so every version shares one list of visitors and one capability.
  `avatar` and `seated` are stored beside it under its own `:look` key,
  which only a newer API reads, written in the same transaction as the
  entry. The look carries the entry's `updatedAt` and applies only to the
  heartbeat that wrote it, so a heartbeat without one (the default
  standing, or one an older API handled) shows the default. Readers ignore
  fields they do not know. If an older API rejects `avatar` or `seated` as
  unrecognized keys (400), www stops sending them for that garden visit
  and keeps sharing the position. Any other 400 is a bad sample and
  changes nothing.
- Known limits of the `:look` key, each lasting one heartbeat (about half a
  second): two heartbeats of one visitor in the same millisecond can show
  the earlier look; a failed entry write in the transaction shows the old
  position with the default look; while two API versions serve at once, a
  visitor's look can flicker between them. Once every API version reads
  entries leniently (from this change on), a later change can store
  `avatar` and `seated` in the entry itself, written with one `SET`, and
  drop the `:look` key.
- A failed model another avatar has loaded since is worn without waiting:
  `useGardenAvatarAsset` subscribes to the resource cache
  (`subscribeGameResourceCache`) while a pick has failed.

### Adding an avatar

1. Add the portrait to the catalogue (`packages/ui/src/Avatar`).
2. Add `<Name>Avatar` to `assets/game-assets.json` (lazy) and map the
   avatar id to it in `gardenAvatarAssets.ts`.
3. Write `assets/scripts/party_avatars/<name>avatar.py` with `PREFIX`,
   `PORTRAIT`, `FROM_SCRATCH = True`, `COLOURS`, `build` and `check`.
   `farmerfemaleavatar.py` is the template: `Figure(kit, PREFIX,
   create=True, colours=COLOURS)` makes the rig and the materials, and
   `fig.part(name, pivot)` makes each node. Reuse the builders in
   `figure.py`; keep a helper one figure needs in its module. An avatar of
   another kind passes `kind=` (and `pivots=` to place its pivots), sets
   its kind in `gardenAvatarAssets.ts` and defines `poses()`.
4. Build and check it, then follow [Verify](#verify).

### Verify

1. Run `assets/scripts/party-animals.py -- --asset <Name>Avatar`. It
   prints the size, the triangles, the thickness and, for every pose
   `animateGardenAvatarRig` reaches (for a figure: idle, both stride
   extremes, in the air, crouching, seated, looking 47° down and up; for the
   other kinds, their `poses()`), how deep each joint stays closed and where
   the feet are. Fix every `JOINT GAP` and `LEG GAP`.
2. Look at it next to its portrait while designing:
   `assets/scripts/party-avatar-preview.py -- --asset <Name>Avatar --out
   <png>` renders views and poses in Blender (`--views poses` for every
   code pose, `face` for close-ups).
3. Export with `export-game-assets.py -- --asset <Name>Avatar`, set the
   asset's version to the first 12 characters of the GLB's sha256 and
   regenerate the model registry. Run `gardenAvatarModels.unit.ts`.
4. Capture it in the game renderer next to its portrait:
   `pnpm --dir apps/garden exec playwright test --config playwright.garden-avatars.config.ts --grep "<avatar id>$"`
   compares with `docs/garden-avatars-2026/<avatar id>.png` (front,
   three-quarter, side, back and mid-stride). The default figure also has
   `playwright.farmer-avatar.config.ts` (`docs/farmer-avatar-2026`: day and
   night turnarounds, the action poses, a close-up and the default zoom
   beside a raised bed). Pass `--update-snapshots` after a change that is
   meant to show.
5. Walk it in the game: `/debug/sandbox?avatar=<avatar id>` has the avatar
   on, wearing that figure. Check the overview and the third-person view,
   where the camera is behind the head.

## Generated images

HUD icons and operation illustrations already use this language. Keep new ones
consistent with `apps/garden/public/assets/hud/README.md`: thick bevelled
geometry, colours from the role table and a soft upper-left highlight. Block,
top-down and plant images are rendered from the game and are regenerated, not
edited by hand. How the artwork sits in the HUD is in [GAME_UI.md](./GAME_UI.md).

## Review checklist

- [ ] No sharp edge is visible, and shading is smooth.
- [ ] The floor is continuous. Only exposed terrain edges are rimmed.
- [ ] Natural materials use the shared painted textures, with no visible seam.
- [ ] Reads at the far zoom and in all four rotations.
- [ ] On-screen colour is within range, metalness is 0, roughness matches a
      band.
- [ ] Shows three distinct values at midday. Checked at dawn, dusk, night
      and overcast, and stays light and colourful in each.
- [ ] Seasonal colours come from the seasonal roles, not a muted palette.
- [ ] Has a contact shadow, and stands on the ground without a base disc.
- [ ] Looks right in the meadow and with the detail flags off.
- [ ] Motion follows the timing rules, including reduced motion.
- [ ] Crops are recognisable as their species, and a dead one cannot be
      mistaken for a living one.
- [ ] Footprint, pivot and exported object names are unchanged.
- [ ] Nothing is copied from the reference game.
