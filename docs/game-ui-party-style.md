# In-game UI in the party style: decisions and lessons

Record from 2026-11-29 of how the in-game UI moves to the party-toy style
of the 3D garden: what the review decided, what is still open, which code
each surface lives in, and what we learned building the first surfaces. The
rules themselves are in [GAME_UI.md](../GAME_UI.md). The 3D side is in
[GAME_ART.md](../GAME_ART.md) and [game-party-style.md](game-party-style.md).

## Background

- By 2026-11-23 the scene, the palette and every catalogue model followed
  [GAME_ART.md](../GAME_ART.md). The HUD was the last phase and had not been
  started (see "Suggested phases" in
  [game-party-style.md](game-party-style.md)).
- The generated HUD icons (`inventory-backpack.webp`, `shopping-basket.webp`,
  `tutorial-task-list.png`) and `@gredice/ui/GameIcons` already used the same
  shape and colour language, so the interface moves toward them.
- Block options came first, on 2026-11-28 and 2026-11-29 (commits
  `2f7fa467f`, `2c3efe996`, `eca9e535f` and `6d410f8a3`). They set the
  language the rest of the HUD now follows: cream game cards with a chunky
  rim, candy medallions in role colours holding generated artwork, candy
  buttons, sunflower chips, a confetti burst and staggered pops. See
  [game-block-options.md](game-block-options.md).

## Mockups

The review used a design canvas named "Garden HUD party style", with five
artboards. Each one puts a crop of today's HUD next to the proposal, built
from the repository's real artwork, colours, category names and labels. Its
counts, forecast temperatures and decoration names are placeholders. Ask the
design owner for the link.

1. **Vrt na računalu:** the whole desktop garden screen over an autumn
   render.
2. **Gornji HUD:** today's phone and desktop top HUD beside the proposal,
   including the open forecast card.
3. **Traka predmeta:** today's item tray beside the proposal, in three
   states: a category open, a block carried, and a block over the drop zone.
4. **Gredica na mobitelu:** today's raised-bed screen beside the proposal.
5. **Traka predmeta na mobitelu:** the proposed phone item tray, in three
   states.

The overall verdict: the direction is right and should be applied to every
in-game UI element, with minor adjustments still to come.

## Decisions from the review

| Comment on the mockup | Decision |
| --- | --- |
| Omit the labels under the top-left buttons. | Round HUD buttons have no labels. The basket count stays as a badge. Each button's accessible name keeps its name and count ("3 od 5" for Zadaci). |
| We no longer show half the raised bed; it is always the full 18 fields on one screen. | The raised bed is always the full 3 × 6 grid on one screen, phones included. Fields are about 78 px on a phone, with badges and labels scaled to match. |
| Make Suncokret AI look like a chat bubble, with a message that starts the conversation. | Suncokret is a speech bubble pointing at the sunflower, with a "Suncokret" name line and an opening message. The whole bubble opens the chat. |
| Use custom icons for the screen rotate buttons too. | Camera rotate is a cream medallion button with game artwork, like sound. No line icons on game pieces. |
| The Posadi icon and text sit off-centre vertically. | Empty fields centre their content both ways. |
| Reintroduce the progress indicator we had before. | Growing fields show a green progress bar along the bottom of the tile, in place of the "Raste" pill, and screen readers read the percentage. |
| Reorganise the items HUD so it works well on phones; behaviour and layout can change completely. | Proposed: see the first open decision below. |

## Open decisions

Status on 2026-12-01, after the owner's review of #5874:

