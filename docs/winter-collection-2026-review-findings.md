# Winter collection review: findings by model

Detail for [the review summary](./winter-collection-2026-review.md). File and line references are to commit `e208b18bd`, before any fix. Severity is the second reviewer's where a finding was re-checked. "Single review" findings were not re-checked; nits are left out.

## WinterSled

Verdict: **fix (small)**. Reads as: wooden sled with a blue cushion.

- **minor: Runner curls are lumpy tubes with torn joins** (single review)  
  Each `Curl` is a 7-point, 10-sided sweep pushed through the runner box and the front slat. Close up the tube is lumpy and both joins are jagged; on the cover a notch shows where the curl leaves the near runner. The curl is the sled's signature shape. Not visible at zoom 100.  
  Fix: Sweep runner and curl as one `stem` path (straight run plus 12 or more arc points, 12 sides, radius 0.04) that ends inside the slat; replaces lines 77 and 80-89. (`assets/scripts/winter_decorations.py:77-89`)
- **minor: Blanket reads as a stiff blue cushion, not a folded blanket** (single review)  
  `Blanket` is one 0.107-thick rounded box; `Fold` is a second box on the side, 0.025 lower and 0.031 proud. The cream stripes stop at the top edge and restart lower on the fold, so nothing wraps. On the covers and at zoom 200 it reads as a seat pad. AutumnBlanketBench drapes its blanket and its stripes wrap.  
  Fix: Thin `Blanket` to about 0.06, make `Fold` flush with its top and side so it reads as one cloth turned over the edge, and carry each stripe over the corner (lines 94-98). (`assets/scripts/winter_decorations.py:94-98`)
- **minor: Braces are under the timber floor and painted as bark** (single review)  
  The four `Brace` posts are 0.092 by 0.087, under the 0.12 structural floor, and use `darkwood`, which maps to the bark role `trunk`. They sit in shadow under the deck, so nothing shows at zoom 100. A 0.12 post would overhang the 0.08 runner, so the runner has to widen with it or the guide needs an exception.  
  Fix: Line 79: brace section 0.12 by 0.12 in `timber_deep`, with the runner 0.11 wide (line 77); or record small sled braces as a named exception in GAME_ART.md. (`assets/scripts/generate-winter.py:73`, `assets/scripts/winter_decorations.py:77-79`)

## WinterSnowHare

Verdict: **fix**. Reads as: snow bunny with a red scarf and a reddish nose.

