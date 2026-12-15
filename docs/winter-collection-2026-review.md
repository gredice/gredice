# Winter collection review

[Collection tracker](https://github.com/gredice/gredice/issues/6199) · [Collection notes](./winter-collection-2026.md) · [Findings by model](./winter-collection-2026-review-findings.md) · 14 December 2026

A review of the 43 winter models (35 props and terrain pieces, 8 animals) against [GAME_ART.md](../GAME_ART.md), at commit `e208b18bd`. Nothing is broken badly enough to crash or vanish, and most props read correctly in the garden, but no model was ready to ship untouched. The animals are the weakest part.

## Fix status

Six causes in the generator and runtime explain most of the per-model defects. Branch `fix/winter-model-review` fixes them and the shadow bug, and rebuilds all 43 models with Blender 5.3. The per-model corrections in [Findings by model](./winter-collection-2026-review-findings.md) remain open; re-judge each model against the new covers, since many of its listed defects came from the causes below.

| Cause | Where (at review) | Status |
| --- | --- | --- |
| Orange renders salmon pink | `screen_to_albedo` (`assets/scripts/party_style.py:83`) cannot reach `carrot_orange` `#ff8a1c` at gain 3.2 and clips it to `#fd8a88` | Fixed: a role out of reach keeps its hue and drops to the brightest reachable value (`reachable_screen`). Carrot orange shows `#ef821a`; water, petal yellow and its shade move too. All other roles are unchanged. |
| One satin finish for everything | `Model.save()` writes one material at roughness 0.55 (`assets/scripts/generate-winter.py:177`) | Fixed: each part takes its role's finish, and a prop gets one mesh per finish (`_Model` satin, `_Gloss`, `_Wet`, `_Matte`). A finish under 6% of the surface joins the nearest one. `entities/winterPropParts.ts` gives each finish its snow. |
| Colour alias table | `ALIASES` (`generate-winter.py:62`) paints sawn timber with bark, snow and paint with ground frost, "black" with ink violet and "pink" with blossom pink | Fixed: `ALIASES` is gone, every part names a role, and an unknown role stops the build. |
| Cylinder and ball helpers | `Model.rod()` bevels without a round profile and uses 10 sides; `Model.ball()` uses an 80-triangle icosphere below radius 0.195 (`generate-winter.py:108-144`) | Fixed: `rod()` picks its sides from the silhouette at zoom 200 and bevels with a round profile; `ball()` uses a UV sphere sized to the part, with poles along narrow petals and flames. |
| Lying snow almost off | `winterSnow` is 0.018 thick at 0.35 coverage (`packages/game/src/entities/WinterCollection.tsx:19`) | Fixed: snow follows the finish (`snowPresets.winterSatin`, `winterGloss`, `winterIce`, `winterTrack`; matte uses `giftBox`). The lantern, wreath, cliff and gate follow. |
| Animals built outside the animal kit | All eight come from two templates in `assets/scripts/party_animals/winter.py`, not `party-animals.py` and its checks | Fixed: each animal has its own `FROM_SCRATCH` module (`party_animals/winterfox.py` and so on) built through `party-animals.py`, with kit eyes and glint nodes, blush, flat markings and per-species feet. The runner checks pass in all 76 poses. |
| Stale sun shadow (bug) | `createWinterRig` turns shadow casting on for every mesh (`packages/game/src/entities/winterRig.ts:29`); the shadow map refreshes only on events, so a walking fox or stoat leaves its shadow on the home tile | Fixed: winter animals use `configureActorMeshShadows`, like the other animals, and cast only the grounding shadow that follows them. |

## Corrections round

Branch `fix/winter-model-corrections` (after #6279) re-judged every finding against the rebuilt models, dropped the ones the source fixes had cleared and corrected the rest. It also fixed all nine runtime bugs below.

- **Restyles done**: wheelbarrow (tapered tray, wheel visible from every side, fir boughs and cones), stepping stones (two stone slabs with an ice rim), ice swan (carved S-neck and raised wings on a plinth), snow borders (a packed bank that rounds off where a run ends; each GLB carries four end variants and the game draws one), magic ice (one teal-to-violet aurora band inlaid in the ice that glows at night, two new seasonal roles), wheat (blades in a dish with a tricolour ribbon and an apple), gate (fence-timber posts, wreath and bells).
- **Fixes done**: every remaining prop finding, including the dark line on lake ice (smooth-shaded top slab; now one flat-shaded body with a rounded rime shore), the sled ramp's shear, the cliff's per-side lip and icicles, and a decorated fir.
- **Animals**: the stoat is rebuilt as a small, long, low critter under budget; the reindeer has its own stocky build with a neck ruff; the roe deer lost its spots; the fox has a two-tone snout and separate cheeks; the woodpecker is pied; the owl has bars and a gold iris crescent; the robin has a pale belly; the penguin's belly slide lifts its head. Hooves, beaks and antlers keep the coat material: a glossier finish looked the same at garden size and would split the rig's joint meshes.
- **Catalogue**: every label now matches its model; heights follow the models, and for animals the drawn size.
- **Terrain**: the sled tracks and snow steps join the island rim, and the lake garden's stairs lead to a landing.

## Open-items round

- **Hollow tree**: the rim was a separate ring standing off the trunk over a shallow dip, so one cover angle saw bark through it. Trunk, rim and a deep dark hollow are now one welded skin, with bark furrows and tapered roots.
- **Sleeping fox**: the white brush tip is its own joint (`WinterFox_TailTip`). Asleep, the fox lays its brush along its flank, tucks the tip under its chin and tips its face up. Two rotations show the whole sleeping face; the other two show the snout, nose and one closed eye, where before they showed only the back of the head (see the next round for all four).
- **Snow seams**: individually drawn snow tiles drew coincident walls at each shared edge, which showed as dotted lines in every light. Buried walls are now dropped, as the batched snow path already did. The sled track's snow was lower than the plain tiles' (0.09 × 0.8 against 0.15); track and plain tiles now share one snow cap.
- **Stoat**: its gait and prints are derived from the rebuilt model: a low paired bound of 0.25 units per cycle at 1.5 units/s, with small paired prints where its soles land.
- **Picker**: winter items show the isometric covers, like every other item.

## Remaining-items round

- **Sleeping fox faces the viewer**: a real fox curls either way, so the fox now curls to the side the camera is on, and all four rotations show its sleeping face. The fox is not quite symmetric (its brush sweeps left at rest), so the right curl has its own tail angles rather than mirrored signs. If the camera changes side while it sleeps, it turns over in its sleep over 1.4 s, its brush rising over its back; it never snaps. `apps/garden/tests/winter-fox-sleep.capture.tsx` holds a sleeping fox for every heading and camera.
- **Stoat legs through the bound**: in flight the legs now ride up with the body and pitch toward the hips around their sole anchors, as in a real bound. Every stoat pose passes the module check with at least 0.02 overlap.
- **Snow edges**: batched and individually drawn snow tiles share one face-neighbour index and the batch's Float32 face coordinates, so the faint edge where they met is gone. The sled track draws with the ground snow shader at the quality tier's coverage cutoff, so it gains and loses snow with the tiles around it on every tier.

## Last-items round

- **Fox after a camera cut**: the garden camera cuts between quarter turns, so the sleeping fox now takes its new side with the cut, one frame later at most; before, it showed its back for about 0.4 s while it turned over. It reads the rendered camera instead of `worldRotation`, which a reset to a saved view does not always update. It still turns over in its sleep when the camera sweeps round, as into a close-up.
- **Stoat paws**: a paw rolls over the heel and toe ends of its flat sole, so no part of it dips below the ground (it was up to 0.009). The swing is also lower: the stub legs cannot fold, and at mid-swing their tops showed through the shoulder and rump.
- **Ground snow on the low tier**: the cliff, snow steps and snow borders took snow at any depth while the snow tiles wait for the tier's cutoff, so light snow left them a greyer white than the tiles. They now share the cutoff. The phone-size run below found this; the mobile winter capture checks it.
- **Phone size on a real GPU**: all seven gardens by day, at night and in snow, at 390 px wide and three device pixels per pixel on the low tier, drawn by Metal on an Apple M4 Pro in Chromium. Silhouettes and contact shadows read well. The images match the software renderer, except for edge smoothing and the snow patches that the snow round fixed.

Not done: a look at the collection on a physical phone. It was dropped on 15 December 2026.

## Snow round

Hard-edged pale patches showed on the fronts of the pines and on the hollow tree's trunk, and they changed with the zoom and the GPU. Every prop shared the cause: the snow shell also covered walls, and a depth offset (`polygonOffset` in `snow/SnowOverlay.tsx`) was meant to hide it there. Fixed for all props, on WebGL and WebGPU:

- Walls, trunks and cut ends take no snow. The shell sits a fixed 0.004 units toward the camera, so it looks the same at every zoom, pixel density and GPU.
- The sides of a snow slab were built inside out and never showed. They now close it against the prop.
- Some props were tuned while the offset hid part of their snow, so they were set again: flowers keep their colour, mulch stays in sight through light snow, the snow hare takes no extra snow (like the snowman), and the advent wreath and the pool rings take it only on top. The cliff and the snow steps carry one even sheet.
- The opt-in WebGPU renderer tone mapped see-through surfaces as if their colour already held their alpha, which drew light snow too dark (`scene/webgpu/nativeGardenToneMapping.ts`).

Nothing from this round is still open. The [rim line round](#rim-line-round) fixed its last item.

## Rim line round

A narrow line of bare ground showed along the rim of a snowed tile just after light snow turned into full cover: green on grass at 6 to 8 cm, yellow or brown on sand, dry ground and dirt at about 10 to 14 cm. A sand ramp also showed a large bare patch at 10 cm. It was older than the winter collection.

Light snow lies on every face that looks up, so it covered the rounded rim. Full cover reached the rim only once it was deep enough to fold over it, so the rim went bare again in between. Full cover now keeps the snow that the light dusting laid on the rim, in the WebGL material (`scene/weatherSurfaceMaterial.ts`) and in the WebGPU one (`scene/webgpu/nativeTerrainWeather.ts`). Checked on 12 kinds of ground at 7, 10 and 14 cm and on grass at 5 to 20 cm.

## Verdicts

| Verdict | Count | Models |
| --- | ---: | --- |
| Rebuild | 1 | Stoat |
| Restyle | 11 | Fox, Reindeer, Woodpecker, Wheelbarrow, Stepping stones, Ice swan, Snow border (straight and curve), Wheat, Gate, Magic ice |
| Fix | 23 | Snow hare, Snowballs, Snowdrops, Cold frame, Berry shrub, Ice lantern, Advent wreath, Fritule stall, Licitar stand, Cocoa table, Mandarins, Lake ice, Sled track (straight, curve and ramp), Snow steps, Ice bricks, Cliff, Hollow tree, Roe deer, Robin, Owl, Penguin |
| Small fixes only | 8 | Sled, Snow fort, Skis, Skates, Holly pot, Fir, Log reindeer, Postbox |

"Restyle" keeps the idea but needs a real pass on shape, colour or proportions. "Rebuild" starts the model again.

## Animals

| Animal | Verdict | Reads as | Main corrections |
| --- | --- | --- | --- |
| Stoat | Rebuild | Pale-blue teddy bear or white mouse | Head bigger than the body, fox length, teddy ears, coat in the snow colour, long half-dark tail. Redo as a low, long body at small-critter size with a short black-tipped tail. |
| Woodpecker | Restyle | A second penguin in a red beret | None of the pied pattern. Slate back, white shoulder and cheek patches, red nape and under-tail, flat wing bars instead of three raised balls, a thicker horn-coloured beak. |
| Fox | Restyle | A fox | Tail of two kinked cones with a sawtooth colour seam; cone ears with stuck-on magenta lobes; a three-lobed cream "moustache" instead of a snout; the curl hides the face. |
| Reindeer | Restyle | A Christmas reindeer | The roe deer mesh in darker brown with antlers, collar and bell. Its own stockier build at about 1.25 to 1.3 times, a pale neck ruff, antlers clear of the ears. |
| Roe deer | Fix | A spotted fawn | The near ear collapses into a round bear ear (axis at the camera's elevation); six raised bead spots an adult roe does not have; head wider than the body with a puppy muzzle; rust hooves. |
| Robin | Fix | Probably a robin, but pink | The orange bug first. Then a short dark beak, small feet instead of flippers, a pale belly, a short cocked tail. |
| Owl | Fix | An owl | Cone tufts read as horns; eye discs stand off the head and show from behind; salmon beak and red feet; four raised chest ovals. |
| Penguin | Fix | A penguin | Ink-violet body (use the slate fur role); a small white front half hidden by the scarf end; the belly slide presses the face into the ice. |

## Props and terrain

- Restyle:
  - **Wheelbarrow**: the fir cuttings read as agave, and the wheel hides behind the tray in two rotations.
  - **Stepping stones**: three blue lenses read as puddles; there is no stone, although the label says "Kamene ploče".
  - **Ice swan**: a blue bath duck facing sideways, with the head sunk on the chest.
  - **Snow border, straight and curve**: a half-round tube with flat ends reads as a pipe and an elbow, with a dark seam at every join.
  - **Wheat**: a green drum with three ribbon bands reads as a layer cake.
  - **Gate**: an 11-ball caterpillar garland, cone bells, and bark-coloured posts next to an orange fence.
  - **Magic ice**: stacked discs repeated on every tile, no visible night shimmer, and an ink-violet side that reads as a hole in the shore.
- Fix:
  - **Snow hare**: coral nose, magenta ear linings.
  - **Snowballs**: angular; the top ball floats.
  - **Snowdrops**: a lifted snow plate, and every flower faces front.
  - **Cold frame**: seedlings merge into caterpillars; the glass reads as smoke.
  - **Berry shrub**: pink top berries.
  - **Ice lantern**: flat jamb caps; a closed tub from behind.
  - **Advent wreath**: faceted candles, buried berries, weak night glow.
  - **Fritule stall**: fritule read as fruit.
  - **Licitar stand**: the icing reads as a fried egg.
  - **Cocoa table**: a 16-sided stepped top.
  - **Mandarins**: pink fruit.
  - **Lake ice**: an enamel-blue body.
  - **Sled track**: breaks the island rim and has open edges; the ramp is a shear with 12 zero-area triangles.
  - **Snow steps**: steel-blue risers.
  - **Ice bricks**: no frost edges.
  - **Cliff**: gaps at tile joins and a thin cap; reviewers split between restyle and keep.
  - **Hollow tree**: the hollow reads as a porthole; the perch is a stub.
- Small fixes only: Sled, Snow fort, Skis, Skates, Holly pot, Fir, Log reindeer, Postbox.

## Runtime bugs

All nine are fixed in the corrections round: each species has one scale everywhere, a flown-off bird no longer takes the pointer, an animal away from home lifts and opens its menu where it is drawn, resting animals breathe, foxes reserve separate routes, the warm stoat coat goes through model LOD, the penguin rejects ice whose base is being lifted, and woodpecker feet follow the sampled bark.

| Bug | Where (at review) | Severity after second check |
| --- | --- | --- |
| Stale sun shadow left on the home tile by walking animals | `winterRig.ts:29` | Blocker (fixed in #6279) |
| One species drawn at two sizes: the fox at 0.68 when circling and 1.0 otherwise; robin 0.66, owl 0.55 and woodpecker 0.54 when perched and 1.0 at home | `winterWildlife.ts:242`, `winterFlight.ts:128` | Major |
| A placed bird that has flown off is hidden at home but still takes the pointer | `WinterAnimal.tsx:126-134` | Major |
| Picking up or tapping an animal away from home uses the home tile as the anchor, so it snaps back or drifts | `EntityFactory.tsx:85`, `PickableGroup.tsx:1385` | Major |
| None of the eight breathe at rest | `winterRig.ts:67` | Minor |
| Two placed foxes on one strip walk through each other | `winterWalk.ts:145` | Minor |
| The warm-season stoat coat clones geometry that skips model LOD | `winterWildlife.ts:204` | Minor |
| The penguin planner accepts raised ice whose base is being lifted | `penguinSlide.ts:34` | Minor |
| Woodpecker feet hover about 0.04 off the bark while climbing | `winterFlight.ts:211-225` | Minor |

A claim that the woodpecker's beak sinks 0.14 into the trunk was refuted: the first probe used the wrong rotation order.

## Catalogue text

Several labels promise something the model lacks: the stepping stones say stone slabs, the hollow tree a wide branch, the berry shrub and robin orange, the fir "Okićena" with only a star, the gate a wreath where the model has a garland. After the corrections round every label matches its model (the hollow tree's branch is now described as short). The in-game picker now shows the isometric covers for winter items, as it does for everything else; the top-down images only served while the covers were not yet on the public site.

## How the review was done

- Every model was reviewed from its four catalogue covers, Blender colour and clay sheets lit like the game's midday, and captures from the game renderer at zoom 100, 200 and 75, by day, at night and in snowfall. The animals were also reviewed from face sheets, close-ups, a line-up beside the existing animals, and animated frames.
- A numeric audit of every GLB measured triangles, roles, thin parts, glints, floating parts, coplanar overlaps and mesh defects.
- The seven sandbox gardens were captured with the existing suite (`apps/garden/playwright.winter-gardens.config.ts`, 46 passed).
- The runtime code of the animals and the generator pipeline had separate reviews, with numeric pose probes and the winter unit tests (all passed).
- Every blocker and major finding was re-checked by a second reviewer: 91 confirmed, 29 corrected or downgraded, 1 refuted. About 200 minor findings come from a single review.

Not checked:

- The review's captures are software-rendered; there was no GPU or physical phone run. The last-items round added a GPU run at phone size.
- The stale shadow was seen in the test fixture and traced in code, not reproduced in the full game.
- Triangle budgets assume size classes the guide does not name for winter species. After the rebuild, only the stoat is over its budget (2,118 of 2,000; cap 2,300).

The renders and audit lived in a temporary folder and are not kept. To re-create a view, open the model in `/debug/winter/models` or render its `.blend` from the game camera.

## Continue

- The visual and release review is done, and the collection is published: see the [release notes](winter-release-2026.md).