- **Phone item tray (1):** the dock and the bottom sheet are built, and
  dragging out of the sheet places items. Tap-then-confirm placement is
  built (#5928); see "Phones" in GAME_UI.md. Whether desktop follows is
  still open.
- **Camera rotate artwork (2):** done. The camera rotate medallions use
  generated glossy arrow artwork.
- **Growth progress (3):** decided. Keep the bar; the owner preferred it to a
  ring in the new colours.
- **Dark theme (6):** done. Every game piece has a night palette.
- **Suncokret's opening message (4)** and **tasks progress (5)** are still
  open.

The original questions follow.

1. **Phone item tray.** The proposal:
   - Closed: a compact dock along the bottom edge with all five categories in
     one row. There are no arrow tabs; the whole icon is the target.
   - A category open: a bottom sheet instead of the floating bubble, with
     sub-categories as chips that scroll sideways and items in a 4-column
     grid with their sunflower price. It has search and close buttons and
     closes with a swipe down. The dock stays visible, so switching
     categories takes one tap.
   - Placing: the sheet hides and the item appears in the garden with a
     footprint ring. The player moves it with a finger, rotates it, and
     confirms with "Postavi · {price}" or cancels.

   On a phone, dragging out of the tray competes with camera panning and the
   finger covers the drop spot, which is why the proposal places by
   tap-then-confirm. The drag-to-recycle drop zone then no longer applies, so
   removing becomes an action on the selected item. Still open: whether
   desktop follows, or keeps dragging with the same dock and sheet.
2. **Camera rotate artwork.** The mockup drew stand-in arrows. The repository
   has no rotate artwork for the camera yet, so it needs generating to the
   HUD artwork README.
3. **Growth progress.** The earlier indicator was not in the mockups, and the
   bar is a best guess. Check it against the old one (ring, timer or bar)
   before building.
4. **Suncokret's opening message.** Which garden events produce it, in which
   order, and the fallback when nothing is happening.
5. **Tasks progress.** With the label gone, "3/5" is only in the accessible
   name. A small badge on the tasks button could show it.
6. **Dark theme.** The mockups are light only. Cards follow the theme tokens,
   but every surface still needs checking in dark.

## Surfaces and code

Where each part of the in-game UI lives, for picking up the work. Check
`git log` for which surfaces are already restyled.

| Surface | Code |
| --- | --- |
| Shared pieces | `packages/game/src/shared-ui/game-pieces` |
| Block options, Expand, drop zone | `packages/game/src/blockOptions` |
| HUD frame | `packages/game/src/GameHud.tsx`, `packages/game/src/hud/components/HudCard.tsx` |
| Profile, garden switcher, notifications | `AccountHud.tsx`, `GardenAccountMenuItems.tsx`, `NotificationList.tsx` |
| Tasks, basket, inventory | `TutorialChecklistHud.tsx`, `ShoppingCartHud.tsx`, `InventoryHud.tsx` |
| Sunflowers, weather and time | `SunflowersHud.tsx`, `WeatherHud.tsx`, `hud/components/weather`, `hud/components/TimeDisplay.tsx` |
| Item tray | `ItemsHud.tsx` (byte-pinned, see [GAME_UI.md](../GAME_UI.md#building)) |
| Camera and sound | `CameraHud.tsx`, `AudioHud.tsx` |
| Suncokret | `SuncokretChatTrigger.tsx`, `SuncokretChatHud.tsx`, `SuncokretChatPanel.tsx` |
| Raised bed | `RaisedBedFieldHud.tsx`, `DetailedRaisedBedInspectionModal.tsx`, `RaisedBedNotificationBubbles.tsx` |
| In-game dialogs | `packages/game/src/shared-ui/game-modal` |
| Advent calendar | `packages/game/src/modals/advent` (`WinterAdvent*`, `AdventCalendarHelp.tsx`) |

HUD files without a path are in `packages/game/src/hud`. Most have a story
fixture under `apps/garden/tests` (for example `ItemsHudStory.tsx`,
`SunflowersHudStory.tsx`, `WeatherHudStory.tsx`) and a matching
`*.spec.tsx`.

## Lessons

### Designing

- Finish one surface completely first, then extract its pieces before
  fanning out. Block options proved the language end to end (artwork, tones,
  motion, tests), and the shared pieces came out of it. Parallel restyles
  then share one source instead of drifting apart.
- Mock up with the real artwork, colours and labels, and mark placeholder
  numbers as placeholders. Reviewers react to the real thing, and the mockup
  turns into code without new art.
- Put each mockup next to a crop of today's screen. Most review comments
  were about product facts the mockup got wrong (the half bed, the old
  progress indicator), and the side-by-side made them visible.
- Line icons stand out at once next to the illustrated artwork. Treat every
  icon on a game piece as artwork, small utility controls included.
- Empty states need the same care as full ones: the empty field's content
  sat at the top until it was centred explicitly.
- Remove visible labels only when the accessible name keeps the information,
  counts included.

### Building

- Change the skin, not the box. Keeping element sizes, roles, labels and
  `data-*` attributes kept the 44 px targets and most tests intact through
  the block options restyle.
- Never scale an element measured as it mounts. The Expand bar's scale pop
  shrank its measured height and its buttons below 44 px, and it started
  over the live controls row. It now rises 8 px, the HUD gap, without
  scaling (`eca9e535f`).
- Tests should find elements by role, label or a `data-*` attribute. The
  360 px block options check broke when the medallion became the tile's
  first child, and now uses `data-block-options-label`.
- `ItemsHud.tsx` is byte-pinned by the autumn release preflight. Editing it
  means refreshing its hash in
  `docs/autumn-release-2026/pilot-selection.json` and recording the change in
  `docs/autumn-starter-pack-review-2026/party-toy-restyle-recapture.json`
  (`6d410f8a3`).
- Changing a file's game icon imports means updating
  `apps/storybook/stories/packages/game/icons/gameIconUsage.ts`.

### Testing next to the scene

These came from the 3D restyle on the same branch, and matter whenever a UI
change touches the scene or its captures.

- Lit-surface shader patches go through `installLitSurfacePatch` in
  `packages/game/src/scene/litSurfaceShaderChunks.ts`. Two patches appended
  to three.js chunks from module load did not commute, so the bundler's chunk
  order changed pixels (`d49af482a`).
- On CI, headless Chromium renders WebGL with SwiftShader and can queue
  seconds of GPU work. WebGL specs import `test` from
  `apps/garden/tests/webglComponentTest.ts`, which drains that queue after
  each test. Screenshots use the helpers in `apps/garden/tests/webglCapture.ts`
  and fixtures with a capture prop that stops continuous rendering
  (`30aacf5e9`, `81b4c0f45`).
- Close one block options pop-up before opening the next, so tile boxes are
  read from the new block on slow renderers.
- The 30 s WebGL test timeout lives only on the default Playwright config.
  Capture configs set their own longer timeouts (`a1edff3c8`).
- Rebaseline WebGL snapshots on Linux amd64 with the CI Playwright image, and
  recapture evidence from a clean checkout with an empty component-test
  cache (`7dc334445`, `f01ced6f1`).