- **major: Carrot nose shows coral red, not carrot orange** (confirmed)  
  The nose measures #fb7371 to #fc8987 (hue 1 to 2) in the game at zoom 100; the role target is #ff8a1c (hue 29). It sits 14 degrees of hue from the scarf (#d64061) and reads as a red beak. The audit finds the same for the role (#fd8a88). Snowman.tsx already avoids it with an albedo that shows #ef8429.  
  Fix: Line 136: use `pumpkin` (#f0803a), or make `carrot_orange` reachable in party_style.py:119 to match the Snowman's #ef8429. The role is shared, so the second fix corrects every winter model that uses it. (`assets/scripts/party_style.py:119`, `assets/scripts/winter_decorations.py:134-141`, `packages/game/src/entities/Snowman.tsx:9-11`)
- **minor: Two snow tones: head and paws white, ears and body grey-lilac** (single review)  
  Head, paws and tail use `white`, an alias of the ground-frost role `rime_light`; body and ears use `snow`. In the game at zoom 100 the head is #dce6fd, the lit ear #ccccef and the body #bfc6eb, against ground snow #c8d0f6. One sculpture shows two materials, with ears greyer than the head they grow from.  
  Fix: Paint `Head`, `Paw` and `Tail` in `snow` (lines 107, 132, 133); keep `rime_light` only for the eye glints. (`assets/scripts/generate-winter.py:63`, `assets/scripts/winter_decorations.py:106-107,112,132-133`)
- **minor: Ear linings are saturated magenta** (single review)  
  `Lining` uses the spring role `blossom_pink`. It shows #d854a3 in the game and darker magenta in shade on the cover. At zoom 100 the two hot-pink ovals are the loudest marks on a snow sculpture and add a fourth strong colour beside snow, scarf red and the nose.  
  Fix: Line 119: use `blossom_white` as the cheeks do, or drop the linings and model a shallow `snow` hollow instead. (`assets/scripts/winter_decorations.py:117-123`)
- **minor: Paws and tail have polygonal outlines** (single review)  
  `ball` gives every blob with a radius up to 0.195 an 80-triangle icosphere, so both paws and the tail show straight facets on their outline on the cover and in the side view. The 320-triangle body and head are round. Not visible at zoom 100.  
  Fix: generate-winter.py:112: subdivide 3 from a radius of about 0.09. Paws and tail cost 720 more triangles; HARE-5 saves about as many. (`assets/scripts/generate-winter.py:112`, `assets/scripts/winter_decorations.py:132-133`)
- **minor: Carrot nose is pink; the Snowman's is orange** (single review)  
  The snow hare's nose is the carrot_orange role and shows pink-red. The existing Snowman's carrot nose is orange (#965320 albedo, shown #ef8429), and the hare's text says 'nosom od mrkve'. Side by side the two snow figures do not share a carrot. Size is right: 1.04 tall against the Snowman's 1.23.  
  Fix: Use the Snowman carrot albedo #965320 for the nose (COL-4) and regenerate the images. (`packages/game/src/entities/Snowman.tsx:9-11`)

## WinterSnowFort

Verdict: **fix (small)**. Reads as: small white toy castle with a red flag.

- **minor: The entrance reads as a white hoop with almost no dark opening** (single review)  
  The iron `Door` sits 0.11 behind the pier fronts in a slot 0.18 wide and the white `Surround` stands in front, so from the game camera the near pier and hoop hide most of the dark. At zoom 100 and 200 only a sliver shows. On white snow the arch is the fort's one front feature.  
  Fix: Move `Door` and `Arch` forward to about y -0.17 (lines 182-183), so the dark face sits just behind the surround and fills the hoop in both front rotations. (`assets/scripts/winter_decorations.py:162-183`)
- **minor: Keep and piers are crisp boxes, not packed snow** (single review)  
  `Keep` (0.675 wide) has a 0.032 bevel, `Lintel` 0.028 and the piers 0.014, against 0.06 to 0.08 for large masses. From the back the fort is one blank, sharp-edged box with three cubes on top, closer to a plastic block than to packed snow. The front hides this behind towers and arch.  
  Fix: Bevel `Keep` 0.07 (line 161), `Lintel` and `Pier` 0.04 (lines 162, 169), and model one detail on the back wall, for example a block course line or a drift at its foot. (`assets/scripts/winter_decorations.py:161-170`)
- **minor: Arch surround ends in flat cuts above the ground** (single review)  
  The `Surround` path starts and ends at z 0.022 and `stem` caps its ends flat, so both legs stop 0.022 above the ground (2 px at zoom 100) with a cut face showing in level and close views. The audit lists this island's lowest point at 0.022 and 10 exposed sharp edges on the part.  
  Fix: Start and end the path at z 0 (lines 172 and 177). Not lower: `save` re-grounds the lowest vertex and would lift the whole fort. (`assets/scripts/winter_decorations.py:171-179`)

## WinterSkis

Verdict: **fix (small)**. Reads as: blue skis on a wooden rack.

- **minor: Rack timber is just under the 0.12 floor** (single review)  
  Posts are 0.11 by 0.12, the feet 0.10 high and the crosspiece 0.113 deep: each 0.01 to 0.02 under the structural-timber floor, about 1 px at zoom 100. Nothing looks wrong on screen; it is one of the guide's thickness floors and three numbers fix it.  
  Fix: Line 205: foot height 0.12 (centre z 0.06). Line 206: post 0.12 by 0.12. Line 231: crosspiece depth 0.12. (`assets/scripts/winter_decorations.py:205-206`, `assets/scripts/winter_decorations.py:231`)
- **minor: Ski tips are separate thicker caps with a step** (single review)  
  Each `Tip` is its own box, 0.087 thick against the ski's 0.079 and turned 0.41 rad, so a step line crosses the back of each ski and the end is blunt and square. Seen from behind and in the two back covers; from the front it reads as an upturned tip.  
  Fix: Lines 210-217: give `Tip` the ski's 0.079 thickness and 0.036 bevel, or build ski and tip as one `loft` strip that curves up and narrows to a rounded end. (`assets/scripts/winter_decorations.py:209-217`)

## WinterSnowballs

Verdict: **fix**. Reads as: pile of snowballs and a tipped red bucket.

- **major: Snowballs are eight-cornered on every cover** (confirmed)  
  The four snowballs (radius 0.14) fall under `ball`'s 0.195 threshold and get 80-triangle icospheres. All four covers and all four top-down pickers show straight-sided, eight-cornered outlines on the model's subject; the existing Snowman's spheres are round. In the game at zoom 100 they still read round.  
  Fix: generate-winter.py:112: subdivide 3 from a radius of about 0.09, or pass it for `Snowball`. Adds 960 triangles (1,348 to about 2,300). (`assets/scripts/generate-winter.py:112`, `assets/scripts/winter_decorations.py:234-240`)
- **major: The 80-triangle snowballs have faceted outlines and one floats** (single review)  
  Model.ball switches from 80 to 320 triangles only when max radius exceeds 0.195, so the four 0.14 balls use the small mesh. The snowballs' angular silhouettes are visible in every cover. The top ball has a measured 0.00712-unit minimum gap, a close-up contact defect independent of finish.  
  Fix: Allow per-part silhouette resolution in Model.ball. Use a rounder visible snowball mesh and lower the top ball until it has contact at the final topology and LOD. (`assets/scripts/generate-winter.py:108-114`, `assets/scripts/party_style.py:731-752`, `assets/scripts/winter_decorations.py:233-240`)
- **minor: Speckled pixels inside the pail mouth; redundant `Inside` disc** (single review)  
  In the game the pail's inner wall shows dark speckles at zoom 100 and a dotted ring at zoom 200. `Inside` is a 10-sided `textile_rust` disc, radius 0.097, set 0.003 in front of the pail's own inner bottom (radius 0.096); the audit flags it as coplanar with the pail in another colour. Stills cannot separate z-fighting from shadow acne.  
  Fix: Delete line 268: the `loft` already caps the bottom in pail red. Then recheck in the sandbox; if speckles remain they are shadow acne on the inner wall. (`assets/scripts/winter_decorations.py:252-268`)

## WinterHollyPot

Verdict: **fix (small)**. Reads as: potted red-berry plant; spiky green ball on the cover.

- **minor: Holly leaves are flat four-point stars around a ball** (partly confirmed; first rated major)  
  The seven fronds (lobes 0.25/1/0.69/0.94/0.52/0.05) poke flat and radially out of a smooth dome. On the cover and in all rotations this reads as a spiky pincushion or sea urchin, not glossy holly sprigs with wavy spined edges. At game zoom it survives only as a 'red-berry pot plant'.  
  Fix: In the frond call (lines 289-305), make each leaf a longer oval with 3-4 small spine lobes per side. Tilt leaves up so they lie over the dome, and use fewer, larger leaves that cover more of the ball. (`assets/scripts/winter_decorations.py:285-305`)  
  Second check: Star leaves on a smooth dome are real (covers row 1-2, sheet 1-5), and the top-down pickers do look like a pincushion. At play zoom (woodland-day, doorstep-day) it reads as a potted holly: red berries and spiky dark leaves. Shape polish, not a misread.
- **minor: Leaves smooth-shaded across 150-degree diamond edges** (single review)  
  The frond diamond section leaves 48 exposed 150-155 degree edges, smooth-shaded, and 36% of leaf area is lit more than 45 degrees off its face. This shows as blotchy dark and light patches across each star leaf.  
  Fix: In frond() (winter_decorations.py:42-63), use a 6-point lens section with rounded edges, or mark the two side edges sharp so the weighted normals stay planar.
- **minor: Pot cuts into lip torus; stepped rim and faceting** (single review)  
  The Pot rod (r 0.185 to 0.262, 16 sides) passes through the Lip ring tube (centre 0.237, tube 0.049). This leaves 32 concave creases (C-ROD) and orange shading smears under the lip. The 16-sided pot outline is visible at eye level.  
  Fix: Build the pot with loft() as a round tapered profile ending in the lip, or set the Lip radius to 0.262 at z 0.294 so the torus caps the rim instead of intersecting it. (`assets/scripts/winter_decorations.py:282-283`)
- **minor: Brief's glossy leaves and berries render satin** (single review)  
  The brief asks for glossy leaves. The apple_red role is gloss (0.3), but the single 0.55 material (C-MAT) makes the berries and leaves as dull as the pot, so the berries lose the sheen next to the pot. The 0.068 berries are 80-triangle icospheres (C-BALL) with visible corners.  
  Fix: Give berries their own gloss material (role roughness) in Model.save. In bead() (line 308), call ball with subdivisions 3 for berries.

## WinterSnowdrops

Verdict: **fix**. Reads as: white plate with a patch of soil and white buds.

- **major: Snowbank reads as a plate with a soil pancake** (confirmed)  
  The Bank is a full flattened ellipsoid (half-height 0.069), grounded at its lowest point, so its rim curls under with a shadow gap. The Thaw is a second flat ellipse on top. On snow ground it reads as a dish holding chocolate, not a melting snowbank.  
  Fix: Line 316: centre the Bank at z≈0 (half-buried dome, 0.12 high) or loft an irregular lumpy mound. Line 317: sink the Thaw into a hollow in it so snow rims the soil. (`assets/scripts/winter_decorations.py:316-317`)
- **minor: All flowers face front; back rotations show only stalks** (partly confirmed; first rated major)  
  Every stem hooks toward -Y and both bells hang in front of it. From rotations 2 and 3 the bells hide behind stems and leaves, so half the rotations read as green sprouts.  
  Fix: Give each of the three plants its own heading (for example 0, 130, 250 degrees). Rotate the stem path, petal, bells and cap offsets about the stem axis in the loop at lines 318-359. (`assets/scripts/winter_decorations.py:323-359`)  
  Second check: All the bells do face -Y. But covers _3 and _4 still show two white bells each, partly behind the stems, so they do not read as bare sprouts. Varying the headings is a good polish fix.
- **minor: Bells use frost roles and go lilac on snow** (single review)  
  Bell is 'white' (aliased to rime_light) and Petal is rime: both are ground-frost roles (C-ALIAS). They render pale lilac-blue, the same family as the snow ground and the bank, so the flowers carry little contrast except over the soil.  
  Fix: Bells to blossom_white (warm white separates from blue snow). Petal tip to spring_green for the snowdrop's green inner mark (lines 337-358). (`assets/scripts/winter_decorations.py:339`)
- **minor: Bulb leaves and stems use the pine-needle role** (single review)  
  Leaves and stems are evergreen (#42b848, 'Pine and fir needles'). They read as dark conifer green next to the crop-leaf caps, where fresh bulb foliage wants the lighter spring or crop green.  
  Fix: Set Stem and Leaf roles to crop_leaf, or spring_green with crop_leaf for the stems (lines 326 and 347). (`assets/scripts/winter_decorations.py:326`)
- **minor: Faceted bells and angular stem hook** (single review)  
  The bells and petals are small 80-triangle icospheres (C-BALL) with polygon outlines. Each stem's hook bends through two sharp elbows from its 6-point path.  
  Fix: Use subdivisions 3 for Bell and Petal in ball() (generate-winter.py:112). Add 2-3 points to the stem hook path (lines 328-333).

## WinterColdFrame

Verdict: **fix**. Reads as: wooden seed box with a propped glass lid.

- **major: Seedling rows merge into green caterpillars** (confirmed)  
  Each seedling is two ellipsoid leaves splayed along X, reaching about 0.116 each side, on a 0.217 spacing, so neighbours touch. Both rows read as wavy green worms on the cover, in the top-down pickers and in the doorstep garden.  
  Fix: Lines 365-374: splay the leaf pairs along Y (rot about X) or use 3x2 seedlings 0.25 apart with leaves about 0.07 long. Add a short crop_leaf stem so each seedling stands apart. (`assets/scripts/winter_decorations.py:365-374`)
- **minor: Back wall and corners use bark role, show plum** (single review)  
  Back and Corner are 'darkwood', aliased to trunk (C-ALIAS). The 0.82-wide back panel renders plum-maroon and dominates the rotation 2 and 3 covers next to the golden frame.  
  Fix: Set Back and Corner roles to timber_dark (and timber_deep for the corners if a third tone is wanted). (`assets/scripts/winter_decorations.py:364`)
- **minor: Game glass reads as grey smoke, no glint** (single review)  
  The lid uses ice_blue vertex colour at opacity 0.25 with depthWrite off. Over the back wall and soil it shows as a flat grey tint. Only the lighter band at the far edge suggests a pane; there is no highlight to say glass, by day or at night.  
  Fix: Raise opacity to about 0.35-0.4 with a lighter tint (rime_light). Add a thin rime_light diagonal glint box on the glazing (line 395) so the pane reads. (`packages/game/src/entities/WinterCollection.tsx:64-71`)
- **minor: Soil slab sits above the frame rim** (single review)  
  The Soil top (0.264) is 0.018 above the frame top (0.246), so the bed is a raised brown slab with no lip around it. The box reads more like a crate with a brown lid than a sunken seed bed.  
  Fix: Line 363: lower the Soil centre to about z 0.21 so it sits about 0.03 below the rim. Lower the leaf centres (line 371) by the same amount. (`assets/scripts/winter_decorations.py:362-363`)

## WinterBerryShrub

Verdict: **fix**. Reads as: small bare shrub with orange berry clusters.

- **major: Top berry of each cluster shows salmon pink (confirmed)** (confirmed)  
  Each cluster is pumpkin_shade, pumpkin and carrot_orange. The carrot_orange bead (10 of 30) shows #fd8a88 salmon pink (C-CARROT). Because it sits on top, about half the visible berries in the top-down pickers and every cluster tip on the cover read pink, against 'narančaste bobice'.  
  Fix: Line 442: replace carrot_orange with pumpkin_light (#f2a640) for a lighter top berry, or fix the carrot_orange albedo collection-wide. (`assets/scripts/winter_decorations.py:442`)
- **minor: Twig tips poke out past berries as pins** (single review)  
  Each twig runs on to x*1.2 at radius 0.006, beyond the berry at x. Twenty tiny brown pins stick out of the clusters, under the 0.03 floor, and they are visible on the cover and in the top-down pickers.  
  Fix: Drop the last twig point (line 436), or end it inside the berry at x*1.0 with radius 0.02. (`assets/scripts/winter_decorations.py:433-438`)
- **minor: Stiff candelabra fork instead of arching twigs** (single review)  
  Five straight stems rise and fork into short twigs at nearly the same height, each capped by a ball cluster. The silhouette reads as a candelabra or coral, not the bare arching twigs of the brief.  
  Fix: Bow the stem paths outward and let the tips droop (lower the last point, push it outward). Vary fork heights, and dot 1-2 single berries along each twig instead of only tip clusters. (`assets/scripts/winter_decorations.py:413-424`)
- **minor: Snow root reads as a white plate on snow ground** (single review)  
  Root is a full flattened ellipsoid (0.28x0.214x0.06) grounded at its lowest point. Its rim curls under, and on snow ground it shows as a raised white plate with a blue outline.  
  Fix: Line 407: sink the Root centre to z≈0 so only a soft half-dome mound shows, or drop it and let ground snow do the job. (`assets/scripts/winter_decorations.py:407`)
- **minor: Berries visibly faceted on the cover** (single review)  
  All 30 berries (r 0.044-0.058) are 80-triangle icospheres (C-BALL). Polygon outlines show on the cover and in the sheets, and the berries are the accent the eye goes to.  
  Fix: In bead() (line 71-72), pass subdivisions 3 for berries, or lower the ball() threshold at generate-winter.py:112.
- **minor: Text says orange berries; half show pink** (single review)  
  The text says 'Gole grančice s narančastim bobicama'. The berries come in pairs of one orange-brown ball and one salmon-pink ball (carrot_orange is 10.5% of the model and shows #fd8a88), so half the berries are pink on the cover and in the garden.  
  Fix: Fix the orange per COL-4; if two berry colours are wanted, say 'narančastim i crvenim bobicama'. (`packages/js/src/winterCollection/index.ts:101`)

## WinterWheelbarrow

Verdict: **restyle**. Reads as: blue wheelbarrow full of agave-like leaves.

- **major: Fir cuttings read as agave or green flames** (confirmed)  
  The five cuttings are 0.86-0.95-long zigzag diamond blades that rise out of the tray to 1.05. On the main cover and in rotations 1 and 2 they read as agave or aloe leaves or green flames, not flat fir sprays. Alternating crop_leaf with evergreen muddies 'fir'.  
  Fix: Lines 509-527: shorten to about 0.5, cut the rise to about 0.1 so the sprays lie in the tray, use evergreen only, and many small side lobes (fir spray). Then lower the catalogue height (index.ts:106). (`assets/scripts/winter_decorations.py:509-527`)
- **major: Wheel hidden behind tray in two rotations** (partly confirmed)  
  In rotation 0 and rotation 3 the wheel sits behind the tray's wheel end, and only a grey sliver shows. Without its wheel the prop reads as a blue trough on legs. The grove garden placement and the catalogue grid both show it this way.  
  Fix: Move the wheel, hub, axle and spokes out to about x -0.77 with radius about 0.22 (lines 446-458), extend the rails to match, and keep the tray end short so the rim clears it from every side.  
  Second check: The wheel is confirmed hidden in covers _1/_4 and in grove-day, so it reads as a trough on legs. The proposed fix (wheel at x -0.77, radius 0.22, reaching to -0.99) breaks the 1.88 hitbox (half 0.94; model spans -0.93..0.92). Shorten or raise the tray end over the wheel instead.
- **minor: Frond blades: sharp diamond edges, shading errors, overlaps** (single review)  
  The cutting fronds carry 51 exposed 160-degree edges, smooth-shaded, with 38% of their area lit more than 45 degrees off. Each blade shows a hard light/dark split along the vein. Same-facing overlaps of 0.012 and 0.009 between blades may flicker in motion; the stills cannot confirm it.  
  Fix: Rebuild with the reshaped cuttings (WB-1). Use a rounded section in frond() and offset the sprays in Y so no two blades share a surface.
- **minor: Cones are stacked brown balls on stalks** (single review)  
  Each cone is a tapered stem under three stacked spheres in alternating trunk and conker. On the cover and in the garden they read as brown truffles or bollards, not pine cones.  
  Fix: Replace each cone with one egg-shaped ball (about 0.065x0.065x0.1) lying on its side with 2-3 thin scale rings (ring helper) in a lighter tone. Drop the stem. (`assets/scripts/winter_decorations.py:528-547`)
- **minor: Sawn handles, legs and spokes use the bark role** (single review)  
  Rail, Leg, Foot, Brace, Spoke and Cutting are 'brown', aliased to trunk (C-ALIAS). The frame renders maroon-brown, where the harvest barrow's sawn frame is golden timber.  
  Fix: Change 'brown' to timber_dark for Rail, Leg, Foot, Brace and Spoke (lines 455-483). Keep trunk only for the cutting stalks. (`assets/scripts/winter_decorations.py:455-483`)
- **minor: Square-stepped hub, axle and spool ends** (single review)  
  The Hub, Axle and Spool rods have 20, 20 and 10 exposed 90-degree rim edges with matching concave steps (C-ROD). The orange hub, gold axle tips and flat spool top show square-cut steps in the rotation 1 and 2 covers. The open rail ends at the wheel are flat, unbevelled caps.  
  Fix: Covered by the C-ROD fix to rod(). Until then, build the hub as a flattened ball and cap the spool with a ring (lines 447-448, 548).
- **minor: WB-2 fix as written breaks the two-tile hitbox** (second check)  
  Moving the wheel to x -0.77 with radius 0.22 reaches x -0.99. The model now spans -0.93..0.92 inside a 1.88-wide hitbox (half 0.94), so the wheel would poke past the span into the next tile.  
  Fix: Keep the wheel at -0.69. Cut the tray's wheel-end overhang or raise the tray pitch so the wheel shows past the rim in rotations 0 and 3. (`packages/js/src/winterCollection/index.ts:24-25`, `winter_decorations.py:446-458`)

## WinterIceLantern

Verdict: **fix**. Reads as: A blue bucket or flowerpot with a candle and an egg-shaped flame.

- **major: Opaque blue tub, not an ice shell** (partly confirmed)  
  Walls show #3a79ea to #4895d1 on the cover (enamel-blue look, not ice #6ac6f0) in the shared satin (C-MAT). Next to the translucent FireflyJar it reads as a plastic bucket. In covers 3 and 4 (back rotations) the candle is hidden and only the flame tip shows over the rim.  
  Fix: Add Ice and Base to the save() parts table (generate-winter.py:185-195) as a translucent ice node drawn like WinterColdFrame_Glass. Or cut windows on all four sides of the loft (winter_decorations.py:565-582).  
  Second check: Real: covers 3-4 (back rotations) are a closed blue tub with only the flame tip, a bucket read. Overstated: the role is the correct ice_blue #6ac6f0 (audit 7.11), and in game (catalogue-day-z200-b) it renders light ice blue and reads as a lantern; the deep blue is the cover lighting plus C-MAT.
- **major: Arch jambs are flat unbevelled caps** (confirmed)  
  loft() closes the open ring with flat 6-sided n-gons (winter_decorations.py:13, called at 582). Audit 7.11's longest exposed sharp edges are Ice 97 deg x 0.394 and 96 deg x 0.372. They show as hard vertical slabs beside the Frost pillows (583-589) in sheet cells 1 and 6 and clay cells 1 and 3.  
  Fix: End the arc with extra sections that taper the wall to a rounded jamb, or bevel the cap edges after loft() at winter_decorations.py:582.
- **minor: Flame is a faceted egg in a cup** (partly confirmed; first rated major)  
  Glow (winter_decorations.py:592-598) is an 80-triangle icosphere (C-BALL), 0.156 x 0.246, taller than the visible wax. The cover and sheets show an angular yellow egg, and at zoom 100 by day it reads as an egg rather than a flame.  
  Fix: Shrink Glow to a ~0.07 x 0.07 x 0.12 teardrop with subdivisions 3 (ball(), generate-winter.py:112). Lengthen Wax (591) to about 0.3.  
  Second check: Glow is an 80-triangle ball (subdivisions 2, generate-winter.py:112), and on the 480 px cover it reads as an angular egg. At z200 by day and at night (catalogue-night glows) it reads as a small flame, so it is not a default-zoom problem.
- **minor: Decagon wax and stepped plinth** (single review)  
  Wax rod (591) has 10 sides (C-ROD): a decagon in sheet cell 5 and all four top-down pickers. Base (563) leaves a chamfered step under the shell (sheet cell 6). The wax sits in the shell's shade and reads lilac (#b3a3cb) on cover 1.  
  Fix: Use 16+ sides for rod() at radius 0.1 and above (generate-winter.py:127). Fold Base into the Ice loft's bottom section.
- **minor: Flame uses the autumn lantern role** (second check)  
  Glow is lantern_glow (#f2b84a, autumn), and audit 7.11 flags 'autumn role in a winter model'. The guide's winter role for winter lamps is Warm lamp #f2cc66 / emissive #ffd36b.  
  Fix: Paint Glow 'lamp_warm' (winter_decorations.py:594) and check that the night emissive follows it. (`GAME_ART.md:487`, `winter_decorations.py:592-598`)

## WinterSteppingStones

Verdict: **restyle**. Reads as: Three blue lens-shaped ice puddles or surfboards.

- **major: No stone: reads as ice puddles** (confirmed)  
  The palette is rime_light 63%, ice_blue 35% and rime 2% (audit 7.12), with no stone role. The description 'Kamene ploce s ledenim rubovima' promises stone slabs with icy edges. The model is the reverse, a blue ice lens in a white ring, and reads as puddles or surfboards.  
  Fix: Make the slab body the stone role and the frost edge rime or ice (winter_decorations.py:624-635). Or re-describe the piece as ice pads in index.ts:114-119. (`packages/js/src/winterCollection/index.ts:114-119`)
- **major: Long pointed lenses, not stepping stones** (confirmed)  
  Each slab is 0.61 x 0.20 and 0.09 tall, and the sin(3a) swell (614-622) gives pointed tips (top-down covers, sheet cell 5). They read as leaves or surfboards, and at zoom 100 as flat decals.  
  Fix: Use about 0.32 x 0.26 rounded, slightly irregular slabs, 0.08 to 0.1 thick with a 0.03 bevel. Keep the 1/3 spacing so tiles join.
- **minor: White frost rim vanishes on snow** (partly confirmed; first rated major)  
  The rim (white alias to rime_light, line 627) sits at the ground's value on Block_Snow. In the doorstep day and snow captures and catalogue-snow only floating blue ovals remain, so the promised frost edge is not seen.  
  Fix: A stone body restores contrast. Otherwise put ice_blue on the rim sides and keep rime as a thin top band.  
  Second check: In doorstep-day the rime_light rim still shows as a thin light outline around each blue oval, so it does not vanish. Low rim contrast on snow is real, but it shares a root and a fix with STEP-1.
- **minor: Glint streaks under 0.03, a modelled highlight** (partly confirmed; first rated major)  
  Glint (636-642) is 0.012 thick and 0.028 across, under the floor, and fails the kit rule (audit 6.5). It is a highlight built as geometry, showing as 2 px white dashes in every capture.  
  Fix: Delete the Glint balls (winter_decorations.py:636-642).  
  Second check: Audit 6.5/7.12: Glint is 0.012 high and 0.028 across, so it is technically under the 0.03 floor. Seen from above, 0.028 is almost at the floor. The dash shows on covers; in doorstep-day it is barely visible. Deleting it is a correct cheap fix.
- **minor: Faceted outline and crisp rim tips** (single review)  
  The 18-section loft gives polygon kinks in the top-down pickers. Rim has 36 exposed sharp edges at 67 to 80 degrees (audit 7.12), crisp at the tips in the clay sheet.  
  Fix: Use 32 sections in slab() (winter_decorations.py:616) and add a rounding section between z 0.053 and 0.071.
- **minor: Text describes stone slabs; the model is three ice lenses** (single review)  
  The label is 'Ledena staza' and the text 'Kamene ploče s ledenim rubovima'. The model is three saturated blue lenses with pale rims: ice_blue 35%, rime_light 63%, no stone role. In the doorstep garden it reads as blue plates or puddles on the snow, and beside StoneWalkway ('Kamena staza') it is not the same kind of object.  
  Fix: Either rebuild the tops in the stone role with an ice_blue rim, or change the text at winterCollection/index.ts:119 to 'Ledene ploče za stazu preko snijega.' (`packages/js/src/winterCollection/index.ts:116-120`)
- **minor: Stacking and water flags are the reverse of the existing walkways** (single review)  
  stackable is true and placeableOnWater false. In the sandbox data StoneWalkway and WoodenWalkway are not stackable and can be placed on water. A prop dropped on the stones would stand 0.1 above the snow over the gaps between three ovals. The hitbox is 0.9 x 0.9; the walkways use 0.86 x 1. Production attributes of the existing walkways are not in the repo.  
  Fix: Drop the WinterSteppingStones exception at winterCollection/index.ts:41 unless stacking is intended, and decide placeableOnWater to match StoneWalkway. (`packages/game/src/entities/walkwayPlacement.ts:8-12`, `packages/game/src/localSandboxBlockData.ts:1038`, `packages/game/src/localSandboxBlockData.ts:664-678`, `packages/game/src/localSandboxBlockData.ts:849-854`, `packages/js/src/winterCollection/index.ts:41-42`)

## WinterSkates

Verdict: **fix (small)**. Reads as: ice skates hanging on a tree stump.

- **minor: Stump is a stepped 16-sided cone with a lid** (single review)  
  `Stump` and `Cut` are two `rod` cones whose rim bevels have no profile, leaving a stepped, undercut foot and an end-grain disc standing 0.021 proud like a lid; their side walls coincide in two colours over about 0.01. The 16 facets show on the outline in the top-down pickers. Audit: 30 exposed sharp edges on `Stump`.  
  Fix: Lines 645-646: build the stump as one 24-sided `loft` with a flared foot and rounded shoulder, and set `Cut` flush inside the shoulder (top 0.004 above it). (`assets/scripts/generate-winter.py:127,138-144`, `assets/scripts/winter_decorations.py:645-646`)
- **minor: Skates float level and are sunk into the stump** (single review)  
  Both boots hang level at mid-height, blade bottoms 0.040 and 0.112 above the ground, with their backs 0.06 to 0.09 inside the bark; the `Cord` rods are straight sticks from cuff to peg. It reads as skates on a stump at zoom 100, but close up they neither hang from the laces nor rest on anything.  
  Fix: Lines 648-651: hang each boot toe-down (about 0.35 rad) from its cord, touching the bark only at the heel; or hang one each side with the laces over the top, as "draped over" says. (`assets/scripts/winter_decorations.py:648-651,666`)
- **minor: From the back the stump hides the skates** (single review)  
  Both skates hang on the front, so in the two back rotations the prop is a brown tub with a cream lid, a red bow and slivers of boot. The stump, 0.55 wide and 0.44 high in flat `trunk` brown, is the dominant mass and the skates the secondary in every view.  
  Fix: Hang one skate on each side of the stump with the laces across the top (lines 648-668), and reduce the stump radius to about 0.22 so the boots show past it. (`assets/scripts/winter_decorations.py:645-651`)

## WinterIceSwan

Verdict: **restyle**. Reads as: A blue toy duck or rubber swan.

- **major: Blue bath-toy duck, not carved ice** (confirmed)  
  Body, neck and head show #427bea to #4085df on the cover (deep enamel blue) in the shared satin (C-MAT). With a gold cone beak and violet eyes it reads as a rubber duck in catalogue z200-a and slope-day. Nothing translucent or glossy says ice.  
  Fix: Use a lighter rime body with ice_blue in carved hollows and a glossy ice node split in save() (generate-winter.py:185). Carve the beak in ice or rime.
- **major: Neck folds; big head sits on the chest** (confirmed)  
  The neck path (691-709) turns back between z 0.29 and 0.46, so the 0.2-wide head (710) sits low over the breast. At rot0 and rot3 (sheet cells 1,4; covers 1,4) the silhouette is a duck, not a swan's tall S.  
  Fix: Raise the neck path to about 0.75 at the top, thin neck radii to 0.06-0.045, and cut head radii (710) to about 0.07.
- **minor: Wings are pillows plus stacked feather balls** (partly confirmed; first rated major)  
  Each wing is a flat ellipsoid (676-682) plus three overlapping feather ellipsoids (683-690): 14 islands (audit 7.14) against six or fewer. Feathers poke out as lilac slivers (sheet 2,3; clay 2) and overlap coplanar (audit 6.9). The brief asks for broad carved wings.  
  Fix: Replace Wing and Feather with one lofted, raised wing per side with a scalloped trailing edge modelled in.  
  Second check: The feather slivers do poke out under the wings (sheet cells 2-3), and there are 14 islands. But the wings read as wings on the covers, the coplanar areas are tiny (0.0012, audit 7.14), and 'six or fewer' is an aim. This is close-up detail.
- **minor: Faces +X instead of the front** (single review)  
  Head and beak point +X (top-down sheet cell 5, head at right), but the file states the front is -Y (winter_decorations.py:1). Every picker image shows a side view, and in a row of props the swan faces 90 degrees off.  
  Fix: Rotate the swan parts -90 degrees about Z (swap x and y in lines 674-713) so the beak faces -Y. (`assets/scripts/winter_decorations.py:1`)
- **minor: Kinked neck and faceted head** (single review)  
  The 9-point, 12-sided stem bends at angles (sheet 2,3,6; clay 2) and leaves a concave crease at the neck base (audit 6.8). The head is an 80-triangle ball (C-BALL) with a polygonal outline in sheet cells 1-4.  
  Fix: Resample the neck path to about 20 points, and give the head subdivisions 3.

## WinterSnowBorder

Verdict: **restyle**. Reads as: A white bolster, pipe or barkless log lying on the snow.

- **major: Tube profile, not a low drift** (confirmed)  
  The section (729-740) is a half-round 0.26 wide and 0.24 tall, widest at 23% height (0.13 vs 0.101 at ground), so it undercuts and draws a dark contact line. In snow-day and grove-day (beside FallenLog) it reads as a pipe or barkless log.  
  Fix: Use a wide, low drift: base half-width about 0.22 flaring into the ground, crest about 0.17 high and off-centre, no undercut.
- **major: Dark seam ring at every join** (confirmed)  
  Each piece is a capped loft (loft() caps both ends, winter_decorations.py:13), and smooth weighted normals at the end ring bend toward the flat cap. Abutting pieces show a dark ring at each join in the snow day and night L-run.  
  Fix: Leave the ends uncapped (add a cap flag to loft()) or mark the end-ring edges sharp so side normals stay continuous across joins. (`assets/scripts/winter_decorations.py:10-18`)
- **major: Run ends are flat 9-gon cuts** (confirmed)  
  Where a run stops, the flat, unbevelled cap shows as a cut pipe or log end: grove-day, woodland-day, the far end in snow-day, and sheet cells 1-4. Nothing tapers into the snow.  
  Fix: Add an end variant that tapers h and w to the ground over the last 0.1, picked at runtime where there is no neighbour, or at least bevel the cap.
- **major: Snow border vanishes at midday and turns periwinkle in snow weather** (partly confirmed)  
  It is a single snow colour with no accent, so on snow at zoom 100 it is barely visible (catalogue #15, #28). Under snowfall it turns a saturated periwinkle, darker than the brightened ground, so it reads as a tube, not a drift.  
  Fix: Draw the drift with the ground snow material (as WinterCliff_Cap does) and a darker lavender underside and base. Otherwise add a contrasting crest in the winter_decorations.py border branch.  
  Second check: By day the border is low-contrast but visible as a pale tube (snow-day), so 'vanishes' is overstated. In snow-snow it turns a saturated periwinkle, darker than the brightened ground, and reads as a pipe, not a drift.
- **minor: Same value as ground by day, darker in snowfall** (partly confirmed; first rated major)  
  The snow role is correct, but the top (#c5cdf3) equals the ground (#c6cef6) in snow-day, so only its shadow shows it. In snow-snow the side (#abb5f5) is darker and more lilac than fresh ground (#c2cdee), because props get almost no lying snow (C-SNOW, WinterCollection.tsx:19).  
  Fix: Give snow borders ground-level snow cover (higher maxThickness and coverage than winterSnow) and a light rime crest for daytime contrast.  
  Second check: By day, matching the ground's value is expected for a snowdrift on snow and is not a defect. In snowfall (snow-snow crop) the bank does turn visibly more lilac and darker than fresh ground; that is the collection-wide C-SNOW.
- **minor: Tile-wide hitbox on a 0.28-deep strip** (single review)  
  The declared hitbox is 1 x 1 x 0.25; the model is 1.00 x 0.24 x 0.28. The avatar's collision box becomes 0.88 x 0.88 and, at 0.25 high, is under the 0.42 step limit, so by the code the avatar steps up onto an invisible tile-wide box instead of over a narrow drift. Read from code, not run. Visually it is a plain white log with cut ends (204 triangles at zoom 100).  
  Fix: Set hitboxDepth 0.3 for WinterSnowBorder in preview() (width stays 1), or add both borders to narrowAvatarCollisionFootprints at gardenAvatarMovement.ts:616. (`packages/game/src/entities/avatar/gardenAvatarMovement.ts:1201-1238`, `packages/game/src/entities/avatar/gardenAvatarMovement.ts:742-779`, `packages/game/src/entities/avatar/gardenAvatarMovement.ts:78`, `packages/js/src/winterCollection/index.ts:24`)

## WinterSnowBorderCurve

Verdict: **restyle**. Reads as: A bent white pipe, a macaroni elbow.

- **major: Reads as a pipe elbow** (confirmed)  
  The same tube section swept on a 0.5-radius quarter arc (winter_decorations.py:719-724) reads as a bent pipe in cover 1, catalogue #28 and the snow-day L-run.  
  Fix: Restyle with the straight's new drift profile (BORD-1). Keep the end positions (0.5,0) and (0,0.5).
- **major: Seam rings at both joins** (confirmed)  
  The geometry lines up: ends sit on tile-edge midpoints and the sections are equal at t=0 and t=1 (lines 725-726). But the capped-loft normals put a dark ring at both joins in snow-day and snow-night.  
  Fix: Same fix as BORD-2: uncapped ends or sharp end-ring edges in loft().
- **major: Straight and curved borders meet in visible seams** (confirmed)  
  The straight piece bulges in the middle and ends in rounded caps. The curve is a thinner, even tube. Where they meet, crease rings and a step in width make the L-shaped run look like plumbing, not one drift.  
  Fix: In winter_decorations.py, give the border and the curve one shared cross-section that ends flat and open at the tile edge.
- **minor: Tile-wide hitbox on a 0.63 quarter curve** (single review)  
  The declared hitbox is 1 x 1 x 0.25 against a measured 0.63 x 0.24 x 0.63 quarter curve, with the same avatar-collision effect as the straight border (code reading only). Its cover fills 5.0% of the frame, the second smallest of the set, and both cover and top-down image read as a white elbow pipe.  
  Fix: Set the curve's hitbox to 0.65 x 0.65 in preview(); if the box cannot be moved to the corner the curve occupies, add a narrow footprint entry for it instead. (`packages/js/src/winterCollection/index.ts:24`)

## WinterFir

Verdict: **fix (small)**. Reads as: small potted Christmas tree with a gold star.

- **minor: Lamp-warm 'Heart' dot reads as a nub on the star** (single review)  
  A 0.042 ball at the star's centre, 0.044 in front of its face, shows as a bump on the star in cover rot0/rot1 and sheet cells 1-2. It is not in the brief ('single gold star'). It uses the lamp_warm glow role but is never emissive (audit 6.4).  
  Fix: Delete the Heart dot (winter_market.py:99), or sink it flush into the star in holiday_gold. (`winter_market.py:99`)
- **minor: Three tier greens paint a light-to-top gradient** (single review)  
  The tiers use evergreen, crop_leaf and canopy_light from bottom to top, so the tree lightens upward like painted lighting. crop_leaf is a crop role. Evergreen is the named role for fir needles.  
  Fix: Use 'pine' (evergreen) on all three tiers at line 93; at most one lighter cap tier in canopy_light. (`winter_market.py:93`)
- **minor: Flat star shows as a yellow bar in the top-down pickers** (single review)  
  The star is a flat medallion facing front. In all four top-down picker images it is a yellow bar over a green rosette. Its side faces read dull tan under the shared satin finish (C-MAT), where a glossy gold would stay bright.  
  Fix: Tilt the star about 25 degrees back (x rotation) in ornament() at line 98, so its face shows from above as well. (`winter_market.py:94-98`)
- **minor: No lying snow on the fir in snow weather** (single review)  
  In catalogue-snow and doorstep-snow the tiers stay fully green with no cap. Pine and PineAdvent keep a winter cover. This comes from C-SNOW (0.018 thickness, 0.35 coverage), and the tiers are the natural place where snow would show.  
  Fix: Give WinterFir its own snow profile in WinterCollection.tsx (for example 0.05 thickness, coverage 1) so the tier tops whiten. (`WinterCollection.tsx:19`)

## WinterWheat

Verdict: **restyle**. Reads as: striped layer cake or a pot of succulents.

- **major: Green drum plus three full ribbon bands read as a layer cake** (confirmed)  
  A solid green cylinder (0.14-0.42, r 0.27) rises out of the bowl, wrapped by three stacked full-height bands (blue, white, red) with no bow or knot. On the cover, at catalogue #17 and on the doorstep table it reads as a striped cake or pot, not wheat tied with a ribbon.  
  Fix: Drop the 'Wheat' drum (line 103) to bowl-rim height. Replace the three bands with one narrow tricolour band around the blade bases, plus a two-loop bow and tails at the front. (`winter_market.py:103,120-130`)
- **major: Thick six-sided blades look like aloe or crystal spikes** (confirmed)  
  35 stems swept with 6 sides, 0.09 across with pointed tips, form a ring of faceted spikes. Clay shows hard 60 degree ridges on every blade (audit 6.8). Christmas wheat should read as one dense soft clump of fine blades.  
  Fix: Build the wheat as one soft rounded tuft (loft) with 8-10 modelled blade tips on top. Use stem(..., 8) or more sides with a rounder taper; thinner blades stay at or above 0.03. (`winter_market.py:104-119`)
- **minor: Stepped ribbon bands with ledges and off-shaded faces** (single review)  
  The bands step in radius (0.26, 0.25, 0.24), and each has a square rod rim (C-ROD). The result is a ridged stack with lighter lips and darker faces. 16% of the ribbon area is shaded more than 45 degrees off (audit 6.11), and creases sit at 78.9/101.1 degrees.  
  Fix: Make the ribbon one loft band with three vertex-colour stripes and a rounded profile, replacing the three vertical() rods. (`winter_market.py:120-130`)
- **minor: Bowl hidden; cream bowl with terracotta lip adds colours** (single review)  
  The drum fills the bowl, so only a thin cream annulus, an orange ring and a lilac-shaded underside show. Terracotta is an autumn role and differs from the bowl body. The model shows 9 colours, against one dominant, one secondary and one accent.  
  Fix: Paint the Lip 'cream' like the bowl (line 102), and show more of the bowl wall by lowering the clump. (`winter_market.py:101-102`)
- **minor: Bowl of wheat is twice as wide as the fir pot** (single review)  
  At 0.68 wide and 0.71 tall it matches the holly pot and dwarfs the fir's pot (about 0.34). On the doorstep display table it covers most of the tabletop, so a tabletop bowl reads as a planter.  
  Fix: Author the bowl at about 0.45 across (bowl radii 0.15 to 0.22 at line 101) and let save() keep that size; update the height 0.72 in index.ts.

## WinterAdventWreath

Verdict: **fix**. Reads as: Advent wreath with four red candles.

- **minor: Candles are faceted decagon prisms with stepped rims** (partly confirmed; first rated major)  
  At radius 0.083 the candles get 10 sides and a square rim step (C-ROD). On the cover they show hard vertical facet bands. The top-down pickers show decagon tops ringed by the step, and the audit counts 58 exposed 90 degree edges on Candle.  
  Fix: Fix C-ROD (16+ sides, round rim profile), or build the candles with a rounded loft and a domed top instead of vertical() at line 146. (`winter_market.py:146`)  
  Second check: This is C-ROD: 10 sides, and audit 7.18 has 58 exposed 90-degree edges on Candle (0.051 rim segments). Facet bands show on covers and decagon tops in the pickers. At z200 (catalogue-day-z200-b) the candles read smooth, so it is a cover and close-up issue.
- **minor: Four red berries sit wholly inside the cones** (single review)  
  The berries (radius 0.309 ring, z 0.212, r 0.036) land inside the cone ellipsoids (radius 0.298 ring, z 0.201), as audit 6.7 reports. No red berry shows in any cover, sheet or capture, so the greenery has no red accent and carries 320 hidden triangles.  
  Fix: Move the berry pairs halfway between candle and cone (another angle offset at line 143), raise them onto the sprigs, or delete them. (`winter_market.py:141-144,149-155`)
- **minor: Cones read as smooth brown eggs or chestnuts** (single review)  
  Each cone is a plain trunk-coloured ellipsoid with no scale break. At zoom 100 and on the cover they read as chestnuts or eggs lying on the wreath, not pine cones.  
  Fix: Shape each cone as a loft with two or three stepped scale rings and a pointed tip, lying flat. (`winter_market.py:149-155`)
- **minor: 0.01 wax disc and candle-top concave creases** (single review)  
  The cream Wax disc is 0.01 thick (audit thin parts) and sits on the stepped candle top. The audit's 160 concave creases at 80-100 degrees are all on Candle and Wax. They show as a pale ring with a hard step around each flame (clay cell 1, cover), not on the greenery.  
  Fix: Replace Wax with a 0.035 tall domed cream cap that blends into the candle top, or colour the candle's cap faces cream. (`winter_market.py:147`)
- **minor: Sprig braid reads as rope; torus silhouette faceted** (single review)  
  16 identical lozenges in two alternating greens cut into a 20x8 torus. They read as a braided rope or bread loaf rather than branches, and clay shows intersection seams. The torus outline shows corners in top-down and cover views. canopy_light is a base canopy role, not evergreen.  
  Fix: Raise ring() to 32x12 (generate-winter.py:149). Use flatter frond() sprays in evergreen pointing one way around the ring, not upright ellipsoids. (`generate-winter.py:149`, `winter_market.py:132-140`)
- **minor: Wreath candles barely glow at night** (single review)  
  With halo opacity 0.16 and pale cream flames, the wreath reads as lit only close up. The ice lantern next to it glows clearly. Its four flames are its main night feature.  
  Fix: Raise the WinterAdventWreath halo opacity to about 0.35 and emissivePeakIntensity to about 5.5 in winterCandleLights. (`packages/game/src/entities/winterLighting.ts:8`)

## WinterGate

Verdict: **restyle**. Reads as: plank gate with a green caterpillar and two gold cones.

- **major: Garland of 11 balls reads as a green caterpillar** (confirmed)  
  Eleven overlapping spheres in two greens along a sag curve read as a segmented caterpillar on the cover, in every rotation, at catalogue #19 and in the doorstep fence line. Clay shows the ball seams.  
  Fix: Sweep one thick tapered evergreen tube along the sag with stem(), add three or four flattened sprig lobes, and keep the three red berries. (`winter_market.py:170-177`)
- **major: Bells are straight cones; read as traffic cones or party hats** (confirmed)  
  Each bell is a straight tapered rod (r 0.077 to 0.035) on a flat lamp_warm disc, with no dome or flared lip. At zoom 100 and on the cover they read as gold cones. lamp_warm is a glow role on a part that never glows (audit 6.4).  
  Fix: Loft a bell profile in holiday_gold (domed crown, waisted body, flared rounded lip) with the clapper showing below, and hang it from a small loop under the garland. (`winter_market.py:162-165`)
- **major: Bark-coloured posts clash with the Fence it joins** (confirmed)  
  Posts and rails use 'darkwood', which maps to trunk (C-ALIAS). Their shaded sides read purple-maroon (sheet cells 1, 6). In doorstep-day the gate's square dark posts sit between the Fence's rounded orange timber posts and look like a different material.  
  Fix: Paint Post and Rail with timber_dark (the Fence's role) at lines 159 and 169. Consider matching the Fence post's rounded cap and section. (`winter_market.py:159,169`)
- **minor: Rails and pickets thinner than structural timber** (single review)  
  Rails are 0.06 deep by 0.085 tall and pickets 0.073 deep, under the 0.12 floor for structural timber. The lower rail reads as a thin dowel next to the chunky Fence rails in the doorstep crop.  
  Fix: Make the Rails 0.12 tall by 0.08 deep and the pickets 0.09 deep; keep the 0.3 leaf half-width. (`winter_market.py:167,169`)
- **minor: Open leaf swings garland end and bell into the hinge post** (single review)  
  The leaf turns -pi/2 about x=-0.3, so front decor ends up at x = -0.3 - z. The hinge-end garland ball (z 0.10, r 0.07) lands at x about -0.40, and the left bell (z 0.17, r 0.09) at x about -0.47, z about 0.10. Both are inside the post (x -0.44 to -0.31, z within ±0.07). Derived from code; no open capture.  
  Fix: Start the garland 0.08 inside the hinge post and move the hinge-side bell inward (x -0.12), or put the decor on the leaf's back face. Check an open-gate capture. (`FenceGate.tsx:122-131,175,190`, `winter_market.py:162-177`)
- **minor: Gate caps stay bare while neighbouring Fence caps whiten** (single review)  
  In doorstep-snow the Fence posts on both sides wear white caps, but the gate's flat end-grain caps and top surfaces show no snow, which makes the gate stand out. The gate uses SnowOverlay at 0.035; the evidence does not show why it stays bare.  
  Fix: Check the WinterGate snow overlay against Fence, raise snowThickness to 0.07 as FenceGate uses (FenceGate.tsx:37), and recapture. (`FenceGate.tsx:37`, `FenceGatePostsPart.tsx:45-50`)
- **minor: Gate posts do not match the fence they join** (single review)  
  The gate's posts are square, in the bark role, with pale end-grain caps; the Fence beside it has round golden posts. The gate is 0.88 wide where existing gates are 1.28, and 0.77 tall (AutumnFenceGate 0.74, plain FenceGate 0.55). The rails do meet the gate posts, with no gap. It reads as a gate from a different, darker fence.  
  Fix: Move Gate Post and Gate Rail from trunk to timber_dark in the build script so the gate matches the Fence; keep the size.

## WinterLogReindeer

Verdict: **fix (small)**. Reads as: cute wooden log reindeer with red nose and bow.

- **minor: Head and legs in sawn-plank timber, so the head reads as a can** (partly confirmed; first rated major)  
  Only the body log is bark (trunk). The head, legs, ears and tail use 'wood', which maps to timber_light (plank). From cover rot2/rot3 the head's back end is a plain flat orange disc, a painted can rather than a short log. That weakens 'built from short logs'.  
  Fix: Paint the Head 'trunk' with end_grain caps at both ends (add a rear Cut at y -0.047), and the legs timber_deep or trunk. Keep the ears and tail light for contrast. (`winter_market.py:185,199,214,217`)  
  Second check: True: the Head is timber_light with no rear end-grain cap, so covers 3-4 show a plain orange disc. It still reads clearly as a wooden log reindeer, and the light head usefully contrasts with the bark body, so this is a small material fix.
- **minor: Proud end-grain discs and stepped log rims** (single review)  
  The end-grain Cut and Muzzle discs are 0.015-0.025 thick and sit about 0.01 proud of the log ends, on top of the square C-ROD rims. They show as pale rim rings and a double outline (clay cell 2, cover rot2 rear), and the audit counts 380 concave creases at 80-100 degrees. The 16-gon head outline shows in sheet cell 6.  
  Fix: Colour the log rods' cap faces end_grain instead of adding disc rods (lines 212-213, 218), and round the rims once C-ROD is fixed. (`winter_market.py:212-213,218`)
- **minor: Eye glint 0.015 across, under the 0.02 floor** (single review)  
  The glint is 0.28 of a 0.028 eye, so 0.015 across. In sheet cell 1 it is a pinpoint. At zoom 100 (catalogue-day, night crops) the eyes read as flat violet dots with no sparkle.  
  Fix: Raise the eyes to r 0.036 at line 221 and clamp the glint radius to at least 0.011 in eyes() at line 61. (`winter_market.py:61,221`)

## WinterFrituleStall

Verdict: **fix**. Reads as: Market food stall with a red and cream awning and cones of orange balls.

- **minor: Fritule are mandarin orange and read as fruit** (single review)  
  Three of the four fritters in each cone are `pumpkin_light`, the role of the top mandarins; only the top one is `nut_caramel`. At zoom 100 and on cover 1 the cones read as oranges or ice-cream scoops rather than fried dough balls with icing sugar.  
  Fix: winter_market.py:246: colour all four fritters `nut_caramel` (the biscuit tone on the cocoa table) and add a small `cream` cap ball, radius about 0.03, on the top one for icing sugar. (`assets/scripts/winter_market.py:246`)
- **minor: Awning posts are under the structural timber floor** (single review)  
  `Pillar` is 0.093 x 0.10 in section (the model exports at scale 1), under the 0.12 floor for structural timber: about 9 px at zoom 100 carrying a 0.87-wide awning. The front `Trim` strips are 0.068 x 0.056, decorative and above the 0.03 part floor.  
  Fix: winter_market.py:231: Pillar size `(0.12, 0.12, 0.56)`; x can stay at 0.342, inside the awning edge at 0.435. (`assets/scripts/winter_market.py:228-230`, `assets/scripts/winter_market.py:231`)
- **minor: Awning covers only the back half, on two rear posts** (single review)  
  The seven stripe slabs span y about -0.07 to 0.40 on two rear posts, so the roof shelters the space behind the counter while the cones at y -0.241 stand in the open. The stall still reads in all four covers; this is a style correction. The label says 'Kućica' (little house).  
  Fix: winter_market.py:237 and 242: move the Stripe and Valance centres about 0.15 toward the front so the awning shades the goods, and add two short front brackets from the Ledge. (`assets/scripts/winter_market.py:231-242`)
- **minor: Paper cones are stepped 10-sided cups** (single review)  
  `vertical('Paper', ...)` makes a 10-sided frustum, radius 0.043 to 0.104, with square stepped ends. The raised end shows as pale angular tabs between the fritters and a stepped foot on the ledge. Audit: 45 exposed sharp edges, 60 concave creases, 17% of the part shaded over 45 degrees off. Small at zoom 100. ChestnutRoastingCart's cones are pointed.  
  Fix: After the `rod()` fix (MKT-2), narrow the foot at winter_market.py:244 to about 0.02 so it reads as a cone, and sink it 0.02 into the Ledge so no step shows. (`assets/scripts/winter_market.py:244`)

## WinterLicitarStand

Verdict: **fix**. Reads as: Wooden rack of four red hearts, each with a white patch and a yellow dot.

- **minor: Icing reads as a fried egg** (single review)  
  The icing is a filled white heart at 0.67 x 0.63 scale with a gold ball, radius 0.034, in the middle. At zoom 100 each ornament reads as a fried egg in a red frame. A licitar heart is red with piped white lines round the edge; the catalogue text says 'bijelim ukrasima' (white decorations).  
  Fix: winter_market.py:270-280: replace the filled `Icing` with a piped border, a white `stem` of radius about 0.016 following `heart` at 0.8 scale, leave red in the middle, and shrink `Sugar` to 0.02 or drop it. (`assets/scripts/winter_market.py:270-280`, `packages/js/src/winterCollection/index.ts`)
- **minor: Hearts are decorated on the front only** (single review)  
  Icing and sugar dots sit on the front face only, so covers 3 and 4 show four plain red hearts on a rack. A new placement starts at rotation 0 (pendingHudPlacement.ts:332), where the game camera in the -X, -Z corner looks at the model's back; that is read from code, not seen in a capture.  
  Fix: winter_market.py:270-280: add a second `Icing` at y -0.039 and `Sugar` at y -0.024 (mirrored about the heart centre, y -0.082) so both faces are decorated. (`assets/scripts/winter_market.py:270-280`, `packages/game/src/arrangements/winterGardens.ts`, `packages/game/src/hud/pendingHudPlacement.ts:332`)
- **minor: Frame timber is under the 0.12 floor** (single review)  
  `Post` is 0.079 x 0.081 and `Beam` 0.097 x 0.083 in section, exported at scale 1; the structural timber floor is 0.12. The posts are about 8 px wide at zoom 100. The rack still reads in the 0.75 downscale and in the zoom-46 mobile capture, so this is a hard-rule deviation with a small visible cost.  
  Fix: winter_market.py:251: Post section 0.12 x 0.12. Line 266: Beam 0.12 deep and 0.10 high; the deeper beam also embeds the Loops (LIC-4). (`assets/scripts/winter_market.py:251`, `assets/scripts/winter_market.py:266`)
- **minor: Hanging loops are straight pegs that neither wrap the beam nor reach the hearts** (single review)  
  `Loop` is a straight gold rod, radius 0.017, from the beam's centre line down 0.126. It lies tangent to the beam front (audit: penetration 0.0000) and stops 0.011 to 0.031 above the heart's notch. Close up it reads as a gold peg in front of the beam, not a ribbon the heart hangs from. Not noticeable at zoom 100.  
  Fix: winter_market.py:268: start the Loop at the beam top (z + 0.04), end it at z - 0.16 inside the notch, and set y so it sinks 0.01 into the beam front; colour it `cream` as a ribbon. (`assets/scripts/winter_market.py:268`)

## WinterCocoaTable

Verdict: **fix**. Reads as: Round table with a blue pot, two red mugs of cocoa and a plate of biscuits.

- **major: Table top is a 16-sided disc with a stepped rim** (confirmed)  
  `Table` is a `rod` of radius 0.43: 16 sides and a square stepped end bevel. The polygon outline and two-tier rim show on cover 1 and at zoom 200; at zoom 100 the corners are faint. Audit: 64 exposed 90-degree edges, total length 10.46 (third longest in the collection), 17% of the top shaded more than 45 degrees off.  
  Fix: Give the top at least 32 sides and a round 0.04 bevel: fix `rod()` (MKT-2) or loft the disc at winter_market.py:284. Re-shoot the four covers. (`assets/scripts/generate-winter.py:127`, `assets/scripts/generate-winter.py:138-144`, `assets/scripts/winter_market.py:284`)
- **major: The tabletop and vessels inherit hard stepped profiles** (single review)  
  The tabletop alone has 32 concave creases and 17% of area shaded >45° off. The clay sheets show the thick bright rim and obvious 16-sided tabletop with angular mug, lid and biscuit contours. The normal-zoom table reads clearly, and the finish is conspicuous in the close catalogue framing.  
  Fix: Use the corrected radial profile for the table and ceramics. Merge mug wall, rim and fill above an open recess and move tiny chocolate marks onto the biscuit surface. (`assets/scripts/generate-winter.py:123-145`, `assets/scripts/winter_market.py:282-321`)
- **minor: Same steps and facets on foot, pot, spout, mugs, plate and biscuits** (single review)  
  Every other round part is the same `rod`: foot, pot and plate with 16 sides; stem, spout, mugs and biscuits with 10; all with stepped ends. Cover 1 shows a faceted pot shoulder, a stepped spout tip and a bright band at the base of the foot. Audit: mugs 29% shaded more than 45 degrees off, whole model 16.1%.  
  Fix: Covered by the `rod()` fix (MKT-2). Afterwards check the foot's base bevel meets the ground without a lit lip and re-count triangles. (`assets/scripts/winter_market.py:282-288`, `assets/scripts/winter_market.py:292`, `assets/scripts/winter_market.py:303-313`)
- **minor: Top is one flat disc with no plank gap or lip** (single review)  
  The top is a single smooth disc in `timber_light`; the hatch on the cover is a cover artefact, not grain. GardenTeaTable, the nearest existing prop, has three planks with modelled gaps, so the winter table carries less timber detail than its neighbour. The colour itself is in family (#f0a34c, equal to OutletDisplayTable's shelf).  
  Fix: winter_market.py:284: add two plank gaps across the top (about 0.012 wide, 0.01 deep, `timber_dark`) or a 0.03 raised rim band; keep the disc as one mass. (`assets/scripts/winter_market.py:284`)
- **minor: Chips, mug rims and plate are under the 0.03 floor** (single review)  
  `Chip` balls are 0.026 across (audit 0.025), mug `Rim` tubes 0.024, the `Plate` 0.029 high and the `Cocoa` disc 0.005 thick. The six chips are about 2.5 px dots at zoom 100 and cost 80 triangles each; the rims read as a clean cream line. A hard floor with a small visible cost.  
  Fix: winter_market.py:314-322: replace the six chip balls with three flat `bed_soil` discs, radius 0.02, sunk into each biscuit. Line 293: Rim tube 0.016. Line 303: Plate 0.035 high. (`assets/scripts/winter_market.py:293-294`, `assets/scripts/winter_market.py:303`, `assets/scripts/winter_market.py:314-322`)

## WinterMandarins

Verdict: **fix**. Reads as: Wicker basket of pink-red fruit with three oranges on top and cinnamon sticks.

- **major: Seven of ten mandarins are salmon pink** (confirmed)  
  The lower ring uses `carrot_orange`, whose stored albedo clamps to linear (1, 0.0131, 0). In game it samples #fd8a88, salmon pink, against about #f0a040 for the three `pumpkin_light` fruit on top. At zoom 100, in the 0.75 downscale and on mobile the basket reads as peaches or tomatoes with three oranges on top; at night the ring turns tomato red.  
  Fix: winter_market.py:343: use `pumpkin` (#f0803a) for the ring, keep `pumpkin_light` on top, and check the result on screen. Centrally, make `carrot_orange` storable in `party_style` (Snowman.tsx already works round it with #965320). (`assets/scripts/winter_market.py:343`)
- **major: Mandarins read as apples or tomatoes** (confirmed)  
  'Košara s mandarinama' shows seven salmon-pink fruit and three orange ones with green leaves (carrot_orange 21% of the model, shown #fd8a88; pumpkin_light 9%). On the cover it reads as a basket of apples or tomatoes, and the 56 px top-down thumbnail reads as a tomato tart. The size is fine.  
  Fix: Paint all ten fruit in one reachable orange (pumpkin_light, or the #965320 used at Snowman.tsx:11) in the build script, re-export and regenerate cover and top-down images.
- **major: The lower fruit layer reads red across every cover** (single review)  
  The lower fruit layer uses the clipped carrot colour and competes with the warmer fruit above. Both layers are large enough for the red/orange split to survive default zoom and night.  
  Fix: Assign one reachable citrus role and an adjacent warm shade to both layers. (`assets/scripts/winter_market.py:334-353`)
- **minor: Mandarins are 80-triangle balls that cut into each other** (single review)  
  `ball()` uses subdivision 2 for radii up to 0.195, so each mandarin (radius 0.108), the subject of the prop, has 80 triangles. The polygon outline shows on cover 1 and the sheet; smooth shading hides it at zoom 100. Neighbours in the ring cut into each other by about 0.03 (chord 0.187 against diameter 0.216).  
  Fix: generate-winter.py:112: subdivision 3 from radius 0.08 (320 triangles a fruit); pay for it by thinning the four Weave rings (320 each). winter_market.py:342: six fruit on the ring, or radius 0.094, so they touch without cutting. (`assets/scripts/generate-winter.py:112`, `assets/scripts/winter_market.py:342-345`)
- **minor: Basket body is a stepped 16-sided rod and rib ends are open pegs** (single review)  
  `Basket` is a tapered `rod`: 16 sides with a stepped rim (audit: 22 sharp edges, 32 concave creases, 13% shaded over 45 degrees off). The twelve `Rib` stems have unbevelled ends (71 sharp edges) that poke out under the lowest weave ring as small pegs. Visible at zoom 200 and on the sheet, not at zoom 100.  
  Fix: winter_market.py:338: start the ribs at z 0.04, inside the lowest Weave ring, so their ends are buried. The basket rim follows the `rod()` fix (MKT-2). (`assets/scripts/winter_market.py:324`, `assets/scripts/winter_market.py:333-341`)

## WinterPostbox

Verdict: **fix (small)**. Reads as: Red postbox on a post with a pale snow lid and a letter in the slot.

- **minor: Envelope fold lines are 0.022 thick rods in timber colour** (single review)  
  The two `Fold` rods have radius 0.011 (audit 0.0217 across), under the 0.03 floor, and use `wood` (timber_light), so the envelope's flap is drawn with two orange hairlines about 2 px wide at zoom 100. They do read as a flap on the cover.  
  Fix: winter_market.py:387: radius 0.016 and a paper-shadow role such as `hay` instead of `wood`; or drop the rods and let the red seal carry the envelope. (`assets/scripts/winter_market.py:387`)
- **minor: ink_violet used for the slot and the flag pivot** (single review)  
  `black` aliases to `ink_violet`, reserved for 'small facial features only'. Here it colours the letter `Slot` (3.4% of area) and the flag `Pivot` (0.6%). The slot is almost hidden behind lip and letter, but the pivot, radius 0.055 on the model's left side, reads as a dark violet knob on the red box in covers 1 and 4.  
  Fix: winter_market.py:377: Pivot in `gold`, like the flag. Line 369: Slot in the doorway shadow colour the animal homes share (`animalHomeDoorwayColor`), added as a named role. (`assets/scripts/generate-winter.py:64`, `assets/scripts/winter_market.py:369`, `assets/scripts/winter_market.py:377`)
- **minor: Snow cap is a uniform slab in the frost role and reads as a lid** (single review)  
  `Snow` is one bevelled box, 0.653 x 0.493 x 0.125, overhanging the box by about 0.03 on every side, in `rime_light` (the frost edge role) rather than `snow`. It reads as a pale lid as much as a snow cap. It does stay distinct from the ground: cap #d8e3fd against #c5cef5 by day, #c7d6fc against #adbaf2 at night.  
  Fix: winter_market.py:368: replace the box with one flattened blob (`add_blob` with a `floor`), thicker in the middle and drooping over one front corner; switch to the `snow` role only if the cap still separates from snowy ground. (`assets/scripts/generate-winter.py:63`, `assets/scripts/winter_market.py:368`)
- **minor: Back view is a plain red box** (single review)  
  Cover 3 (back + right) shows a red box with a pale slab on a post: slot, letter, lip and flag are on the front or the model's left. A new placement starts at rotation 0 (pendingHudPlacement.ts:332), where the game camera looks at the back; read from code, not seen in a capture. Real postboxes have plain backs, so this is a judgement call.  
  Fix: After winter_market.py:373: add a `gold` door outline or two hinges on the +y face of `Box`, so the back reads as a postbox door. (`assets/scripts/winter_market.py:369-377`, `packages/game/src/hud/pendingHudPlacement.ts:332`)

## WinterLakeIce

Verdict: **fix**. Reads as: frozen pond tile / blue box on cover.

- **major: Ice body painted enamel blue** (confirmed)  
  Glacier uses alias 'blue' -> enamel_blue, a warm-prop accent role. It renders as saturated royal blue, half of every cover and the whole exposed pond side, reading as a plastic tray rather than ice.  
  Fix: winter_blocks.py:15: paint Glacier 'ice' (ice_blue) or add a deeper ice seasonal role; keep the top lighter. (`assets/scripts/winter_blocks.py:15`)
- **minor: Notches at every tile join on exposed pond sides** (single review)  
  Each tile's Glacier is its own box bevelled 0.042 on all edges, so a run of ice shows a vertical V notch at every tile seam on its exposed side. Also applies to WinterMagicIce.  
  Fix: Build Glacier with bevel only on bottom edges (or 0 vertical bevel) so side faces join flush; rim the run at runtime like the shore. (`assets/scripts/winter_blocks.py:13-19`)
- **minor: Top slab unbevelled with smoothed side normals** (single review)  
  Surface box has bevel 0; its exposed rim is a hard 90-degree edge, and smooth shading blends top and bottom normals across the side, giving a dark band (clay) and mid-blue stripe on cover. Same on MagicIce.  
  Fix: Mark Surface side faces flat/hard-edged (split normals), or merge Surface into Glacier as one box with a top-only lip. (`assets/scripts/winter_blocks.py:20`)
- **minor: Bubbles show as pentagons** (single review)  
  C-BALL: bubbles radius <0.195 get the 80-triangle icosphere; flattened, their outlines are clear pentagons on the cover and top-down pickers. Also MagicIce bubbles.  
  Fix: generate-winter.py:112 ball(): subdivisions 3 for flattened discs, or build bubbles as round ring discs.

## WinterSledTrack

Verdict: **fix**. Reads as: snow slab with two blue sled runner lines.

- **major: Ground track breaks the island rim and soil body** (confirmed)  
  Placed as a ground tile at the island edge, the track stops the rounded snow lip and the orange soil body. It leaves a notch with a flat pale-blue side 0.4 tall. Cause: these pieces count as solid terrain for their neighbours (terrainShapes.ts:325-330) but have no entry in terrainRimBlockShapes, so no rim is built for them.  
  Fix: Register the three track pieces (flat, flat, angle) and the steps as snow-surface entries in terrainRimBlockShapes, so the rim, lip and soil body continue past them. (`packages/game/src/entities/terrainRim/terrainShapes.ts:86,222-227,325-330`)
- **major: Two-tone side walls from an unbevelled smooth-shaded box** (confirmed)  
  Every exposed side shows a light upper half and a dark periwinkle lower half that follow no geometry. The clay render is black on the lower half. Snowpack and Bank are boxes with bevel 0 and smooth shading, so each corner normal blends three faces (audit 6.11: 41% of Snowpack shaded more than 45 degrees off). The edges also stay at 90 degrees.  
  Fix: winter_blocks.py:50-51: give Snowpack a 0.06 terrain bevel on its exposed bottom and vertical edges, or mark its faces flat. Better, merge Snowpack and Bank into one body. (`assets/scripts/winter_blocks.py:50-51`)
- **minor: In snowfall the track is a satin strip with an outline** (partly confirmed; first rated major)  
  Under lying snow the ground turns to the grey-lilac full cover, but the track tops keep their satin lilac. A thin grey line outlines the ground tiles and the ramp toe, and the grooves stay bright blue. The run reads as a pasted-on mat rather than part of the snow field. Causes: StaticProp single satin material (C-MAT) and the snow cap (C-SNOW).  
  Fix: Split the top (Track and Bank) into a _Cap node and draw it with useGroundPatchStandardMaterial surface 'snow', as WinterTerrain.tsx:63-79 does for the cliff cap. (`packages/game/src/entities/WinterCollection.tsx:19-33`)  
  Second check: Crops of catalogue-terrain-snow vs day (v2crops/tsnow.png, tday.png) show a thin grey step line along the ground tiles and a slightly more lilac top in snow only. It is subtle at zoom 100, and the blue grooves staying blue is expected. Same cause as SLW-3.
- **minor: Stripe lines under the top edge of exposed sides** (single review)  
  The top 0.056 of each side is made of three separate pieces: Snowpack top, Bank 0.344-0.38 and closing panels 0.38-0.4. Each shades differently, so a pale line and a purple line run just under the top edge. They show at zoom 100 and 150 on the terrace end and at the island edge.  
  Fix: Drop the Bank box and the separate closing panels (lines 51, 91-107). Extend the body to 0.4 and weld the Track sheet's border to its top edge. (`assets/scripts/winter_blocks.py:51,91-107`)
- **minor: Body uses the frost role and the grooves use the steel role** (single review)  
  The Snowpack body is rime (the role for frost patches on the ground), so the exposed sides read cyan beside the periwinkle Block_Snow sides. The groove floors are steel, the role for tools and blades, with saturation 0.40. The grooves still read well as icy runner lines, so the visible cost is small.  
  Fix: winter_blocks.py:50: make Snowpack 'snow'. Line 72: make the groove floor 'ice' and the walls a snow shade, so ice_blue is the single accent. (`assets/scripts/winter_blocks.py:50,72`)
- **minor: Sled track breaks the island rim and outlines in snowfall** (single review)  
  At an island edge the sled-track tile has no rounded snow lip and its side is a lilac snow wall down to the base, where the neighbouring tiles show the lip and the brown soil wall: a notch in the rim. In snowfall the straight track tiles also get a grey outline against the deeper snow around them. Cause not traced.  
  Fix: Give WinterSledTrack and its curve and slope the same rim and soil side as Block_Snow at island edges (entities/terrainRim/terrainShapes.ts), and match their snow-cover height to the neighbours in snowfall.
- **minor: Track tiles have no edge treatment at exposed sides** (single review)  
  At the island edge, the ground track shows a flat lavender side with no lip or soil, and the snow lips beside it stand proud. On the slope terrace, the straight on a snow block shows a plain slab side next to cliff sides with stones and icicles.  
  Fix: Draw the terrain rim and soil or the cliff edge on exposed track sides, using terrainNeighbourSideHeights like WinterTerrain.

## WinterSledTrackCurve

Verdict: **fix**. Reads as: curved sled run bend.

- **major: Same two-tone unbevelled body and stripe lines as the straight piece** (confirmed)  
  The curve shares builder branch 46-107: its sides split light and dark at mid-height (clay lower half black, audit 6.11 41%), with pale and purple lines under the top. On the terrace it has no rim, and in snowfall it stays satin lilac. The arcs themselves are smooth and join the straight pieces cleanly.  
  Fix: Fixed together with TRACK-1 to TRACK-4 in the shared branch winter_blocks.py:46-107.

## WinterSledTrack_Angle

Verdict: **fix (rebuild the wedge)**. Reads as: snow ramp with sled runner lines.

- **blocker: The ramp formula collapses its toe into degenerate geometry** (single review)  
  At y=0.5 the multiplier in z*(0.5−y) is zero, collapsing entire end loops in both boxes and the sheet. The exported 86 triangles include 12 zero-area faces, two normal flips and three non-manifold edges after seam weld (four with full position welding). The placed view shows a sharp shaded wedge and the spot views expose the collapsed toe.  
  Fix: Build the ramp as a wedge from shared track cross-sections, using one explicit welded row at the toe and triangulating the transition without zero-area or duplicate faces. Preserve exact ±0.5 endpoints, 0.4-height crest and runner gauge. (`assets/scripts/generate-winter.py:250-257`, `assets/scripts/winter_blocks.py:46-107`)
- **major: Sheared side wall smears and layer stripes taper to a point** (partly confirmed)  
  The ramp is the straight tile with z multiplied by (0.5 - y). Its side triangle shades from light to dark with a visible diagonal line, and the Bank and panel stripes taper to a point at the toe. The high-end face shows the two-tone split. Audit: largest normal deviation 180 degrees, 2 flipped triangles.  
  Fix: Build the ramp in winter_blocks.py as its own wedge: one bevelled body with a sloped top, not a shear of the straight tile (generate-winter.py:254-257). Lay the Track sheet on the slope. (`assets/scripts/generate-winter.py:253-257`)  
  Second check: The defect is real: smeared side triangle with a diagonal line, and Bank/Track stripes converging at the toe (covers _3, sheet cell 3). Audit 7.43: max normal deviation 180, 2 flipped, 12 zero-area triangles, 3 non-manifold. But the cited rule ('never ends in a point') is about a neighbour's stone edge, not this; the shading and bevel rules apply.
- **major: Ramp side has no rim and does not take the ground's snow** (confirmed)  
  The exposed side triangle is a flat pale face with no lip or bevel next to the Block_Snow it stands on. Snowfall leaves the ramp satin lilac while the ground turns to full cover, with a grey line at the toe. terrainShapeOf already maps it to 'angle' (terrainShapes.ts:222-223), but no rim is drawn.  
  Fix: Same as TRACK-1 and TRACK-3: register the ramp as a snow 'angle' rim block and draw its top with the ground snow material.
- **minor: Collapsed toe faces: zero-area triangles and glints at the groove joints** (single review)  
  The 12 zero-area triangles and 3 or 4 non-manifold edges come from the toe end panel and the box ends squashed to height 0; they are in the source (spot check 2). The triangles themselves are invisible. At the toe, each groove joint shows a small white wedge glint, about 2 px at zoom 150. These are probably the collapsed or flipped normals.  
  Fix: Fixed by ANGLE-1's dedicated wedge. Otherwise delete the degenerate faces and recompute normals after the shear. (`assets/scripts/generate-winter.py:255-257`)

## WinterSnowSteps

Verdict: **fix**. Reads as: blue stair block with ice-blue nosings.

- **major: Steel-blue risers dominate, so the steps do not read as snow** (confirmed)  
  The risers are 58% of the area in the steel role (for tools and blades, saturation 0.40). The block reads as blue foam or ice boxes beside the snow blocks, bluer than the Block_Snow sides next to it. The brief asks for compacted snow; snow shows only on the treads, at 17% each.  
  Fix: winter_blocks.py:114: change Riser from 'steel' to 'snow'. Keep the ice Lip as the single accent, which keeps the step edges readable on snow. (`assets/scripts/winter_blocks.py:112-118`)
- **minor: The two treads use different whites** (single review)  
  The lower tread is snow (#d6e2f2) and the upper is rime_light (#e2f2fd, the frost-veil role). The upper step reads clearly whiter than the lower one and than the terrace snow it meets at height 0.4, so the walking surface does not continue across the join.  
  Fix: winter_blocks.py:130: use 'snow' for both treads. (`assets/scripts/winter_blocks.py:130`)
- **minor: Two separate riser boxes leave a vertical groove on the sides** (single review)  
  The low and high risers are two bevelled boxes that butt at x=0, with opposite faces overlapping (audit coplanar 0.1045). Their bevels leave a vertical V-groove on both side walls, so the steps read as two boxes pushed together rather than one stair. It shows at zoom 100 on the covers and sheets.  
  Fix: winter_blocks.py:109-118: make one L-profile body, or run the low riser full depth under the high one and bevel only the exposed edges. (`assets/scripts/winter_blocks.py:109-118`)
- **minor: Treads stay bare in snowfall** (single review)  
  In the snow capture the ground turns to full cover, but the treads and lips look exactly as by day. Snow steps that never collect snow read as an odd plastic block. Cause: C-SNOW, plus disableSnowWithWeather in WinterCollection.tsx:27.  
  Fix: Draw the tread tops with the ground snow material (as the cliff cap does), or give terrain tiles the full ground snow preset instead of winterSnow. (`packages/game/src/entities/WinterCollection.tsx:19-33`)
- **minor: Step treads are whiter than the snow ground** (single review)  
  The treads use rime_light (#e2f2fd) while the ground and the cliff caps use the ground snow material. The steps read as a separate bright slab dropped on the field, not as snow continuing up the level change.  
  Fix: Render the tread faces with the ground snow material, as SnowCliff does for WinterCliff_Cap, or paint them with the snow role in winter_blocks.py.
- **minor: Lake garden steps lead off the island** (single review)  
  In the lake test garden the snow steps sit on the open front corner, so they climb from empty space up to the ice. It reads as a mistake in the showcase garden.  
  Fix: Move the steps to an inner level change, for example between the ice and the cliff row, or add a snow tile in front of them. (`packages/game/src/arrangements/winterGardens.ts:114`)

## WinterIceBricks

Verdict: **fix**. Reads as: blue toy bricks / plastic blocks.

- **major: No frost edges** (confirmed)  
  Bricks are plain ice/steel boxes; no rime or frost band on any edge. Brief and label 'Plave opeke s ledenim rubovima' promise frost-edged bricks.  
  Fix: Per brick add a slightly inset rime_light top cap or rime bevel band (second box 0.02 larger on top edge). (`assets/scripts/winter_blocks.py:135-149`)
- **major: Steel role on alternate bricks** (confirmed)  
  Half the bricks use steel (tools and blades), showing lavender-grey beside cyan ice: a checker that reads as plastic toy bricks.  
  Fix: line 144: use ice_blue for all, vary with rime on a few bricks, or add a deep-ice role. (`assets/scripts/winter_blocks.py:144`)
- **minor: Satin finish reads as plastic** (single review)  
  C-MAT: roughness 0.55 on ice gives soft matte faces with no specular glint; with BRK-2 the block reads as soap or plastic next to the snow fort.  
  Fix: Split bricks into an ice material at roughness 0.15 in save() parts map.
- **minor: No snow on brick tops in snow weather** (single review)  
  C-SNOW: winterSnow cap 0.018/0.35; in snowfall the bricks stay bare bright blue while ground and fort are covered.  
  Fix: Give stackable tiles snowPresets.snow like the cliff cap. (`packages/game/src/entities/WinterCollection.tsx:19`)

## WinterCliff

Verdict: **fix (reviewers split: restyle or keep)**. Reads as: thin snow lid on a recessed grey tray with spikes.

- **major: Recessed rock leaves gaps at every tile** (confirmed)  
  Rock is 0.84 wide under a 1.0 cap: 0.08 recess per side, so a terrace face is a row of rounded grey pillows with 0.16 gaps at each join, not a continuous cliff.  
  Fix: line 151: Rock 0.93x0.93 with flat vertical sides (no side bevel), or full 1.0 and bevel only the exposed edges at runtime. (`assets/scripts/winter_blocks.py:151`)
- **major: Cap is a thin hard-edged slab, not a thick snow cap** (confirmed)  
  Cap is 0.092 thick with bevel 0: exposed edge is a crisp lid line with a dark shading band, no rounded snow lip like the Block_Snow beside it.  
  Fix: Add a rounded snow lip capsule (r~0.07) to the Edges group per exposed side; thicken Cap/lip to ~0.14. (`assets/scripts/winter_blocks.py:153`)
- **minor: Icicles are an even comb, not clusters** (single review)  
  Five icicles at fixed 0.154 spacing alternate ice and rime; the short rime ones read as white teeth between blue ones.  
  Fix: Two groups of 2-3 icicles, all ice_blue, irregular lengths. (`assets/scripts/winter_blocks.py:157-166`)
- **minor: Drift lumps fully buried** (single review)  
  Three Drift balls sit inside Shelf and Cap (audit buried 100%); they never show and cost 240 triangles.  
  Fix: Delete or move drifts to x 0.5, z 0.36 as the snow lip of CLF-2. (`assets/scripts/winter_blocks.py:156`)
- **minor: Picker images are blank squares** (single review)  
  All four top-down pickers show only a flat lilac square; nothing identifies the cliff.  
  Fix: Render pickers at the game angle for terrain pieces with edge detail.

## WinterMagicIce

Verdict: **restyle**. Reads as: lake ice with a purple pancake sticker.

- **major: No visible night shimmer, no turquoise** (confirmed)  
  Night captures look like day: aurora is only slightly lighter. Emissive is ice blue at 0.25 with a ±0.035 wobble; nothing turquoise exists in the model or material. Brief and description both promise turquoise and violet glow at night.  
  Fix: Emit vertex colour (emissiveMap-free: emissive white x vertexColors via onBeforeCompile) at ~1.0 night intensity; add a turquoise band role; slower, larger shimmer. (`packages/game/src/entities/WinterLight.tsx:51-57`, `packages/game/src/entities/winterLighting.ts:35`)
- **major: Aurora reads as stacked pancakes, repeated per tile** (confirmed)  
  Three parallel flat ellipses at one height read as stacked discs or three eggs on cover and in game. Aurora sits outside the detailTurn group, so every tile shows the identical stamp in the same direction.  
  Fix: Replace with one soft curving ribbon band inset below a lighter top, crossing tile edges; render Aurora inside the detailTurn group. (`assets/scripts/winter_blocks.py:29-36`, `packages/game/src/entities/WinterTerrain.tsx:148-157`)
- **major: Ink-violet body shows as navy hole** (confirmed)  
  Glacier is ink_violet (V 0.56, facial features only). On exposed pond sides it reads near-black navy, darker at night, and dominates the cover as a dark box.  
  Fix: winter_blocks.py:15: paint magic body ice_blue (or a light violet-ice role), match lake ice body. (`assets/scripts/winter_blocks.py:15`)
- **major: Ink-violet side face reads as a dark hole in the shore** (confirmed)  
  Each exposed magic-ice side is dark indigo (the Glacier part is ink_violet, 48.6% of its area), right beside bright-blue lake-ice sides. It reads as a gap in the lake edge by day and as near-black at night. ink_violet is reserved for small facial features.  
  Fix: In the WinterMagicIce branch of winter_blocks.py, paint the Glacier body with the lake ice side colour (ice blue, slightly darker) instead of ink_violet.
- **major: Magic ice has no visible glow at night** (confirmed)  
  Crops of the same tile by day and at night look the same: the aurora ribbons do not brighten, and there is no halo or light. The shimmer emissive is night*0.25 of ice blue with no GardenNightLight, which is too weak to show against the light night.  
  Fix: Raise getWinterShimmer to about 1.2-1.6 at night and add a faint additive halo per patch. Keep one shared material. (`packages/game/src/entities/winterLighting.ts:35`)
- **minor: Autumn and Halloween roles in aurora** (single review)  
  Aurora uses aster_violet (autumn flowers) and ghost_lilac (Halloween ghost sheet). The saturated purple pills are fully visible by day, so the tile is not 'special at night'.  
  Fix: Add winter aurora turquoise/violet roles to SEASONAL_ROLES; keep day colour subtle. (`assets/scripts/winter_blocks.py:29`)
- **minor: Aurora ribbons read as hovering stacked discs** (single review)  
  At the game camera the three flat diagonal ribbons (0.018 thick, coplanar with the surface) foreshorten into a stack of white, lilac and violet pancakes that seem to float above the ice. In the lake garden one sits under the penguin like a plinth.  
  Fix: Inlay the aurora as one soft gradient band in the ice top's vertex colours, not separate ribbons, in the winter_blocks.py magic-ice branch.
- **minor: Aurora uses autumn and Halloween roles** (second check)  
  The Aurora bands are aster_violet (autumn) and ghost_lilac (Halloween); audit 7.31 flags both. Any fix should take winter roles, plus a turquoise that does not exist yet (extend the role table).  
  Fix: Add a winter aurora turquoise/violet role pair in party_style.py SEASONAL_ROLES and use it at winter_blocks.py:29. (`winter_blocks.py:29-36`)

## WinterHollowTree

Verdict: **fix**. Reads as: snowy hollow stump with a porthole and a stub branch.

- **major: Hollow reads as porthole with blue glass** (confirmed)  
  Interior is ink_violet (indigo) inside two perfect tori, so the hollow looks like a ship porthole or birdhouse entrance; ink_violet is reserved for facial features.  
  Fix: Interior in a dark warm trunk/bed_soil shade; replace tori with one irregular rolled lip (loft with noise), taller oval. (`assets/scripts/winter_blocks.py:228-230`)
- **major: Perch is a short stub, not broad** (confirmed)  
  Perch reaches ~0.2 past the bark and ends in a 0.07 sawn disc; the perched owl sits pressed against the trunk over the roots.  
  Fix: Longer near-horizontal branch (to x 0.44, r 0.09) with a flat top; update winterHollowTreeAnchors.landing. (`assets/scripts/winter_blocks.py:231-244`)
- **minor: Roots are faceted pointed claws** (partly confirmed; first rated major)  
  Roots use stem() with 8 sides, 4 rows and flat caps: visible facets, 40 sharp edges, pointed tips reading as fins or claws on the cover and at zoom 96.  
  Fix: Make roots 12+ sides, 6 rows, end radius >=0.06 ending in the ground, or one flared loft skirt. (`assets/scripts/winter_blocks.py:198-211`)  
  Second check: Faceting and pointed tips are real (clay cell 1; audit 7.32 Root has 40 sharp edges, largest 72 deg). On the covers and catalogue-key #27 they read as root flares, not claws, so this is close-up only.
- **minor: Bark grain modelled as thin hex straps** (single review)  
  Eight 6-sided Grain stems (r 0.012-0.035, sharp 60-degree edges) stand off the trunk and read as hanging cords close up.  
  Fix: Drop Grain stems; rely on trunk fluting and the shared bark texture. (`assets/scripts/winter_blocks.py:212-226`)
- **minor: Moss is three balls** (single review)  
  Moss is three small spheres in a row that read as a green caterpillar.  
  Fix: One flattened elongated blob hugging the trunk. (`assets/scripts/winter_blocks.py:247-253`)
- **minor: Faceted rime drifts on crown** (single review)  
  C-BALL plus C-ALIAS: drifts are 80-triangle balls in rime_light ('white'), showing polygon outlines and a different white from the snow crown.  
  Fix: Paint drifts 'snow' and fold them into the Crown shape. (`assets/scripts/winter_blocks.py:254-259`)
- **minor: Bark grain ridges are hard six-sided strips** (second check)  
  The Grain stems use 6 sides. Audit 7.32's longest exposed sharp edges are all Grain, 60 deg x 0.43, and they show as flat vertical strips on every cover and in the clay. The guide says to paint small detail like grain.  
  Fix: Drop the Grain stems (winter_blocks.py:213-227) or raise them to 10+ sides with rounder radii; the trunk flutes already carry the bark.

## WinterFox

Verdict: **restyle**. Reads as: A fox: orange, pointed ears, pale tail tip (with horn-like ears and a carrot tail close up).

- **major: Tail is a kinked two-cone stick with a sawtooth colour seam** (confirmed)  
  The tail is two 8-segment cones that meet at one point on the same end sphere (17 coincident vertices each, measured on the GLB), bent 48 degrees and ending 0.36 to the animal's left. The orange/white border is a ragged sawtooth with orange slivers inside the tip in every rotation, still visible at zoom 100. It reads as a carrot or party hat, not a brush.  
  Fix: Replace winter.py:284-289 with kit.sliced_tail(collar="ring"): a full brush on one smooth curve trailing behind the body, widest past the middle, with a round tip and at least 12 segments round. (`assets/scripts/party_animals/winter.py:282-289`, `own`)
- **major: Ears are round horn cones with stuck-on magenta lobes** (confirmed)  
  Each ear is a round cone (0.161 x 0.161 x 0.306, 8 segments), so it reads as a horn, most of all in the curl. The lining is a separate egg, not part of the ear's face: its top stands 0.039 clear of the cone (measured on the GLB) and shows beside the ear from behind. In game it is magenta #e15aab, not inner-ear salmon #f59a92.  
  Fix: Build both ears with kit.cone_ear (flattened rounded triangle with an inset lining that follows the outline), lining #f59a92, wider at the base; drop the blossom_pink eggs at winter.py:221-227. (`assets/scripts/party_animals/winter.py:219-227`, `assets/scripts/party_style.py:182`, `own`)
- **major: Sheep-sized at scale 1.0 and drawn at two sizes** (confirmed)  
  At scale 1.0 the fox is 0.83 long and 0.67 tall: 1.59 times the dog's height and as tall as the sheep (0.664). poseWinterAnimal draws the circling fox at 0.68, but a fox with a walk route, a fox with animation off or reduced motion, and the cover are at 1.0, so one species appears at two sizes.  
  Fix: Pick one scale, about 0.68 (0.46 tall, dog-sized), and apply it in every path: set it where WinterAnimal.tsx:129 resets the actor to 1 and remove the special case at winterWildlife.ts:242. Glint stays 0.0216, above the floor. (`packages/game/src/entities/WinterAnimal.tsx:95`, `packages/game/src/entities/winterWildlife.ts:238-242`)
- **major: Three-lobed cream moustache instead of a fox snout** (confirmed)  
  The muzzle is three cream eggs: a ball in the middle and two cheek eggs reaching x 0.2135, past the skull's 0.209, so the cheeks break the head outline as tufts. From the front and on the cover it reads as a moustache. There is no tapering snout, the feature that separates a fox from a red panda or an orange cat.  
  Fix: Delete the cheek eggs (winter.py:174-182). Model one cream muzzle tapering forward to a short snout with a smaller nose (about 0.05 wide, now 0.082), and add the cream cheeks as a decal inside the head outline. (`assets/scripts/party_animals/winter.py:174-190`, `own`)
- **major: Tail tip uses the ground-frost role and nearly matches the snow** (confirmed)  
  The tip is rime_light, the role for frost on the ground. In game it measures #d6e2fd lit and #b3b8fb in shade against snow at #c7d0f6, so the brief's white tip is periwinkle and only a little lighter than the snow behind it at zoom 100, day and night. The face is cream, so the fox carries two unrelated whites.  
  Fix: Use the white-fur colours (#f2ddbe, shade #e8d4b5, roughness 0.8) for the tail tip, muzzle and chest so all three match; keep rime roles for frost and snow (winter.py:17, 287-289). (`assets/scripts/party_animals/winter.py:17`, `assets/scripts/party_style.py:175`)
- **major: Curl hides the face and white tip from one side; the tail cannot bend** (confirmed)  
  In the curl frame at camera rotation 0 the fox is an orange lump with one spike ear: no face and no white tip. From rotation 1 the pose reads, but the rigid kinked tail is only swung round and stretched 12%, and its tip passes through the muzzle. One heading was captured, so how often the blind side faces the player is not known.  
  Fix: Give the tail a second pivot (or a curled pose built into the rig) so it wraps round the body; tuck the head forward so nose and tip rest together at the front, visible from both sides (winterRig.ts:126-142). (`packages/game/src/entities/winterRig.ts:126-142`)
- **major: The same placed fox shrinks when there is no patrol** (confirmed)  
  A no-route fox is 0.68 scale and about 0.456 units tall. A route, fixed view or lift sends the same figurine to 1.0 and 0.670 tall. It changes size immediately when a path is removed or added. The fallback circuit is supported and its yaw follows the direction of travel.  
  Fix: Pick one placed fox size then validate both gaits and the curl at that size, including fixture, picker, fixed mode and drag transitions. (`packages/game/src/entities/WinterAnimal.tsx:129`, `packages/game/src/entities/WinterAnimal.tsx:157`, `packages/game/src/entities/winterWildlife.ts:240`)
- **minor: Bead eyes with a cream ball glint on the rim, no blush** (partly confirmed; first rated major)  
  Eyes are gloss beads standing 0.031 proud with a separate cream (#f2e4c6) ball glint in front. From the game camera the far eye's glint hangs over the eye's outline, the near one sits low and central, and the bead adds a second specular dot. There is no blush. The rabbit and cow have flat pad eyes with a white glint inside and pink cheeks.  
  Fix: Replace Visitor.eyes (winter.py:38-57) with kit.eye pads: glint #fff4dc inside the upper left, at least 0.02 at the runtime scale, and add kit.blush in #f59a92. The builder is shared by all eight winter animals. (`assets/scripts/party_animals/winter.py:38-57`)  
  Second check: The glint is cream, not #fff4dc, there is no blush, and in 3/4 views the far eye's glint sits on the rim (face sheet cell b, cover _1). The audit puts the glint box inside the eye at rest. At zoom 100 the eyes read cleanly, so this only shows close up.
- **minor: Triangles go to hidden parts, outlines are faceted, eye nodes hold 300** (single review)  
  4,216 triangles (target 3,800, cap 4,370). The nose, each ear lining, each paw and the 91%-buried chest egg take 192 each and the cheeks 384, while the ear cone, each leg and each tail half get 80 on 8 segments and show flat facets. Each eye node is 300 triangles, so the LOD (all 11 meshes tier 1 at zoom 100 and 75) decimates the glint.  
  Fix: Use kit.pivot_leg (10 segments) and at least 12 segments on ear and tail outlines; cut the nose, linings and paws to low resolution; keep each eye node under 60 triangles with kit.eye. (`assets/scripts/party_animals/winter.py:49-57`)
- **minor: Buried chest egg leaves ragged cream specks under the chin** (single review)  
  The cream chest is an egg 91% inside the torso with a near-coplanar overlap (0.0020). What surfaces is a ragged-edged patch between the front legs, plus loose cream specks under the cheek and at the top of the front leg. Visible close up and in the level views, not at zoom 100.  
  Fix: Replace the egg at winter.py:161-162 with a kit.decal bib on the chest in the same white as the muzzle. (`assets/scripts/party_animals/winter.py:161-162`)
- **minor: Built inside a shared woodland() with no kit parts and no checks** (single review)  
  The fox is a branch of woodland(), shared with the stoat and both deer, built from raw eggs and 8-segment capsules instead of the kit's eye, ear, leg and tail builders. finish() asserts only ground contact and footprint: no size, proportion, triangle, thickness or pose report runs. Coat roughness 0.62 is in neither band, and the nose is not gloss.  
  Fix: Move the fox to party_animals/fox.py modelled on cat.py: SCALE, BUDGET 3,800, kit builders, fur roughness 0.8, and a check() that runs the kit reports before export. (`assets/scripts/generate-winter.py:236-244`, `assets/scripts/party_animals/cat.py:201-210`, `assets/scripts/party_animals/kit.py:436-473`, `assets/scripts/party_animals/winter.py:59-106`)
- **minor: Fox is sheep-tall at 1.0 and has a second size in code** (single review)  
  At 1.0 the fox is 0.60 x 0.67 x 0.83: 1.59 times the dog's height (0.42) and as tall as the sheep. With no walk route it circles its tile at 0.68 (0.41 x 0.46 x 0.56), which matches the dog. Picking it up or giving it a route switches the size. The 0.68 state is in the code only; every captured fox frame records scale 1.  
  Fix: Choose one scale, about 0.8 (0.48 x 0.54 x 0.66), for all states; shrink the circle radius 0.135 at winterWildlife.ts:244-246 instead of the body; update height 0.68 at winterCollection/index.ts:257. (`packages/game/src/entities/WinterAnimal.tsx:157-177`, `packages/game/src/entities/winterWildlife.ts:240-248`)
- **minor: Fox tracks use the same print spacing for both scales** (single review)  
  The route emits a convincing trail across snow, but foot shape, 0.22 spacing and lateral offsets all stay in world units during the smaller fallback circuit. The sampler follows the actor centre and displacement, independent of which paw lands. Surface checks avoid invalid snow contacts.  
  Fix: Pass the selected scale to the paw stride/shape policy and only emit during supported stance. Preserve the existing snow receiver and discontinuity guards. (`GAME_ART.md:1479`, `packages/game/src/entities/WinterAnimal.tsx:182`, `packages/game/src/entities/WinterAnimal.tsx:222`, `packages/game/src/snow/snowTrackState.ts:35`, `packages/game/src/snow/snowTrackState.ts:61`)
- **minor: The brush intersects the muzzle during the curl** (single review)  
  The full curl makes a clear sleeping shape, but the brush reaches 0.012–0.030 model units into the head across sampled phases. The alternate-angle close-up shows the white tip crossing the muzzle. Both the head joint and the tail root stay attached.  
  Fix: Tune the tail yaw and roll or the head yaw to put the brush against the outside of the muzzle through the full curl. Keep the low stance. (`packages/game/src/entities/winterRig.ts:125`)

## WinterStoat

Verdict: **rebuild**. Reads as: A pale blue teddy bear or white mouse with a long dark-ended tail.

- **blocker: Does not read as a stoat: a pale blue teddy bear with a stick tail** (confirmed)  
  At zoom 100, far zoom 75 and on all four covers it reads as a bear cub or white mouse: a ball head wider than the body, round ears on top, a ball muzzle with a big nose, and a long thin tail that is half dark. Nothing says stoat: no long low body clear of the head, no small flat head, no short tail with a small black tip.  
  Fix: Rebuild as a stoat: long low bean, small flat head no wider than the body, short tapered muzzle, small low side ears, stub legs, short straight tail with a small dark tip. See the redesign in the model notes.
- **major: Coat is the snow's own colour and reads blue, not white** (confirmed)  
  The coat is rime_light, the role for frost on the ground. In game the body measures #d8e3fd on top and #c6d2fb on the side against snow at #c7d0f6: the same colour, so only shading, the eyes, ear pads and tail separate it from the snow, day and night. Beside the sheep's warm cream (line-up F4) it looks blue.  
  Fix: Use the white-fur colours (#f2ddbe, shade #e8d4b5, roughness 0.8) for the winter coat, and update the summer swap at winterWildlife.ts:212, which finds the coat by its rime_light vertex colour. (`assets/scripts/party_animals/winter.py:17`, `assets/scripts/party_style.py:175`)
- **major: Head is larger than the body** (confirmed)  
  Head to body volume is 1.22 (1.40 counting all closed islands) against 0.8 to 1.2 for a small critter, and the head is 1.37 times the body's width (0.326 against 0.238). The body is a tube 2.26 times longer than tall, which suits a stoat, but from the game camera the ball head covers it.  
  Fix: Cut the head to about 0.8 of the body's volume and no wider than the body; flatten it and blend it into the neck so head and body form one long bean (winter.py:148-173). (`assets/scripts/party_animals/winter.py:148-173`)
- **major: Fox-sized, so it cannot hide or pop out of anything** (confirmed)  
  At its only scale, 1.0, the stoat is 0.78 long and 0.49 tall: 94% of the fox's length, 1.5 times the rabbit's and 2.66 times the squirrel's. In the tuck frame its muzzle sinks into the end of the snow border while the whole body stays in the open, so it cannot pop out of a drift or hide behind a log.  
  Fix: Rebuild at its own size, about 0.40 long and 0.20 tall, rather than rescaling: at 0.5 the 0.0290 glint would fall to 0.0145, under the 0.02 floor.
- **major: Teddy ears with round magenta pads and a bear muzzle** (confirmed)  
  Ears are balls (0.116 x 0.13) on top of the head, each with a round magenta disc (0.07 x 0.082, #e35cae) standing 0.009 proud: sticker pads on teddy ears. The muzzle is a cream ball with a nose 0.082 wide, a quarter of the head's width, the same nose as the fox. Together they make the bear face.  
  Fix: Small half-round ears set low on the sides of the head with an inset lining in #f59a92 that follows the outline; a short tapered muzzle with a nose about 0.035 wide (winter.py:183-190, 228-235). (`assets/scripts/party_animals/winter.py:183-190`, `own`)
- **major: Tail is the fox's tail made thin: body-long, kinked sideways, half dark** (confirmed)  
  The tail is the fox's path with a thinner radius: 0.47 long, as long as the body, bent 48 degrees and ending 0.36 to the side, with the dark part 48% of its length and the same sawtooth seam. The dark is ink violet (#402978 in game), the role for small facial features. A stoat's tail is short with only the end dark.  
  Fix: Short straight tail, about a third of the body, built with kit.sliced_tail(collar="ring"); dark on the last third only, in slate #73708f or a dark fur role the owner approves (winter.py:282-289). (`assets/scripts/party_animals/winter.py:282-289`, `own`)
- **major: Summer coat is an all-over brown recolour that reads as a bear cub** (confirmed)  
  Outside winter the runtime recolours every rime_light vertex to caramel. The result is caramel all over with a cream muzzle and paws and the same violet half-tail: a brown bear cub on grass. A summer stoat is brown above with a cream throat and belly, which the model has no geometry or decal for.  
  Fix: Author the belly and throat as a decal that stays cream in both coats, and mark the coat for the swap by a named vertex colour or attribute rather than by matching rime_light (winterWildlife.ts:204-226). (`docs/winter-collection-2026.md:34`, `packages/game/src/entities/winterWildlife.ts:204-226`)
- **major: Stoat is as long as the goat** (confirmed)  
  The stoat is 0.58 x 0.49 x 0.78: one and a half times the length of the rabbit (0.51) and the cat (0.52), 0.94 of the fox and as long as the goat (0.80). A stoat is smaller than a rabbit. In the line-up it reads as a white fox cub or bear cub, not a small weasel.  
  Fix: Set a scale of about 0.6 (0.35 x 0.29 x 0.47), check eye glint and thin parts against the floors at that scale, update height 0.49 at winterCollection/index.ts:281 and regenerate images.
- **minor: Bead eyes with a cream rim glint, small for a critter, no blush** (partly confirmed; first rated major)  
  Same eye builder as the fox: gloss beads 0.031 proud with a separate cream (#f2e4c6) ball glint that hangs over the far eye's outline from the game camera, plus a second specular dot; no blush. Eyes are 34% of the head's height; the guide's critters drawn small, and the hedgehog at its own size, have eyes about half the head height.  
  Fix: Use kit.eye pads with a #fff4dc glint inside the upper left, 0.02 or more across; size the eyes near half the head height as on the hedgehog; add kit.blush in #f59a92. (`assets/scripts/party_animals/winter.py:38-57`)  
  Second check: The cream glint, the far-eye glint on the rim (face sheet cells b and c) and the missing blush are real. The 'about half the head height' rule covers only critters at scale 0.28 or less and the hedgehog, so it does not apply at the current size. All of this shows only close up.
- **minor: 3,864 triangles against a small-critter cap of 2,300** (partly confirmed; first rated major)  
  3,864 triangles. Read as a small critter (the guide names no winter animal) the cap is 2,300, so it is 1,564 over; the squirrel has 2,284 and the hedgehog 2,208. Each ear is 384 and each eye node 300, against 432 for the whole body. At zoom 100 and 75 the LOD still draws 2,908.  
  Fix: Budget 2,000 in the new module: eye nodes under 60 triangles, ears about 60 each, low-resolution nose and paws, and spend the saving on the body and tail outline. (`docs/winter-collection-2026.md:85`)  
  Second check: The count of 3,864 is right (audit s10). The 2,300 cap only holds if the stoat counts as a small critter, and the guide names no winter animal. At its current fox size it is under the 4,370 pet cap. The cap starts to apply once it is rebuilt as a critter, and the overage has no visible effect.
- **minor: The stoat is the fox with other numbers** (single review)  
  The stoat is the fox branch of woodland() with other numbers: same body length (ry 0.237), leg stations, head depth, nose and tail path, only narrower and lower. That is why it comes out fox-sized with a fox's build. No own module, no kit builders, no check(); coat roughness 0.62 is in neither band.  
  Fix: Write party_animals/stoat.py modelled on hedgehog.py (SCALE 1.0, BUDGET 2,000, palette through screen_to_albedo, kit builders, check() with the kit reports) and remove the stoat branches from woodland(). (`assets/scripts/generate-winter.py:236-244`, `assets/scripts/party_animals/hedgehog.py`, `assets/scripts/party_animals/winter.py:138-158`)
- **minor: The warm coat loses most model LOD** (confirmed; first rated major)  
  Nine non-eye meshes are cloned for every warm-season stoat. The radius is keyed to the original geometry, so the new body, head and tail bypass LOD. The eyes keep their originals. The coat correctly switches by scene date, including on snow, and the rig disposes all of its owned clones.  
  Fix: Cache a recoloured variant per source and inherit the source's LOD radius, or use explicit material/vertex-colour variants. Keep shared ownership and verify warm and winter topology at the same camera tier. (`packages/game/src/entities/WinterAnimal.tsx:76`, `packages/game/src/entities/winterRig.ts:199`, `packages/game/src/entities/winterRig.ts:33`, `packages/game/src/entities/winterWildlife.ts:204`, `packages/game/src/scene/modelLod/modelLod.ts:101`)
- **minor: Tuck pushes the head through the snow border** (second check)  
  In the tuck frame the stoat's muzzle and cheek pass into the snow border while its body and tail stay fully outside, so it reads as clipping, not hiding. This follows from its size and from where the tuck ends.  
  Fix: After rebuilding at critter size, end the tuck route behind the border's far side, or sink the whole body rather than only the head (the tuck target in winterWalk).

## WinterRoeDeer

Verdict: **fix**. Reads as: a fawn (or a deer-coloured puppy).

- **major: One ear always reads as a round bear ear** (confirmed)  
  Ear axis is 36.6 degrees above level (winter.py:237-250), the camera's elevation; from every game rotation the near ear is seen end-on as a blob while the far one stands up.  
  Fix: Raise both ears above 60 degrees with the lining turned forward, or lay them near level.
- **major: Flank spots are raised beads; an adult roe deer has none** (confirmed)  
  Six cream balls (648 tris, 0.05 across) stand proud of the body like rivets. Spots make it a fawn, against 'cute, not baby-ish' and the brief (srna).  
  Fix: Remove winter.py:270-278; use a pale throat/rump decal instead.
- **major: Head wider than the body on a long-faced species (bobble-head)** (second check)  
  Head/body width 1.17 (audit 8) on both deer. The guide says long-faced animals keep the head narrower than the body or they turn into bobble-heads. Together with the short muzzle this gives the puppy/teddy read. From behind (cover rot2/rot3) the head hides the shoulders. Applies equally to WinterReindeer.  
  Fix: Narrow the skull (half 0.201 in woodland()) below the 0.172 body half-width and lengthen the muzzle forward instead. (`GAME_ART.md:1451-1454`)
- **minor: Puppy muzzle** (confirmed)  
  Short cream bulb with a large ink nose reads as a puppy or teddy; shared with fox and stoat.  
  Fix: Longer tapered muzzle, smaller nose button.
- **minor: Post legs with visible facets and shoe hooves** (partly confirmed)  
  8-sided capsules show flat sides at zoom 400; legs are 22.5% of height (guide 10-15%); hooves are flattened conker-brown blobs, not the hoof role.  
  Fix: kit pivot_leg + pivot_foot_rings(HOOF_RINGS).  
  Second check: True: 8-sided leg facets show at zoom 400 and hooves use conker (#c4683a), rust-red shoes unlike the family's mauve hooves. Misapplied: the 10-15% leg share is the farm-animal row; long legs are a deer's species cue (the horse is already at 18%).
- **minor: Over the triangle cap; neck column and body facets show** (confirmed)  
  4,624 triangles against the 4,370 cap; flank and neck show flat-shaded patches in close-up.  
  Fix: Drop the bead spots (648) and cut eye nodes to under 60 each.
- **minor: The neck overlap falls short in idle and alert** (single review)  
  Resting insertion is 0.0443 and the shallowest sampled idle insertion is 0.0398 model units. The alert sample reaches as little as 0.0410. No sampled frame detaches the head and the gait remains planted. The goat's named exception relies on its own neck and does not apply here.  
  Fix: Add overlap at the head/neck junction while keeping the pivot and outward silhouette, then test idle, alert and bound. (`packages/game/src/entities/winterRig.ts:143`, `packages/game/src/entities/winterRig.ts:98`)
- **minor: Rump is a cotton-ball tail, not a roe's white rump patch** (second check)  
  The cream tail egg (0.069 x 0.07 x 0.092, winter.py:291) stands off the rump as a ball, which reads as a rabbit tail from the back rotations. A roe deer shows a flat white heart-shaped rump patch with almost no tail.  
  Fix: Replace the ball with a cream rump decal wrapping over the haunch top, keep only a tiny tail nub. (`winter.py:291`)

## WinterReindeer

Verdict: **restyle**. Reads as: a small Christmas reindeer.

- **major: Same mesh as the roe deer** (confirmed)  
  Body, neck, head, muzzle, ears, legs, hooves and tail are identical geometry; only coat role, antlers, collar and bell differ. Side by side the two read as one animal in two colours.  
  Fix: Own build: stockier barrel, shorter thicker legs, big hooves, pale neck ruff and muzzle, larger size.
- **major: Reindeer is smaller than the goat** (partly confirmed)  
  At 0.68 x 1.07 x 0.75 the reindeer is 0.40 of the cow's length and 0.37 of the horse's, shorter than the goat (0.80) and the sheep (1.13). Without antlers it is the roe deer's size. In the market garden it stands no bigger than the WinterLogReindeer ornament (1.03) beside a gift box. A sleigh animal should sit between goat and cow.  
  Fix: Give WinterReindeer a scale of about 1.3 (0.88 x 1.39 x 0.98) where WinterAnimal.tsx:129 sets 1, update height 1.08 at winterCollection/index.ts:293 and regenerate cover and top-down images.  
  Second check: The title is overstated: at 1.07 tall the reindeer is taller than the goat (0.73) because of its antlers, and only shorter in length (0.747 against 0.802). What is true: it is goat-sized, 0.40 of the cow's length, and no bigger than the roe deer in the line-up.
- **major: Reindeer is the roe deer model with antlers and a collar** (confirmed)  
  Reindeer and roe deer have the same head (0.402 x 0.360 x 0.316) and body (0.344 x 0.372 x 0.474); the reindeer adds antlers, a collar with a bell and a darker coat. The covers show the same pose at the same width (223 px), and the top-down thumbnails differ only in shade. Two catalogue entries read as one animal in two colours.  
  Fix: In the reindeer's Blender source give it its own build: deeper chest, thicker neck with a pale ruff, longer muzzle, wider antlers and broad hooves, so the outline differs from the roe deer even without antlers.
- **minor: Antlers are thin twigs in a wood colour** (partly confirmed; first rated major)  
  Six rods 0.06 across with stepped joints at the forks and 7 coplanar overlaps; coloured nut_caramel like timber, not the horn role.  
  Fix: One swept chunky antler per side with two rounded tines, horn role.  
  Second check: True: small forked rods (0.04-0.078 across) with visible steps at the forks and 7 coplanar overlaps, more roe buck than reindeer. Overstated: they are above the 0.03 floor, read clearly as antlers at zoom 100 and 75, and the horn rule/role is written for horns, not antlers.
- **minor: Smaller than the goat** (partly confirmed; first rated major)  
  0.68 x 1.07 x 0.75 with antlers, same body as the roe deer (0.88 tall).  
  Fix: Draw about 1.3x once it has its own body.  
  Second check: Not smaller than the goat: 1.071 tall vs 0.733 (1.46x) and 1.43x wider, only 7% shorter in length, and visibly bigger in the z200 line-up. The 2026-12-03 size rule covers redesigned existing animals, not new species. True part: it is the roe deer's size, 0.83 of the cow's height.
- **minor: Same ear, muzzle, leg and budget defects as the roe deer** (confirmed)  
  ROE-1, ROE-3, ROE-4 apply; 4,968 triangles against the 4,370 cap; bell is a faceted disc.  
  Fix: Fix with the roe deer.
- **minor: The reindeer shares the shallow neck joint** (single review)  
  The head reaches 0.0443 into the body at rest and 0.0398 in the sampled idle. The gift bow improves overlap as the head tips, while some bow samples are still below 0.05. No sampled frame opens a visible gap.  
  Fix: Fill the overlap at the existing head joint and check the collar, bell, ears and antlers during the bow. (`packages/game/src/entities/winterRig.ts:149`, `packages/game/src/entities/winterRig.ts:98`)
- **minor: Antler beams grow out of the ears** (second check)  
  The antler root and beam (winter.py:252-260) pass through the top edge of each ear, so antler and ear read as one tangle. The antlers are on the Head node and the ears on Ear nodes that twitch up to 0.25 rad (winterRig.ts:120-123), so the ear moves through the antler. I saw the overlap at rest; the twitch frames are not in the evidence.  
  Fix: Root the antlers on the crown between the ears (x about 0.06-0.08, further back) and sweep them back and up clear of the ear arc. (`winter.py:237-269`, `winterRig.ts:120-123`)

## WinterRobin

Verdict: **fix**. Reads as: a pink-faced chick or duckling.

- **major: Reads as a pink-faced chick, not a robin** (partly confirmed; first rated blocker)  
  carrot_orange renders #fd8a88, and it covers eye patches, breast, beak and feet (30% of the surface): one salmon mass. No orange, no pale belly, no dark beak.  
  Fix: Fix C-CARROT, then one continuous orange face-and-breast bib decal, cream belly below it.  
  Second check: The salmon mass is real: face patch, breast, beak and feet all share carrot_orange and render #fd8a88. But it is overstated as a blocker. From the game camera (lineup crop, closeup rot0) it reads as a small round brown bird with a red front, which is the usual Christmas-robin read. Fixing the colour role and adding a pale belly decal fixes most of it.
- **major: Beak is a long cone the colour of the face** (confirmed)  
  Reads as a nose. Tip 0.03 across at 1.0, 0.02 at the 0.66 perch scale.  
  Fix: Short stout dark beak (kit beak, shorter by half).
- **major: Feet are flippers half the body long** (confirmed)  
  Each foot is an 0.19-long flat egg; in profile the feet are as long as the tail.  
  Fix: Small dark feet under the body.
- **major: Robin on its own tile is the size of the chicken** (confirmed)  
  On its own tile the robin is drawn at 1.0: 0.39 tall and 0.55 long, the height of the chicken (0.39), longer than the rabbit (0.51) and 1.96 times the existing small bird (0.20). On a perch it is 0.66 (0.26 tall), which fits the feeder and the holly pot. At 0.66 its eye glint is 0.017, under the 0.02 floor.  
  Fix: Use 0.66 in every state (COL-1), set height 0.26 at winterCollection/index.ts:263, and enlarge the glint to at least 0.03 model units so it clears 0.02 at 0.66.
- **major: One clipped colour ties face, bib, beak and feet together** (single review)  
  `ORANGE` makes the species patch and hard parts the same coral colour. The red breast can stay red-orange after separating it from the beak and feet. The colour merge is visible even in the far panel.  
  Fix: Use distinct reachable plumage and beak/foot roles in the robin design. Shape the bib as a single flush marking. (`assets/scripts/party_animals/winter.py:23,264-400`)
- **minor: Over the small-bird cap and glint under the floor when perched** (confirmed; first rated major)  
  3,088 triangles against 2,300; glint 0.0172 at 0.66 scale.  
  Fix: Rebuild on birdsmall.py's kit.
- **minor: Robin text conflicts with the bird feeder's text** (single review)  
  The robin's description says it 'rado slijeće na hranilicu', and the code does perch robins on the BirdFeeder. The feeder's own description says 'ne privlači niti stvara ptice'. The robin text also says 'narančastih prsa' while the bib shows salmon pink (COL-4).  
  Fix: Reword the BirdFeeder fullDescription (packages/js/src/birdFeeder/index.ts:8) to allow winter visitors before the robin ships, and fix the orange per COL-4. (`packages/game/src/entities/winterWildlife.ts:33`, `packages/js/src/birdFeeder/index.ts:8`, `packages/js/src/winterCollection/index.ts:264`)
- **minor: The holly landing does not fit both feet** (single review)  
  On the exported holly, the left sole reaches 0.028 below the first surface while the right sole is already clear. The same probe found both feet within 0.0035 of the feeder rim and within 0.0101 on both solo fence types, which suggests the holly needs a local anchor adjustment.  
  Fix: Move or yaw the holly anchor to match two nearby support points with both toes. Keep the feeder and verify all rotations with the correct rendered support meshes. (`packages/game/src/entities/winterFlight.ts:128`, `packages/game/src/entities/winterWildlife.ts:33`)
- **minor: The nod falls just short of minimum head overlap** (single review)  
  The head reaches 0.0492 into the body at rest and as little as 0.0479 during the sampled idle nod. The join remains closed. Flight wings and tail also retain overlap in the sampled poses.  
  Fix: Fill the joint behind the existing pivot, then rerun the head pitch, tilt and short-hop samples. (`packages/game/src/entities/winterRig.ts:190`, `packages/game/src/entities/winterRig.ts:98`)
- **minor: Glint ball hangs over the eye rim and sits low in the pupil** (second check)  
  The glint is a cream ball standing 0.028 in front of the eye (winter.py:50-57). In the three-quarter game view the near eye's glint sits on the left rim, half outside the ink. Seen straight on from the game elevation it sits low-centre in the pupil, not upper left. The guide says 'fully inside the eye ... no glint pixel may touch anything but the eye' (GAME_ART.md 1573-1587). The audit's 'glint box inside eye box: yes' is measured front-on in model space and misses this.  
  Fix: Use the kit eye's flush glint, placed with smaller glint_raise/glint_side as the other critter modules do.
- **minor: Tail is a long, level paddle as long as the body** (second check)  
  The tail egg sticks straight back, flat and level (0.135 deep half-length). In both back rotations and the top-down picker images, the robin is a brown bun with a paddle, like a beaver tail. A robin's tail is short and cocked up.  
  Fix: A shorter tail, tilted up 20-30 deg, as a kit sliced_tail or a small fan.

## WinterWoodpecker

Verdict: **restyle**. Reads as: a purple penguin in a red beret.

- **blocker: Reads as a second penguin in a beret** (confirmed)  
  Ink-violet body (64.5%), cream front and eye plates, red disc lying on the head. No pied back, white shoulder patches, white cheeks or red under-tail. On a trunk the player sees its back: plain violet.  
  Fix: Rebuild: slate back with two large white shoulder decals, white cheek, red nape and under-tail decals, stiff tail.
- **major: Wing spots are six raised snowballs** (confirmed)  
  Three rime_light balls per wing (648 tris), 0.05 across, 0.027 at the 0.54 scale.  
  Fix: White bar decals on the wing.
- **major: Woodpecker at 1.0 is taller than the cat, dog and rabbit** (confirmed)  
  At 1.0 (at night, or with no trunk to perch on) the woodpecker is 0.42 x 0.56 x 0.66: 2.77 times the height of the existing small bird and taller than the cat (0.41), dog (0.42) and rabbit (0.47). At its perch scale 0.54 it is 0.30 tall, but then seven parts fall under the 0.03 thickness floor and the glint is 0.0155, under 0.02.  
  Fix: Use 0.54 in every state (COL-1), set height 0.30 at winterCollection/index.ts:287, and in the source thicken beak, feet and wing bars and enlarge the glint so they pass at 0.54.
- **minor: Needle beak** (partly confirmed; first rated major)  
  0.19 long and 0.054 thick at the base, 0.029 at the 0.54 scale; ink violet like the body.  
  Fix: Short stout chisel beak in a horn/grey role.  
  Second check: Two things are true. The tip is 0.03 across at 1.0 and about 0.016 at the 0.54 climbing scale, under the 0.03 rule. And an ink-violet beak breaks the 'small facial features only' rule at line 481. But a long straight beak (0.19 against a 0.27 head) is a correct woodpecker cue and one of the few it has. Thicken it and give it a horn/grey role rather than cutting it short.
- **minor: 70% over the triangle cap; glint under the floor** (partly confirmed; first rated major)  
  3,928 against 2,300; glint 0.0155 at 0.54.  
  Fix: Rebuild on the small-bird kit.  
  Second check: It is 3,928 triangles. That is over 2,300 only if the small-bird class applies. As a placed block at scale 1.0 it is 0.557 tall, about chicken size, and under the 4,370 bird cap, so the class is a judgement call. 1,248 of the triangles are the eye nodes and wing balls that other findings already remove. The glint is 0.0155 at 0.54, under 0.02. None of this is visible to a player.
- **minor: Wing-spot thickness falls below the floor at climb scale** (single review)  
  The spots are 0.0273 at 0.54, with about 0.0281 across by the kit method. Tier 2 cuts the 324 spot triangles per wing down to 58. They remain legible on the high-quality full-size far capture, which does not show that reduced moving tier.  
  Fix: Size or integrate the wing markings into the wing surface for the chosen runtime scale and verify the far tier. Remove excess triangles from the spots in the same pass. (`packages/game/src/entities/winterFlight.ts:128`)
- **minor: Glint ball hangs over the eye rim** (second check)  
  The same stand-off glint as the robin. In the rotation-0 view both glints sit on the left rims of the eyes and break the eye outline. In face A they sit low-centre.  
  Fix: The kit eye with a flush glint.
- Refuted on second check: The pecking stroke buries the beak in the normal tree. The normal Tree uses a local perch of (0, 0.19, 0.219) plus support height, with a 0.026-unit climb taper and 0.54 actor scale. The exported tip sits 0.303 units forward of the head pivot, and the beak spans about 0.176 authored units (0.095 at perch scale). Using the frame's YXZ order in place of the earlier probe's XYZ order, a 100 Hz sweep at all four turns put the tip up to 0.063 units clear when retracted and at most 0.0066 units inside at impact, so the player should see short taps with the beak emerging between strikes.

## WinterOwl

Verdict: **fix**. Reads as: an owl.

- **major: Ear tufts are bare cones that read as horns** (confirmed)  
  Two cones (r 0.074 to 0.016) tilted outward; from three-quarter views one stands up and one sticks sideways. Tip is 0.032 across at 1.0 and 0.018 at the 0.55 perch scale.  
  Fix: winter.py bird() owl limb(): replace with short rounded feather tufts merged into the head outline, or drop them (a tawny owl has none).
- **major: Eye discs stand off the head and show from behind** (confirmed)  
  Cream disc + gold ring + pupil are stacked plates in front of the head; from the back two rotations show gold rims poking past the head like earmuffs. Disc outline is visibly polygonal.  
  Fix: Make the facial disc a decal/pad sunk into the head (one heart-shaped disc), eyes domed on it.
- **major: Owl by day is as tall as the fox and taller than the fence** (confirmed)  
  By day the owl has no perch and sits on its tile at 1.0: 0.56 x 0.67 x 0.75, as tall as the fox, the penguin and the sheep (0.66), taller than the Fence (0.55) and half the hollow tree it belongs to. At night on the branch it is 0.55 (0.37 tall) and fits. At 0.55 its iris ring is 0.015 to 0.018, under the 0.03 floor.  
  Fix: Use 0.55 in every state (COL-1), set height 0.37 at winterCollection/index.ts:269, thicken the iris ring to at least 0.055 model units and regenerate images. (`packages/game/src/entities/winterWildlife.ts:118`)
- **minor: Gold iris is an even ring that thins to 0.015-0.018 at perch scale** (single review)  
  Ring shows 0.032 above/below and 0.027 at the sides at 1.0; at 0.55 that is 0.018/0.015.  
  Fix: Raise the pupil so the gold shows as a crescent below, sized for 0.55.
- **minor: Beak and feet show salmon pink / red** (single review)  
  Both use carrot_orange (C-CARROT), which renders #fd8a88; the feet are flat red ovals.  
  Fix: Fix the role; use a horn/ochre beak and muted feet.
- **minor: Chest flecks are four raised ovals** (single review)  
  Four nut_caramel eggs (108 tris each, 0.032 thick, 0.018 at 0.55) read as two bow ties/buttons.  
  Fix: Two or three bold chevron decals, or none.
- **minor: Paddle tail and slab wings** (single review)  
  Tail is a wide flat paddle behind the body (beaver-like from the back); wings are thick faceted slabs.  
  Fix: Shorter fan tail tucked under; kit wing_panel.
- **minor: The visitor-scale iris is short of the crescent floor** (single review)  
  The gold ring extends about 0.0178 units below the pupil at 0.55 scale versus the 0.03 crescent. It is still recognisable on the supplied large branch and full-scale far panels. At closure the projected gold remains broad in the geometric probe.  
  Fix: Raise the ink pupil within the open iris to expose the lower crescent. Test the chosen perch scale, its blink and tier 2 together. (`packages/game/src/entities/winterFlight.ts:128`)

## WinterPenguin

Verdict: **fix**. Reads as: a penguin in a red scarf.

- **major: Body is ink violet: a bright purple penguin** (confirmed)  
  ink_violet covers 60% of the surface and renders vivid violet-blue; pupils vanish against it without the cream patch.  
  Fix: winter.py bird() coat for penguin: use the slate fur role at roughness 0.8.
- **major: Belly slide pose buries the face** (confirmed)  
  In the slide frame the head is rotated so both eye patches press into the ice at the leading edge; the player sees the back of the head. Runtime pose, not the model.  
  Fix: penguinSlide.ts: counter-rotate the Head joint so the face looks forward/up while sliding.
- **minor: White front is small and half covered** (single review)  
  Belly bib is a narrow patch and the scarf end hangs down its middle; from rotation 0 only two slivers of cream show.  
  Fix: Widen the bib to most of the front; hang the scarf end to one side.
- **minor: Eye patches are stand-off plates, glint is a centred ball** (single review)  
  Polygonal cream plates in front of the head, visible past the head from behind; glint is a cream ball in the middle of the pupil that sticks out in profile.  
  Fix: Use kit eye() with decal cheek patches.
- **minor: Beak and feet salmon/red instead of orange** (single review)  
  carrot_orange (C-CARROT).  
  Fix: Fix the role at the source.
- **minor: Lifting the base of raised ice leaves the run valid** (confirmed; first rated major)  
  The route excludes a lifted ice top or immediate home support but accepts a raised segment whose lower base is being picked up. A three-cell raised run still returned length 2 when the middle base was passed as lifted, and correctly stopped when the same cell's ice was passed. This is measured in the planner before the stack edit commits.  
  Fix: Reject any candidate or home column containing a lifted supporting block. Cover mid-run loss of the base, middle ice and home backing, including a snow-bank return. (`packages/game/src/entities/penguinSlide.ts:19`, `packages/game/src/entities/penguinSlide.ts:34`, `packages/game/src/entities/winterWalk.ts:87`, `packages/game/src/entities/winterWildlife.ts:122`)
- **minor: The beak reaches the ice before the belly** (single review)  
  At full pitch the sampled beak is 0.003 above the ice, each foot is 0.013 above and the lowest point of the body mesh is 0.042 above. The close sheet reads as a successful dive but shows the nose pitched down. The code holds the head fixed relative to a 70-degree root pitch.  
  Fix: Counter-pitch the head, then derive full-slide root lift from breast clearance. Keep the lower end of the dive grounded and rerun bounds and collision tests at both ends. (`packages/game/src/entities/penguinSlide.ts:77`, `packages/game/src/entities/winterRig.ts:180`)
- **minor: Back-swept wings cross over the scarf at the back** (second check)  
  The penguin's wings are yawed back (winter.py:335, -0.35 rad) and a wing slab lies over the scarf ring behind the body. In both back rotations the back reads as a lumpy violet cape, not a smooth penguin back.  
  Fix: Keep the flippers at the sides (kit wing_panel), clear of the scarf.

## Whole collection

- **blocker: Winter animals leave their sun shadow on the home tile when they walk** (confirmed)  
  createWinterRig sets castShadow true on every mesh; the other animal actors (cow, dog, cat, rabbit, horse, squirrel and more) call configureActorMeshShadows (castShadow false) and rely on the grounding shadow. The sun shadow map redraws on demand, so a fox- or stoat-shaped shadow stays on the home tile while the animal is 0.93 to 2.0 tiles away. Seen in the review fixture, which uses the game's Environment unchanged; the full game was not run.  
  Fix: In createWinterRig (winterRig.ts:29) stop setting castShadow and call configureActorMeshShadows on the rig, as Cats.tsx and Rabbit.tsx do; keep useActorGroundingShadow for the contact shadow. (`packages/game/src/entities/animals/actorMeshShadows.ts:15`, `packages/game/src/entities/winterRig.ts:29`, `packages/game/src/scene/ShadowMapController.tsx:100-101`)
- **blocker: Directional shadows stay behind moving animals** (single review)  
  The fox shadow stays at home after the fox moves 0.93 and 2.00 tiles, and the stoat leaves the same ghost silhouette. The contact blobs follow. Every winter joint casts into the event-refreshed directional map. GameScene uses that same Environment and actor motion changes none of its refresh keys, so a later unrelated refresh can relocate the ghost.  
  Fix: Use configureActorMeshShadows for winter rigs and report its true caster count. Keep the moving grounding blob. Add a fixed-sun GameScene regression that observes both shadow paths over a patrol. (`packages/game/src/GameScene.tsx:919`, `packages/game/src/entities/animals/actorMeshShadows.ts:15`, `packages/game/src/entities/winterRig.ts:29`, `packages/game/src/scene/Environment.tsx:917`, `packages/game/src/scene/ShadowMapController.tsx:171`)
- **major: All four birds come from one template** (confirmed)  
  bird() (winter.py:294-406) gives robin, owl, woodpecker and penguin the same egg body, stand-off eye plates, flat feet and slab wings; only sizes and roles change. Feet are carrot_orange on all four.  
  Fix: One module per species on kit.py with its checks. (`assets/scripts/party_animals/winter.py:294-406`)
- **major: Sawn timber uses the bark role (darkwood aliases to trunk)** (confirmed)  
  `darkwood` aliases to `trunk`, the bark role. It covers 38% of FrituleStall, 40% of LicitarStand, 15% of CocoaTable and 7% of Postbox. In game it samples dusty rose-brown (#b26c54 stall ledge, #bc7458 licitar beam, #b26c54 postbox foot) beside OutletDisplayTable's plank top #d78343 and legs #7d4024: a fourth timber tone that matches neither, and on the licitar rack it sits against golden posts.  
  Fix: generate-winter.py:73: map `darkwood` to `timber_dark`; name `timber_deep` directly for feet and skirting (winter_market.py:226, 250, 282, 363). Keep `trunk` for bark. Regenerate and re-shoot the covers. (`assets/scripts/generate-winter.py:73`)
- **major: Ice, snow and painted props share one satin response** (single review)  
  The export discards role roughness, so wet ice (0.15), matte snow (0.80) and rime (0.85) all become 0.55. The lake, ice bricks and swan read as blue solid pieces with broad highlights at normal zoom. Ice gloss matters most on large exposed faces. Small fixtures and night shots offer weaker evidence for isolated roughness differences.  
  Fix: Create shared role materials in Model.part/save and start with large wet and matte surfaces. Preserve one material per named mesh and existing runtime-owned overrides. (`GAME_ART.md:481-489,553-570`, `assets/scripts/generate-winter.py:88-99,177-183`)
- **major: The shared inverse clips orange into coral** (single review)  
  At gain 3.2, NeutralToneMapping's highlight shoulder approaches 1 asymptotically and adds a neutral pedestal. The independent per-channel correction clamps red to 1 and blue to 0, so it cannot attain #ff8a1c. Linear (1, 0.0131, 0) maps to #fd8a88 in the guide's formula. The game captures show the coral shift on the mandarins, hare carrot, shrub and robin.  
  Fix: Centralize a hue-preserving reachable target and round-trip tolerance in party_style. Start with the existing #f28a2a prop target or Snowman's #965320 albedo. Give robin bib, beak, feet, citrus and berries their own intended role. (`assets/scripts/party_animals/winter.py:16-23`, `assets/scripts/party_style.py:61-93,119`, `assets/scripts/winter_decorations.py:136,442`, `assets/scripts/winter_market.py:343`)
- **major: Generic colour aliases hide distinct materials** (single review)  
  `darkwood` and `brown` resolve to bark even on sawn sled braces, ski supports, cold-frame corners, wheelbarrow rails, gate posts and market framing. `white` resolves to light ground rime on snow sculpture, painted skates, icing, paper and ribbon. True `snow` calls retain snow. `wood` correctly uses light timber where it is trim, and needs default or deep timber on primary planks and supports.  
  Fix: Remove hue aliases in favor of explicit role names. Use timber_dark on structural planks, timber_deep on supports, snow on snow, a tinted white paint/ceramic role on boots and trim, and cream on paper. (`GAME_ART.md:481-489,495-518`, `assets/scripts/generate-winter.py:62-74,88-99`)
- **major: Animal body colours borrow unrelated prop roles** (single review)  
  Ink violet covers Penguin and Woodpecker plumage and the stoat tail tip. Rime-light colours winter stoat, fox tail and woodpecker wing spots. Cream colors every glint plus coat markings and deer ears. Blossom colours fox/stoat ear linings. Robin/owl/reindeer use bark, roe deer uses nut caramel, fox uses canopy orange, and hooves/paws use conker. Owl iris and reindeer antler use holiday gold and nut caramel respectively.  
  Fix: Use animal kit glint, ink, fur, inner-ear, horn and hoof roles. Define purposeful species plumage, bib and tail-tip roles. Change summer/winter stoat recolouring together because winterAnimalGeometry matches the rime albedo numerically. (`GAME_ART.md:481,1713-1748`, `assets/scripts/party_animals/winter.py:16-23,38-57,138-190,198-415`)
- **major: The shared rod helper makes stepped rims** (single review)  
  The prepared Blender 5.3 probe reproduces only 0°, 90° and 180° cap-related faces from the omitted profile. With profile 0.5 it gets 22°/67° faces. Large table and candle rims visibly stair-step, and the audit traces widespread concave creases and tilted shading to this call. Radius or tip at/below 0.012 bypasses the bevel entirely.  
  Fix: Set profile=0.5 and clamp_overlap explicitly in Model.rod. Better for very short caps: author a radial profile with explicit tangent rings, omit buried caps where safe, and size segments for the finished silhouette. (`assets/scripts/generate-winter.py:116-146`, `assets/scripts/party_style.py:716-726`)
- **major: The track surface and bank are overlapping open construction** (single review)  
  Straight and curve comprise two unrounded boxes and a separately generated open surface with unwelded perimeter strips. Audit finds 32 and 24 post-weld boundary edges, respectively, and wall normals off by over 45°. Dark seams show on the exposed banks at 100–150. Current groove endpoints visually line up, and square tile joints are deliberate.  
  Fix: Generate shared-vertex surface and skirts as one closed tile, with hard shading at tile boundary and no overlapping bank plane. Share straight, curve and ramp profiles while retaining their exact end cross-sections. (`assets/scripts/generate-winter.py:96-99,219`, `assets/scripts/winter_blocks.py:46-107`)
- **major: The winter animal path bypasses the common build checks** (single review)  
  The generator creates eight rigs from two templates in winter.py, including mesh/material creation outside `rebuild_all`. It asserts floor and fit and prints triangles, but runs no size, proportion, thickness, clip/procedural or contract diff. `party-animals.py` imports by lowercase asset name, validates rebuilt meshes and calls module.check. BirdSmall shows the expected size, triangle, thickness, glint and pose reports.  
  Fix: Add per-species modules and register the winter rigs with the runner's from-scratch or existing-rig path. Keep small shared geometry helpers. Run reports at each settled runtime scale and diff against the committed rig, including material/node names and child transforms. (`GAME_ART.md:1283-1295,1824-1846`, `assets/scripts/generate-winter.py:232-244`, `assets/scripts/party-animals.py:65-100`, `assets/scripts/party_animals/birdsmall.py:240-268,304-375`, `assets/scripts/party_animals/winter.py:59-106,138,294,409-415`)
- **major: Eye glints share LOD-heavy nodes and two birds miss the size floor** (single review)  
  Each glint's complete egg takes 108 triangles, each ink egg 192, and the owl adds 192 for its iris. Each 300/492-triangle node can be simplified. At settled flight/perch scale, Robin glints measure 0.0175 and Woodpecker 0.0158 across, under 0.02. Captures retain some visible glint at zoom 75 and do not establish measured LOD loss.  
  Fix: Use a tucked kit.pad of about 27 triangles as an EyeL/EyeR child so blink deformation is inherited. Size across at settled runtime scale. Keep glints on the eye's upper-left and verify blink, close/far tiers and actual added draw cost. (`assets/scripts/party_animals/birdsmall.py:100-109,206-222,308-327`, `assets/scripts/party_animals/winter.py:38-57`, `packages/game/src/entities/winterFlight.ts:128`, `packages/game/src/scene/modelLodTopology.ts:10,115`)
- **major: Shared eggs substitute for decals and face pads** (single review)  
  Eyes and face patches sit on complete intersecting ellipsoids. The owl's gold, ink and cream stack projects far from the head, and RoeDeer spots and Woodpecker wing spots stand proud instead of travelling flush with the surface. No explicit blush builder exists. Species cheek markings can satisfy the guide's exception when designed as such.  
  Fix: Use kit.Surface, pad, decal and band_decal with tucked rims and underlying normals. Author cheek/blush per species and place fins/feather markings under their joint. Keep a custom eye only when species anatomy and camera checks warrant it. (`GAME_ART.md:1573-1597,1676-1709`, `assets/scripts/party_animals/kit.py:630,925`, `assets/scripts/party_animals/winter.py:38-57,118-135,174-190,270-281,307-369`)
- **major: Five winter animals exceed their assumed authored cap** (single review)  
  Robin 3,088 (+788), Stoat 3,864 (+1,564) and Woodpecker 3,928 (+1,628) exceed the small cap of 2,300. RoeDeer 4,624 (+254) and Reindeer 4,968 (+598) exceed 4,370. Even with active LOD, the zoom-100 capture draws 2,532/2,908/2,978 on the small three and retains full counts on both deer. BirdSmall uses 2,154 tris and 56,100 bytes.  
  Fix: Make each species declare its approved cap. Reduce hidden leg caps, underlying full eggs and glint islands first. Preserve the silhouette error bound, check runtime scales and validate 75/100/500 using the real LOD path. (`GAME_ART.md:1750-1767`, `assets/scripts/party_animals/winter.py:49-57,109-115,138-173,294-364`)
- **major: The green asset suite accepts the malformed ramp** (single review)  
  The tests pin catalogue rows, zero price, one lazy asset, 12-hex hash URL, expected Mesh names, COLOR_0, more than two vertices, selected nonzero animal pivots, rounded groove sentinel coordinates and grounded maximum bounds. They permit collapsed triangles, open faces, undersize, extra nodes and arbitrary material factors. All 67 documented winter cases passed with the ramp's 12 degenerate faces present.  
  Fix: Add GLB checks for degenerate and non-manifold visible surfaces, exact track joins and rest rig contracts. Keep role, finish, thickness, glint and triangle-cap checks at the builder/export level with a per-model intentional-exception list. (`docs/winter-collection-2026.md:97,102`, `packages/game/src/data/winterCollectionAssets.unit.ts:16-27,29-91,93-140`, `packages/game/src/entities/avatar/winterIce.unit.ts:287`)
- **major: A departed placed bird can still take a click** (confirmed; first rated blocker)  
  In the departure cooldown the placed bird is hidden at home, but its meshes retain raycast. The event group recursively intersects children and Three ignores the parent visibility flag for those hits. The geometry probe reproduced hits under a hidden actor, so the absent bird can take interactions from the visible surface behind it.  
  Fix: Gate placed model raycasts on the actor's current visibility and positive scale. Test that the empty home tile picks the underlying block during cooldown and that visible birds are pickable again on arrival. (`packages/game/src/entities/EntityFactory.tsx:156`, `packages/game/src/entities/WinterAnimal.tsx:126`, `packages/game/src/entities/winterFlight.ts:172`, `packages/game/src/entities/winterRig.ts:30`)
- **major: Placed birds change size when their route becomes unavailable** (confirmed)  
  A full-size placed robin, owl or woodpecker becomes 0.66, 0.55 or 0.54 while visiting a perch. Loss of a safe route, a support lift or reduced motion returns the placed animal to its 1.0 home transform in one sample. The separate arrival/departure scale applies once a perch is selected.  
  Fix: Choose one rest/roam size per placed species. If visitors are intentionally smaller than placeables, keep that distinction in the actor setup and recalibrate perch/eye anchors against the chosen sizes. (`packages/game/src/entities/WinterAnimal.tsx:126`, `packages/game/src/entities/WinterAnimal.tsx:266`, `packages/game/src/entities/winterFlight.ts:128`, `packages/game/src/entities/winterFlight.ts:212`)
- **major: Five animals exceed the guide's rendered caps at normal zoom** (single review)  
  At zoom 100 High the roe deer draws 4,624 and the reindeer 4,968 against 4,370. Robin, woodpecker and stoat draw 2,532, 2,978 and 2,908 against 2,300 if classed as small birds and a small critter. I treated owl and penguin as chicken-class birds. The report records all budget class assumptions.  
  Fix: Remove triangles from hidden and interior surfaces and lower dense accents first. Recheck authored caps, zoom 100 High and far silhouettes against the agreed classes for the five animals. (`GAME_ART.md:1752`)
- **major: Large eye meshes put the glint through simplification** (single review)  
  Glint-bearing eyes contain 300 triangles, or 492 on the owl, against the under-60 rule. High zoom 75 frames still read, and tier 1 retains 97–98% of fox and penguin glint surface. Tier 2 trims about 25–27% from both, and 33% from the owl. Robin and woodpecker glints measure only 0.0175 and 0.0158 across at their perched scales.  
  Fix: Keep each glint in a cheap child mesh under the same eye pivot. Size glints against their full perched scales, then check projected coverage at tier 1 and tier 2. (`packages/game/src/scene/modelLodTopology.ts:115`)
- **major: The block editor anchors running animals to their home cell** (partly confirmed)  
  The tap/drop spring works on the normal block path. A tap on an off-home animal uses its old home pivot, and pickup calculates the pointer anchor relative to that cell before the rig snaps home. A fox two tiles out or a perched bird can jump away from the grab point. The priority-1 pickup outline also skips ordinary hover pop.  
  Fix: Freeze the animated transform at interaction start and hand the actual rendered origin to the pickup and bounce spring. Add hover pop around the stable rendered footing and retain the standard double-click rotation and reduced-motion behavior. (`packages/game/src/controls/PickableGroup.tsx:1385`, `packages/game/src/entities/EntityFactory.tsx:85`, `packages/game/src/entities/WinterAnimal.tsx:127`, `packages/game/src/entities/WinterAnimal.tsx:94`, `packages/game/src/entities/helpers/HoverOutline.tsx:940`)  
  Second check: Press-and-hold stores the hit offset from the home tile, starts the pickup at home, and disables the live route once the hold activates, so an off-home actor can snap back by several tiles. A tap also uses a home-based pivot and keeps route state and mount identity, producing a sideways drift during squash and stretch, measured as 0.18 units at peak squash for a fox three tiles from home.
- **major: Birds and the fox are drawn at two sizes** (confirmed)  
  Robin and woodpecker get perches only by day, the owl only at night. On a perch they are drawn at 0.66, 0.54 and 0.55; without one (and with reduced motion, fixed time, preview or when lifted) they sit on their tile at 1.0. Every placed bird therefore changes size at dusk and dawn. The fox is 0.68 when circling its tile and 1.0 on a route; no capture shows the 0.68 state.  
  Fix: Add one scale per winter species beside farmAnimals/farmAnimalModelScales.ts (robin 0.66, owl 0.55, woodpecker 0.54, fox about 0.8), apply it at WinterAnimal.tsx:129, delete the overrides at winterWildlife.ts:242 and winterFlight.ts:128, then regenerate covers. (`packages/game/src/entities/WinterAnimal.tsx:129`, `packages/game/src/entities/winterFlight.ts:128`, `packages/game/src/entities/winterWildlife.ts:118`, `packages/game/src/entities/winterWildlife.ts:238-242`)
- **major: HUD thumbnails for winter items are top-down, the rest isometric** (confirmed)  
  The HUD tray shows winter items with the top-down image and all other items with the isometric cover. At 56 px robin, owl, roe deer and reindeer are four faceless brown ovals; cliff equals plain snow; postbox, fir, hollow tree, log reindeer and skates are unreadable; sled track and slope are one picture turned 90 degrees. The square thumbnail has no object-contain, so non-square files (snow border 352 x 122) will stretch; not run.  
  Fix: Serve the isometric covers to the HUD: copy apps/www/public/assets/blocks/Winter*.webp into apps/garden/public/assets/blocks and add the winter names to localBlockImageNames in packages/ui/src/BlockImage/blockImageUrl.ts, then drop getPickerImageUrl's winter branch. (`apps/garden/tests/items-hud.spec.tsx:2253-2256`, `packages/game/src/hud/ItemsHud.tsx:127-135`, `packages/game/src/hud/ItemsHud.tsx:1552-1559`)
- **major: Four quadrupeds share one body, so real size order is lost** (partly confirmed)  
  Fox, stoat, roe deer and reindeer share one body: body length 0.474 and head depth 0.316 on all four, total length 0.83, 0.78, 0.75 and 0.75. In the line-up they stand as one size of animal in four colours. The stoat is as long as the goat (0.80) and the reindeer is the shortest of the four. The order reindeer, roe deer, fox, stoat is not there.  
  Fix: Set per-species scales (reindeer about 1.3, roe deer 1.0, fox about 0.8, stoat about 0.6) as in COL-1, then give the reindeer and the stoat their own body length in the Blender source.  
  Second check: Audit s8 confirms body length 0.474 and head depth 0.316 on the fox, stoat, roe deer and reindeer, and the line-up shows four animals of nearly one size. But the quoted 'horse > cow > goat' order is a farm-animal rule and says nothing about winter species. The finding overlaps STOAT-4 and REINDEER-1/2.
- **major: Carrot orange shows as salmon pink across the set** (confirmed)  
  Every carrot_orange face is stored at linear (1.0, 0.013, 0) and shows as salmon #fd8a88, not the role's #ff8a1c. It is pink on the snow hare's nose, seven of ten mandarins, half the shrub berries, the robin's bib, and the beaks and feet of robin, owl, woodpecker and penguin. The existing Snowman avoids this with #965320. Three descriptions say orange or carrot.  
  Fix: Store the reachable orange from Snowman.tsx:11 (#965320, shown #ef8429) for the carrot_orange role in the winter build script, re-export the affected models and regenerate their cover and top-down images. (`packages/game/src/entities/Snowman.tsx:9-11`)
- **major: Ink violet used as a body colour** (confirmed)  
  Ink violet is the body colour of the woodpecker (65% of its area), the penguin (60%) and the side walls of WinterMagicIce (49%). They are the darkest masses in the catalogue. On covers and in the line-up, woodpecker and penguin read as two purple birds of one kind, and 'Veliki djetlić' is a black, white and red bird.  
  Fix: Give the two bodies lighter body roles (a blue-grey for the penguin; a dark neutral with white bars for the woodpecker), keep ink violet for eyes only, and lighten the MagicIce walls to the LakeIce blue.
- **major: Animal cast shadow stays on its home tile while it walks** (confirmed)  
  In all three moving frames, a fox- or stoat-shaped sun shadow stays on the home tile, and the moving animal has only a faint contact blob. createWinterRig sets castShadow on every mesh, but the static shadow map is redrawn only when the geometry key changes. Existing animals do not cast into it. This was seen in the fixture only.  
  Fix: In createWinterRig, set castShadow=false (keep receiveShadow) and rely on useActorGroundingShadow, as Cow, cats and farmAnimals do. (`packages/game/src/entities/winterRig.ts:29`)
- **major: Lying snow is invisible on winter props next to existing props** (confirmed)  
  In the same frame, fence posts and the gift box wear white caps while the gate, postbox, table, stall, mandarins, sled and cocoa table stay bare. Lamps get even less snow (0.012/0.3), and lake and magic ice take none. Winter pieces look unchanged by snowfall (C-SNOW).  
  Fix: Raise winterSnow (WinterCollection.tsx:19) and the lamp snow (WinterLight.tsx:151) to the preset existing props use, and give the ice tops a light dusting. (`packages/game/src/entities/WinterCollection.tsx:19`, `packages/game/src/entities/WinterLight.tsx:151`)
- **minor: No blush or species cheek marking; glint cream and centred** (partly confirmed)  
  None of the eight has a blush or cheek mark. Glints are cream #f2e4c6, sit near the eye centre (offset -0.01/+0.02) and are 108-triangle balls in 300-triangle eye nodes.  
  Fix: Use kit.eye and kit.blush.  
  Second check: True: no blush or cheek marking, glint is cream #f2e4c6 not #fff4dc, and each eye node holds 300 triangles (over 60, so the model LOD can thin the glint). Refuted: the glint is not centred; it sits 0.115 of the eye width out and 0.165 of its height up (winter.py:54), the same as the guide's cow values, inside the eye and on one world side.
- **minor: Diagonal stripes on flat cover tops** (single review)  
  Lake ice, magic ice and ice brick covers and pickers show fine diagonal stripes across flat top faces, likely shadow acne in the cover render. Existing Block_Snow_Falling.webp has none. Not seen in game captures.  
  Fix: Raise shadow bias / normal bias in the winter cover render pass and re-render covers.
- **minor: rod() ends are square steps and round parts have 10 or 16 sides** (single review)  
  `rod()` bevels its end caps without `profile`, so each end is a step, not a round-over, and it uses 10 sides up to radius 0.12 and 16 above. On these five it shows on the cocoa table top (COC-1, major there), pot, mugs, plate, basket and paper cones; the audit lists them among parts with exposed 90-degree edges and concave creases (spot check 6).  
  Fix: generate-winter.py:138: pass `profile=0.5` with 3 segments. Line 127: choose sides by radius, for example 12 below 0.06, 20 up to 0.2, 32 above. Regenerate and recheck triangle counts. (`assets/scripts/generate-winter.py:127`, `assets/scripts/generate-winter.py:138-144`)
- **minor: One satin material for enamel, glaze, fruit, paper and wicker** (single review)  
  Every part shares `Material.Winter.Collection` at roughness 0.55; the role roughness returned at generate-winter.py:89 is discarded. The visible cost is small: at zoom 200 the enamel pot and mugs, the glazed licitar hearts and the mandarins carry no highlight and look like painted wood. Guide values: enamel and ornaments 0.35, fruit 0.4, paper, linen and wicker 0.8. Not noticeable at zoom 100.  
  Fix: In `Model.save` (generate-winter.py:177-183) split faces into up to three materials by the role's roughness band (gloss 0.35, satin 0.55, matte 0.8), keeping the vertex colours. Check the extra draws against the prop draw budget first. (`assets/scripts/generate-winter.py:179`, `assets/scripts/generate-winter.py:89`)
- **minor: No visible lying snow on the props at 4 cm** (single review)  
  `winterSnow` is `{ maxThickness: 0.018, coverageMultiplier: 0.35 }`. At 4 cm, coverage is 0.133 x 0.35 = 0.047: about a 27% dusting on a 0.018 shell, opaque only from about 26 cm. Sampled cocoa table top #ec9e49 by day and #e89c48 in snow; awning cream #f2e2d9 and #f0e0db. GiftBox_RedWhite beside them gets an opaque cap; OutletDisplayTable stays bare, so existing props vary.  
  Fix: WinterCollection.tsx:19: raise the preset for flat-topped props toward the gift box's (about maxThickness 0.06, coverageMultiplier 1.5); keep the thin shell on the Postbox, which models its own cap. Re-shoot the market snow scene. (`packages/game/src/entities/WinterCollection.tsx:19`, `packages/game/src/snow/snowPresets.ts:145-150`)
- **minor: Gloss, fabric and face profiles lose their roughness** (single review)  
  At 0.55 props flatten holiday red/gold and enamel (0.35), steel (0.30), iron (0.40), fruit/produce (apple 0.30, carrot/pumpkin 0.40, nut 0.45), terracotta (0.40) and conker (0.35). Fabric/cream/hay (0.80), ghost lilac (0.75) and bed soil (0.85) become shinier. Ink 0.50 drifts slightly. Coat 0.62 replaces fur/ear 0.80 and nose 0.35. Eye ink keeps 0.35.  
  Fix: Give cloth versus enamel/fruit priority where their silhouettes are large. Keep existing eye gloss and use the kit's separate glossy nose material where visible. Validate by comparing matched day and night renders. (`assets/scripts/party_animals/winter.py:59-84,190`)
- **minor: Dedicated timber and painted natural surfaces have no source path** (single review)  
  All 35 prop and terrain GLBs lack UVs and textures. Sawn roles bypass the solid-slot timber map. Mixed vertex palettes are supported when their timber values match, as on BirdFeeder. Large exposed HollowTree bark and cliff rock can take shared textures. Snowman and GiftBox separate finishes in JSX. PineAdvent separates its ornament and lamp materials.  
  Fix: Use mapped timber slots for solid planks and canonical timber values in mixed satin meshes. Add directional shared bark, wood or stone UVs only on large empty surfaces. Keep foliage, enamel, fruit, and animals flat. (`assets/scripts/generate-winter.py:80-99,177-183`, `assets/scripts/party-pass-nature.py:86-105,607-628`, `assets/scripts/party_style.py:486-514`, `assets/timber-materials.json:1-152`, `docs/bird-feeder-2026.md:7`)
- **minor: Material separation needs a named-mesh and draw-call contract** (single review)  
  GLTFLoader exposes multi-material nodes as Groups. StaticProp passes one Mesh's geometry and material. Added children disappear unless declared. Each extra rendered mesh adds a main draw and may add a shadow or snow draw. Separate geometry also changes LOD selection. Small groups below 60 triangles stay authored. Simplification targets 55% and 24% where feasible.  
  Fix: Coalesce disconnected faces by role within each existing static or animated partition. Register named additions in runtime and manifest. Budget one extra visible finish first on key props. Compare main/shadow/snow draws and silhouette/glint LOD at 75, 100 and 500. (`GAME_ART.md:1321-1331`, `packages/game/src/entities/StaticProp.tsx:12-16,53-69`, `packages/game/src/entities/helpers/WeatheredEntityPart.tsx:46-66`, `packages/game/src/scene/modelLodGeometries.ts:40-48`, `packages/game/src/scene/modelLodTopology.ts:10,115,156-159`)
- **minor: The clipping also affects shared water and petal roles** (single review)  
  Recomputed base and seasonal tables: water #35b4ff → #88b4fd, petal light #ffd31c → #fdd388, shade #ffb300 → #fdb388. Light rime misses by one blue step. A read-only GLB scan found exact stored water triples in Bucket and WateringCan and petal-light triples in Goat and FarmerAvatar. Sunflower stores different petal values; Snowman supplies a reachable carrot albedo in JSX.  
  Fix: Record reachable substitutes for affected base roles, add a base-role round-trip test, then audit consumers before any shared colour migration. Use the existing water and flower targets where their authored materials already work. (`assets/scripts/party-pass-props.py:103-114`, `assets/scripts/party_style.py:83-93,117-121,172-175`, `packages/game/src/entities/Snowman.tsx:9-12,65-73`, `packages/game/src/scene/seasonalRoles.unit.ts:68-106`)
- **minor: Props also use role colours by hue alone** (single review)  
  Lake base is enamel, magic ice base is facial ink, and tracks, steps and ice bricks use steel. Rime shades track snowpack, bubbles, swan wings and skate cuffs. Paint, fruit and textile uses also drift: enamel sled cloth and wheat ribbon, pumpkin citrus/berries/fritule, apple holly berries, and textile pail interior. Several normal-zoom pieces remain recognizable, so prioritize dominant surfaces.  
  Fix: Start with an ice shade and frost-on-ice roles, material-correct fabric variants, and one citrus palette. Keep intentionally shared hue only with a documented surface and roughness. Check dominant colour by rotation before retouching tiny accents. (`assets/scripts/winter_blocks.py:10-45,46-90,108-165,212-245`, `assets/scripts/winter_decorations.py:110-148,235-270,418-448`, `assets/scripts/winter_market.py:93-114,194-213,313-347`)
- **minor: Fixed torus tessellation costs 320 triangles per ring** (single review)  
  Model.ring and animal collar both wrap 20×8 quads, so they have no inherent open seam. The visible lines are polygonal tangents and intersections of separate pieces, including the stepped tableware and stacked scarf bands. Tiny cups get the same topology as the wide wreath. Evaluate seam and silhouette from camera views before changing segment counts.  
  Fix: Share a closed sweep with independently configurable radial and tube resolution. Fuse the scarf bands or put colour bands on one continuous sweep. Build close-fitting mug rims into the vessel wall. (`assets/scripts/generate-winter.py:148-166`, `assets/scripts/party_animals/winter.py:118-135`, `assets/scripts/winter_decorations.py:142-143`, `assets/scripts/winter_market.py:280,289-302,324-332`)
- **minor: The bevel clamp does not check the finished thickness** (single review)  
  Model.box defaults to 0.025 and clamps to 46% of the smallest dimension, then add_box clamps overlap. That avoids a collapsed bevel but cannot create thickness. Thin trim remains thin and large sawn parts use small-part bevels. Zero-radius ice/track/cliff boxes receive smooth weighted normals across sharp sides, tilting flat-wall lighting.  
  Fix: Require effective thickness and bevel before save. Use shared bevel classes for trim, structure and large masses. Paint flat markings onto the parent surface, and keep crisp split normals at intentional tile join faces. (`assets/scripts/generate-winter.py:96-106`, `assets/scripts/party_style.py:567-579,716-726,783-792`, `assets/scripts/winter_blocks.py:20,50-51,153`)
- **minor: The four-point frond creates sharp side creases** (single review)  
  Both HollyPot and Wheelbarrow use one four-point diamond profile whose two edge normals share a 150°–160° corner. The audit measures 36% and 38% of leaf area shaded over 45° away from the face. The default images retain the leafy subjects, so the visible shading correction needs a close-up check.  
  Fix: Use a softened lenticular cross-section with a bevel or two support vertices at each edge. Keep chunky leaf outlines and verify back and side views. (`assets/scripts/winter_decorations.py:42-63,286-305,508-527`)
- **minor: The safety fit is dormant in the checked-in collection** (single review)  
  An in-memory pre-save probe and all 35 prop/terrain GLB accessors give matching maximum horizontal extents. Every model used scale 1.000000. Snowballs is nearest the cutoff at 0.444760, followed by HollowTree at 0.443059. Eleven names bypass the cap: the eight terrain pieces, both snow borders and the wheelbarrow.  
  Fix: Replace implicit scaling with a per-asset footprint/span assertion and an explicit recorded resize when necessary. Validate post-fit thickness and bevel radii. Scaling would multiply all authored dimensions, support height, bevels and floors by the same factor. (`assets/scripts/generate-winter.py:168-176,232-263`, `packages/js/src/winterCollection/index.ts:6-14,22-41`)
- **minor: The shared open beak root needs attachment checks in moving poses** (single review)  
  Beak meshes in the four bird-like rigs have eight open edges at the base, matching the kit's documented open-buried construction. That is a permitted optimization if the base stays covered. Woodpecker already has very little buried area in the rest audit, so rely on close-up and pose checks before changing its profile.  
  Fix: Keep the root open where overlap fully hides it. Add a check of root depth and visible tip thickness at active scale through climb, peck and slide poses. (`assets/scripts/party_animals/kit.py:983-1002`, `assets/scripts/party_animals/winter.py:399-406`, `packages/game/src/entities/winterRig.ts:169-187`)
- **minor: The fox and stoat tails have intersecting colour masses at the bend** (single review)  
  Both low woodland species use two overlapping capsules at the same fork, one for each colour. The join shows angular orange or white wedges on the fox and dark/white wedges on the stoat across rotations and coats. The fox audit measures same-facing overlap. Captures demonstrate the jagged seam, while stills alone cannot establish flicker.  
  Fix: Sweep one tapered tail through the bend and assign the tip colour at a shared ring under the existing Tail node. Keep the rig transforms and check the fox curl, stoat tuck and both coats. (`assets/scripts/party_animals/winter.py:114-115,282-289`)
- **minor: The heaviest props exceed peers by geometry more than draw count** (single review)  
  Winter props' median is 3,092 tris versus 2,080 for existing non-block props. CocoaTable takes 3,920 tris/96,716 B against GardenTeaTable 2,944/78,664 B; BerryShrub 3,620/91,392 B versus AutumnShrub 2,996/60,260 B. Wheelbarrow 3,788/95,208 B is below HarvestWheelbarrow 4,824/104,908 B. SnowSteps 648/17,108 B versus BlockStoneStairs 144/7,764 B matters when tiled.  
  Fix: Compare each expensive asset with an appropriate peer. Put material grain and decorative marks on surfaces. Focus on full-detail meshes at default zoom and repeated terrain first, with current cost as the baseline. (`docs/winter-collection-2026.md:42-88`)
- **minor: Closed decorative primitives spend triangles inside other surfaces** (single review)  
  The AdventWreath has four 80-triangle fully enclosed berries, 9.2% of its file. CocoaTable spends 640 triangles on two small rim tori and 480 on tiny chips. Ice bubbles are 90–92% buried by sampled surface area. Rods use 116 or 188 triangles including both stepped caps, and a capped ribbon cylinder adds buried faces three times on Wheat.  
  Fix: Move or remove buried berries, cap rods only where exposed, and build one contoured vessel plus a simple fill. Use low-profile supported markings for chips and ice bubbles and explicitly budget the parts that supply silhouette. (`assets/scripts/generate-winter.py:116-166`, `assets/scripts/winter_blocks.py:20-45`, `assets/scripts/winter_market.py:100-130,141-155,289-321`)
- **minor: The palette tests never test winter timber or base-role clipping** (single review)  
  Timber tests pin named profiles or the mixed palettes of four named existing props and their cache versions. The current map has zero winter entries. Seasonal tests compare Python's seasonal target table and runtime declared albedo within tolerance. No base-role gamut coverage catches carrot orange, and no winter face assignment or finish is asserted.  
  Fix: Register dedicated winter timber slots and verify role use in mixed geometry. Add reachable base targets to round-trip coverage, then assert named geometry-role and roughness contracts for key materials. (`assets/scripts/party_style.py:83-93,117-121`, `assets/timber-materials.json:1-151`, `packages/game/src/data/timberAssetPalette.unit.ts:117-159,162-225`, `packages/game/src/data/winterCollectionAssets.unit.ts:76-91`, `packages/game/src/scene/seasonalRoles.unit.ts:24-39,68-110`)
- **minor: The review guide needs to describe what the evidence covers** (single review)  
  The docs' bounds and named-part claims describe tolerances and required names rather than exact asset contracts. Its motion check covers ActorGroundingShadows, while the provided wide fixture shows fox and stoat directional silhouettes left on their home tiles. This limits the shadow evidence. The reported model totals and preview inventory agree with the files.  
  Fix: State which bounds and named parts are asserted. Describe the motion check as a grounding-shadow check, distinguish the LOD-off captures from game-renderer evidence, and record the directional-shadow fixture issue pending full-game reproduction. (`docs/winter-collection-2026.md:42,97,102-108`, `packages/game/src/data/winterCollectionAssets.unit.ts:76-91,126-139`, `packages/game/src/scene/Environment.tsx:972-980`, `packages/game/tests/WinterGardenFixture.tsx:88-119`)
- **minor: Saved sources and the installed executable differ in Blender minor version** (single review)  
  The 43 compressed blend headers are v0501 and all GLBs report Blender I/O v5.1.19. The version file is 5.1. The installed executable is 5.3.0. The export wrappers trust BLENDER_BINARY or use their platform defaults. The recorded byte match of an isolated export does not establish a fresh Python-to-GLB rebuild.  
  Fix: Record and use the exact Blender 5.1 executable/add-on pair in a scoped export command. Rebuild source and GLB twice in isolation, record hashes plus structural diffs, and explicitly refresh types, versions, covers and manifests. (`assets/export-game-assets.py:69-100`, `docs/winter-collection-2026.md:90-104`)
- **minor: Placed patrols can walk through each other** (confirmed; first rated blocker)  
  Placed patrols exclude other animals' stored home cells but do not reserve shared travel cells or yield to current occupants. Two foxes at opposite ends of a seven-cell snow strip both occupy the centre at 4.076 seconds with the same launch time. The precomputed lane exclusion protects the dawn visitor only.  
  Fix: Use the shared fauna occupancy or coordinated route reservations for placed patrols. Exercise opposing starts with both simultaneous and staggered launches. (`packages/game/src/entities/WinterAnimal.tsx:157`, `packages/game/src/entities/winterWalk.ts:145`, `packages/game/src/entities/winterWalk.ts:278`, `packages/game/src/entities/winterWalk.ts:68`)
- **minor: All eight skip the idle breath** (confirmed; first rated major)  
  The winter rig resets the body and animates the blink, head and joints without a torso breath. The generic placement wrapper cannot fill the gap because the winter animals are absent from its idle-breathing registry. Rabbit uses the shared animation amplitude and a distinct phase for each home tile.  
  Fix: Reuse the shared idle breathing profile and per-actor phase on the resting rig. Keep planted joints and perch contact inside the measured limits, and reset the breath for reduced motion and fixed-time captures. (`packages/game/src/entities/helpers/PlacementDropAnimation.tsx:95`, `packages/game/src/entities/rabbits/Rabbit.tsx:347`, `packages/game/src/entities/rabbits/Rabbit.tsx:496`, `packages/game/src/entities/winterRig.ts:67`, `packages/game/src/scene/idleBreathing.ts:101`)
- **minor: Bright glints remain at full blink** (single review)  
  Flattening only eye Y preserves thickness toward the camera. Two front-three-quarter geometric projections found 16–50% of open glint area still visible at scale 0.06, and 35–37% of the owl's open iris area. The code applies that same closure to the sleeping fox. The affected geometry is verified, while lit closure is uncaptured.  
  Fix: Shrink or hide the glint independently through closure and sink the iris/pupil shape toward the head until it reads as a lid. Sample closure at the game elevation. (`GAME_ART.md:1343`, `assets/scripts/party_animals/winter.py:38`, `packages/game/src/entities/winterRig.ts:92`)
- **minor: Grounding shade ignores scale and fade** (single review)  
  Fox and stoat share half-length/half-width 0.299/0.181, deer and reindeer 0.391/0.233, birds 0.20/0.14 and penguin 0.212/0.15. The system never receives the fox's 0.68 scale or the deer visitor's 0–1 envelope. A tiny deer retains the same opacity and dimensions until hidden. Active perch/flight birds disable the blob.  
  Fix: Pass an actor-scale multiplier to the grounding resolver and fade opacity with visitor visibility. Calibrate half sizes at scale one and preserve the penguin's pitch offset. (`packages/game/src/entities/WinterAnimal.tsx:157`, `packages/game/src/entities/WinterAnimal.tsx:192`, `packages/game/src/entities/WinterAnimal.tsx:42`, `packages/game/src/entities/animals/actorGroundingShadowRegistry.ts:104`, `packages/game/src/entities/animals/actorGroundingShadowRegistry.ts:306`)
- **minor: Winter animals read as a second family beside the farm animals** (single review)  
  The winter animals share one face: cream muzzle patch, large close-set eyes, the same head on fox, stoat, roe deer and reindeer, magenta ear linings on fox and stoat, and saturated coats. Existing farm animals have their own head shapes and pastel coats, so side by side they look like two toy lines. Owl and reindeer coats use the bark role; the perched owl is brown on a brown trunk.  
  Fix: Keep the family look but vary the head per species (longer muzzle for the deer, pointed for the fox), use the soft pink ear lining of the existing animals, and move the owl's coat off the bark role.
- **minor: One roughness for snow, ice, ceramic, metal and wood** (single review)  
  Every prop, tile and border uses one material at roughness 0.55, so snow, ice, glazed ceramic, metal and timber share one finish. The guide gives each role its own (snow 0.8, ice blue 0.15, holiday red and gold 0.35). On covers the ice swan, ice lantern and ice bricks read as blue plastic; part of that may be the saturated blue, not the finish.  
  Fix: Split Material.Winter.Collection by role roughness in the build script (at least snow 0.8, ice 0.15, glossy red and gold 0.35, default 0.55), re-export and regenerate images.
- **minor: Sawn wood is painted in the bark role, not the golden plank** (single review)  
  The set's wood is the bark role trunk (13.1% of all area, 20 models: sled braces, ski rack feet, cold-frame back, wheelbarrow rails, gate posts and rails, stall pillars, stand beams, table foot) plus timber_light. The golden default plank appears on one trim (0.1%). Beside existing timber the winter wood is darker and redder, clearest on the gate posts next to the Fence.  
  Fix: In the build script remap sawn parts (posts, rails, braces, feet, pillars) from trunk to timber_dark and keep trunk for bark only (hollow tree, stump, shrub stems, log reindeer body).
- **minor: One blanket hitbox for every item** (single review)  
  preview() gives every non-tile item a 0.9 x 0.9 hitbox. The avatar collides with the hitbox minus 0.12 and picking uses the same box. Measured footprints: ice lantern 0.56 x 0.61, fir 0.65, postbox 0.66 x 0.64, licitar stand 0.84 x 0.43, snow fort 0.88 x 0.49. Existing sandbox entries are set per model (Stool 0.66, lanterns 0.44 to 0.52). Read from code; the effect in play was not run.  
  Fix: Pass the measured width and depth per model into preview() (rounded up by 0.02 to 0.05), as the existing entries do, and keep 0.9 only for models that fill the tile. (`packages/game/src/entities/avatar/gardenAvatarMovement.ts:742-779`, `packages/game/src/localSandboxBlockData.ts:664-678`, `packages/game/src/utils/blockHitbox.ts:45-57`, `packages/js/src/winterCollection/index.ts:24`, `packages/js/src/winterCollection/index.ts:37-38`)
- **minor: Short and full descriptions are the same sentence; mixed voice** (single review)  
  shortDescription and fullDescription are the same single sentence for all 43; existing entries carry a longer full text. Voice is mixed: most describe the object, while LakeIce, Penguin, RoeDeer and Owl give play instructions. Heights match the models within 0.01 on all 43, and no name or label collides with an existing entity; 'fenjer', 'stube' and 'staza' follow existing wording. Croatian judged by me, not a native review.  
  Fix: Add a fullDescription parameter to preview() and write two or three sentences per item before public release; keep the short line descriptive and move play hints into the full text. (`packages/js/src/birdFeeder/index.ts:8`, `packages/js/src/winterCollection/index.ts:204`, `packages/js/src/winterCollection/index.ts:30-31`)
- **minor: Grey outline round ice and ground track tiles in snow weather** (partly confirmed; first rated major)  
  Under snow, a thin grey line traces the lake ice, the magic ice and the ground track tiles. The day and night frames do not show it. The likely cause is ground snow depth lifting the snow top above the unsnowed 0.4 winter tiles, which exposes a shaded step face. The cause is not confirmed.  
  Fix: Give the WinterTerrain and track tops the same weather snow depth as the ground (WinterTerrain.tsx:139, track StaticProp), or skirt the step at their edges.  
  Second check: A thin grey step line shows in snow only, along the far lake edges and the ground track tiles (my crops lsnow.png, tsnow.png). A pond sitting slightly below the snow bank is plausible. On the track it is the TRACK-3 seam. The cause is unproven.
- **minor: Small white pieces drop out on the 390 px phone view** (single review)  
  On low quality at zoom 46, the snow border becomes a faint tube, the stoat a 20 px white blob, the snowdrops about 10 px, and the stepping stones blue dashes. The cliff icicles turn to noise. Coloured props, the lantern and animals with accents still read.  
  Fix: Fix SLW-7 first. Give white pieces a darker base or contact shadow and one accent colour.
- **minor: Cover faceting rated major on two models, minor on two others** (second check)  
  COC-1 and BALLS-1 are rated major for polygon outlines on the covers. SKATES-1 and HARE-4 are rated minor for the same C-ROD/C-BALL cause at a similar size on the cover. The skates' stump shows a 16-sided outline and stepped lid in all four cells, and the hare's paws show corners in cell 1.  
  Fix: Rate all four alike in the consolidated verdict. One change at generate-winter.py:109-144 clears them: rod() with more segments and a profile=0.5 bevel, ball() with subdivisions 3.
- **minor: Snowdrops and berry shrub stand on the same lifted snow dish** (second check)  
  Both garden plants use a full ellipsoid snow base resting on its lowest point. In doorstep-day they read as two white dishes side by side. BERRY-4 rates the shrub's minor, but it has the same cause as SNOWDROPS-1.  
  Fix: Fix both with one half-buried mound helper (centre z about -0.03, irregular outline) in winter_decorations.py, used by models 7 and 9. (`winter_decorations.py:316`)
- **minor: Glint-holding eye nodes are 300-492 triangles, so the model LOD simplifies them** (second check)  
  The guide says a mesh node holding a glint stays under 60 triangles, or the LOD shrinks the glints (GAME_ART.md 1785-1797). Every bird's EyeL/EyeR is 300 triangles (the owl's 492), and no winter file calls keepAuthoredModelDetail. The far-zoom-75 captures show the medium LOD tier active: penguin 8 of 8 nodes, woodpecker and owl 6, robin 4. So the glints, which are already under 0.02 at perch scale on the robin and woodpecker, are being simplified.  
  Fix: Put the glint in its own node under 60 triangles (9 segments, as birdsmall.py does), or call keepAuthoredModelDetail.
- **minor: Aliases paint sawn timber as bark, and snow and leather as frost** (single review)  
  `darkwood` and `brown` map to the bark role `trunk`, so sled braces, the ski rack's feet and pegs, the fort pole and the skate peg are bark-coloured sawn timber; the guide gives supports and pegs `timber_deep`. `white` maps to `rime_light`, a ground-frost role, used for hare head and paws, fort battlements and skate boots.  
  Fix: generate-winter.py:73: `darkwood` to `timber_deep` (keep `brown` as `trunk` for the real stump). Line 63: give snow parts `snow` and the skate boots `snow` or `cream`. (`assets/scripts/generate-winter.py:62-74`, `assets/scripts/winter_decorations.py:79,107,132,181,197,205,230,649,669`)
- **minor: `rod` rims are stepped, not rounded** (single review)  
  `rod` bevels its end rims with `bmesh.ops.bevel` and no `profile`, which leaves a raised disc and a flat shelf (audit spot check 6). In this group it gives the fort towers an undercut plinth and the skate stump a stepped foot and lid; the fort pole, skate peg and carrot base end the same way.  
  Fix: generate-winter.py:138-144: pass `profile=0.5` with 3 segments, and skip the bevel on an end that stands on the ground or is buried in another part. (`assets/scripts/generate-winter.py:138-144`)
- **minor: Where the single satin material shows** (single review)  
  Everything renders at roughness 0.55. Here it visibly costs three things: the skate blades (`steel`, gloss 0.3) read as pale blue plastic bars, the red pail has none of the existing Bucket's enamel shine, and the sled blanket and hare scarf carry a satin highlight that makes cloth look moulded. Snow, timber and bark look right.  
  Fix: generate-winter.py:177-183: split faces into up to three vertex-coloured materials by the role's roughness band (matte, satin, gloss). Costs up to two more draw calls per prop; weigh that before doing it. (`assets/scripts/generate-winter.py:177-183`)
