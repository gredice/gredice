# Game UI Guide

Use this guide for everything drawn over the 3D garden: the HUD, pop-ups,
in-game cards and dialogs, the item tray, the raised-bed screen and
Suncokret. The scene itself follows [GAME_ART.md](./GAME_ART.md). The layout,
responsive and Storybook rules in [DESIGN.md](./DESIGN.md) still apply. The
review decisions behind this guide, what is still open and what we learned
building it are in
[docs/game-ui-party-style.md](./docs/game-ui-party-style.md).

## Status

Agreed on 2026-11-29 from the HUD mockups (see the record above). Block
options were built first and are the reference implementation: the pop-up,
the remove confirmation, the carry hint, the Expand bar and the item picker
drop zone ([docs/game-block-options.md](./docs/game-block-options.md)). The
rest of the in-game UI moved to this style on the `design/party-game-style`
branch (#5874), and the owner settled its open choices on 2026-12-01.
Follow-ups are tracked in #5933.

## The look

The interface is made of chunky game pieces you can press, in the same toy
language as the scene and the generated icons. It has cream cards with a thick
rim, round candy medallions holding illustrated artwork, and candy buttons
that sink into their rim. Each colour always means the same thing. The
reference is the playful interface of modern party board games such as Super
Mario Party Jamboree.

- Borrow principles only: thick rims, bold type, colour by role and bouncy
  feedback. Never copy that game's interface motifs, icons, fonts, sounds,
  characters or screen layouts.
- It is still a real garden with real money. Prices, refunds, plant state and
  confirmations stay exact and easy to read. The playfulness is in shape and
  motion, never in hiding information.

## Pieces

Build every in-game element from these pieces. Do not style a new card or
button from scratch. The pieces live in
`packages/game/src/shared-ui/game-pieces` (`GamePieces.tsx` and
`GamePieces.module.css`), extracted from the block options pieces in
`packages/game/src/blockOptions/BlockOptionsArt.tsx`.

| Piece | Use it for | Code |
| --- | --- | --- |
| Game card | Any panel, pop-up, sheet, bar or dialog over the scene | `gameCardClassName`; `gameCardRuleClassName` between sections |
| Medallion | A round token holding one piece of artwork | `GameMedallion` |
| Medallion button | Round HUD buttons: tasks, basket, inventory, camera, sound | `GameMedallionButton` |
| Candy button | Text actions: confirm, delete, Postavi, Zalij | `GameCandyButton`, `gameCandyClassName` |
| Sunflower chip | Sunflower balances and prices | `gameChipClassName` |
| Chip tab | Filters and sub-categories | `gameChipTabClassName` |
| Socket | A slot an item stands in: tray categories, item grids | `gameSocketClassName` |
| Tag | A short label under a socket | `gameTagClassName` |
| Badge | A red count, or a dot, on a button | `GameBadge` |
| Drop zone | Where a carried block can be dropped | `blockOptionsDropZoneClassName`, `blockOptionsDropBadgeClassName` |
| Burst | A one-shot confetti ring when a game moment opens | `BlockOptionsBurst` |
| Game modal | In-game dialogs, with a medallion header, close and "?" help | `GameModal` in `shared-ui/game-modal` |
| Settings card and row | Settings pages and their rows | `GameSettingsCard`, `GameSettingsRow`, `GameSectionHeader` |
| Switch | Any on/off setting | `GameToggle` |
| Checkbox | Consent only | `GameCheckbox` |
| Slider | Volumes and other ranges | `GameSlider`, `GameSliderField` |
| Select and input | Choices and text fields, 44 px wells | `GameSelect`, `GameInput` |
| Notice | Status, error and paused messages | `GameNotice` |
| Empty state | A list with nothing in it | `GameEmptyState` in `shared-ui` |
| Calendar | Picking a day for an operation or watering | `shared-ui/game-calendar` |
| Motion | How any piece arrives, leaves, changes or draws the eye | `shared-ui/game-motion`, see [Motion](#motion) |

When a piece needs its own CSS, colour it by tone: put `gameToneClassName`
and a `data-tone` on the element and use the `--tone`, `--tone-tint`,
`--tone-rim`, `--tone-face` and `--tone-ink` variables. Do not copy hex
values into a new module.

A chart's hover card is a small game card (`gameCardClassName` with
`px-3 py-2`) marked `data-game-chart-tooltip`, as in the raised-bed sensor
charts. It shows the time on a small line and the reading in bold with
tabular figures, rounded to one decimal the Croatian way, so it fits beside
the axis on a 320 px phone. A series colour on the card takes a shade for
each theme that keeps 4.5:1, such as `text-blue-700 dark:text-blue-300`.

## Shape

- Every raised piece has a thicker bottom edge than its sides, as if it stood
  on a table. Cards have a 3 px rim with a 6 px bottom, candy buttons 2 px
  with 4 px, and raised-bed fields 2 px with 5 px. Medallions have a 3 px rim
  shadow.
- Pressing sinks a piece into that edge: it moves down 2 px and the bottom
  edge shrinks.
- Corners are round: cards 22 px, fields 20 px, sockets 18 px and candy
  buttons 14 px. Medallions, chips, tags and badges are fully round. Game
  pieces never have square corners.
- An icon candy button in a pill-shaped card is fully round too, so its
  corners follow the card's. Set its `shape` to `round`, or to
  `round-on-phones` when it shows its label from tablets up. Its corners
  come from the module, so a `rounded-*` utility does not change them.
- Rims are at least 2 px. No hairline borders on game pieces.
- Shadows are soft and warm (about `0 10px 24px rgb(42 27 15 / 0.16)` under a
  card), never cool grey or hard black.
- Gloss comes only from the defined gradients: the medallion's highlight at
  the upper left and the lighter top of a candy button. Add no other
  gradients, glass, blur or see-through panels. The garden must not show
  through a card.
- One card per job. Do not nest cards in cards. Split the sections of a card
  with a card rule.

## Colour

Each piece takes a tone. A tone is a meaning, not a decoration, so an action
has the same colour everywhere.

| Tone | Means | Examples | Face | Rim | Ink |
| --- | --- | --- | --- | --- | --- |
| `sunflower` | Sunflowers, rewards, ready to harvest, Expand | balance, prices, Spremno, Proširi | `#ffd31c` | `#c98500` | `#4a3300` |
| `water` | Water, weather, turning | Zalij, forecast, Okreni | `#35b4ff` | `#1b86c9` | `#062b44` |
| `grass` | Go ahead, plants and growth, selected | confirm, Posadi, Recikliraj, growth bar, open category | `#7bd03a` | `#4c9a1d` | `#163b06` |
| `ripe` | Remove, alerts | Obriši, delete confirmation, count badges | `#d93224` | `#9d1f15` | `#ffffff` |
| `carrot` | Move and carry | Pomakni, carry hint | `#ff8a1c` | `#c8620a` | `#3f1d00` |
| `cream` | Neutral and secondary | cards, Odustani, camera, sound | theme `--background` | theme `--tertiary` | theme `--foreground` |

Each tone also has a tint for medallion fills and tinted surfaces (`#fff1b8`,
`#dcf2ff`, `#e5f7d2`, `#ffe2dd`, `#ffe8d1`). Its base `--tone` is the
matching role colour in [GAME_ART.md](./GAME_ART.md).

- The HUD and the scene share one palette. A new meaning needs a new tone in
  `GamePieces.module.css` and a new role in the GAME_ART.md table, never a
  one-off hex.
- Text on a tone uses that tone's ink. The ripe face is darker than the ripe
  role colour so white text keeps a 4.5:1 contrast.
- Cream follows the theme tokens, so cards turn dark in the dark theme while
  the tones stay the same. Check both themes.
- Never show state by colour alone. A ready field also says Spremno, and a
  growing field's progress bar gives screen readers its percentage.

## Type

- Use the garden's Montserrat. Labels on pieces, buttons, chips, tags and
  badges are weight 800. Running text in a card stays at regular weight.
- Counts, prices and temperatures use tabular figures, so they do not shift
  as they change.
- State labels on tiles, such as Spremno, are short uppercase pills.
- No text is smaller than 11 px, the size of tags and price chips.
- Copy is Croatian and short. Reuse the names already in the code and in
  [PRODUCT_SENSE.md](./PRODUCT_SENSE.md); do not invent new names for
  existing things.

## Artwork and icons

- Every icon on a game piece is illustrated game artwork: first
  `@gredice/ui/GameIcons`, then the HUD artwork in
  `apps/garden/public/assets/hud`.
- Line icons (`@gredice/ui/icons`) never go on game pieces, small utility
  controls included. In review, the camera rotate buttons stood out at once
  because they still used line icons.
- Generate missing artwork in the same style and keep its prompt in a
  `.prompt.json` beside it, following
  `apps/garden/public/assets/hud/README.md` and
  `packages/ui/src/GameIcons/README.md`. Do not ship hand-drawn SVG stand-ins.
- Artwork fills about 80% of a medallion and gets the piece's small drop
  shadow. It is decorative (`aria-hidden`); the control around it carries
  the name.
- Every icon in a group (a toolbar, a tray, a tab list) gets the same
  treatment.
- When a file's game icon imports change, update the usage baseline in
  `apps/storybook/stories/packages/game/Icons/gameIconUsage.ts`.

## Motion

These follow the motion rules in [GAME_ART.md](./GAME_ART.md).

- A piece pops in from about 30% scale with a slight turn, overshoots by 6%
  to 10% and settles within 450 ms. A row of pieces staggers by about 45 ms
  each.
- Hover lifts a piece 1 to 2 px and scales it to between 1.06 and 1.09.
  Pressing sinks it 2 px into its rim.
- Overshooting state changes use `cubic-bezier(0.34, 1.56, 0.64, 1)`.
- A pop-up grows out of what it belongs to (its tail, a block or a button),
  not out of the middle of the screen.
- The confetti burst marks the opening of a game moment, such as block
  options. Routine panels do not get it.
- Do not scale an element whose size or position is measured while it
  enters, or one that must work at once. The Expand bar rises 8 px with a
  bounce instead, so its measured lift and 44 px buttons hold.
- Do not start from transparent when the element must show before the page
  draws frames.
- Under `prefers-reduced-motion` nothing moves and no burst is drawn: changes
  are instant or fade.
- Use CSS transitions or the existing springs. No frame loops for interface
  motion.
- Nothing decorative moves for ever. A cue that asks for attention plays a
  few times and rests. Loading indicators may loop, and so do the loops
  agreed for the advent calendar.

### One motion system

Every screen uses the same motion, from
`packages/game/src/shared-ui/game-motion`. Do not write a new keyframe for
something this table covers. Curves and timings are the `--motion-*`
tokens in `@gredice/ui/utilities.css`.

| Moment | Use |
| --- | --- |
| A piece appears: a medallion, sticker, tile art, icon button | `gamePopClassName`; a row with `gamePopEachClassName` on the parent |
| A piece joins a row after its data loads | `GameArrivalSlot` pops the piece in if the slot started empty |
| A vertical list changes order | `useListReorderMotion` takes the row IDs in order and returns a ref for their parent. Give each row an opaque background and a stable key. Adding or removing rows stops the slide. |
| A card, bubble or toast with a tail or trigger appears | `gamePopCardClassName`, with `--motion-origin` at the tail |
| A bar that is measured or must work at once | `gameRiseClassName`: no scale, never transparent |
| Rows, messages, notices, loaded content | `gameRiseInClassName`; a list with `gameRiseEachClassName` |
| A tab, step, page or month inside a stable frame | `gameSwapClassName` on the keyed content, `data-motion-direction` by order; in a dialog put `gameSwapFrameClassName` on the frame, or the slide widens it |
| Something leaves | `GamePresence`, or `useGamePresence` with an exit class: 140 ms, never slower than the entrance |
| A balance, total or price changes | `GameCount`: the digits roll and the text stays in the DOM; `rollIn` also rolls an awarded amount up from zero |
| A count badge appears or grows | `GameBadge` pops and bumps by itself |
| A value changed, something landed, an action failed or succeeded | `useGameMotionReplay` or `GameBump` with `bump`, `hop`, `wiggle`, `swing`, `shake`, `spin` or `stamp` |
| Artwork inside a control | One `gameHover…ClassName` detail: it plays once on hover or keyboard focus, never on touch |
| A progress bar or ring fills | A transition on its width or dash offset, 420 ms `var(--motion-ease-out)` |
| Checkout and email sign-in steps of different heights | Apply the ref, class and style from `useStepFrameHeight(step)` to the stable frame around the keyed `gameSwapClassName` content. A quick reversal starts from the last visible height. |
| Height changes | Ease it: grid rows, `height` to `auto`, or `Collapse` |

- Stagger the first paint of a row by 45 ms a piece
  (`gameMotionIndex`, `gameStaggerClassName`), for about eight pieces at
  most. The place in the row is not inherited: the element with the index
  carries the entrance class.
- A piece that waits for its turn is not painted yet, so it must not take a
  press either. The shared entrances see to that. A local stagger must do
  the same, as the item tray does for its price buttons.
- Pop-ups and dialogs need no entrance of their own. A `Popper`, `Menu`,
  `Tooltip` or select list that is a game card grows out of its anchor and
  shrinks back to it. A `GameModal` pops out of the button or tile that was
  pressed to open it and closes back into it; its phone sheet slides. A
  dialog that fades out must keep its content until the exit is over.
  Escape and the keyboard play the same exit as a press. Only a tooltip
  that follows another one, or shows for keyboard focus, appears at once.
- A dialog or pop-up that mounts already open plays no entrance, and one
  loaded on demand always mounts open. `GameModal` holds that first
  opening back for one commit, before the first paint. A pop-up built on
  `Popper` directly must do the same, as the Suncokret chat panel does.
- A piece kept mounted for its exit is `inert` and takes no part in what
  happens next: cancel its pending requests, and give the next thing its
  own `key` so it does not inherit the leaving one's state.
- Wait for an exit on the element's own animations (`getAnimations()` and
  their `finished`), and unmount at once when none run. A transition
  reversed in the frame it started never fires `transitionend`, so a piece
  that waits for that event can stay mounted for good.
- When a piece leaves while it holds keyboard focus, move focus to
  something that is visible and can take it. Leave focus alone when the
  player has already moved it.
- State that decides whether an entrance plays (a row is new, a view was
  switched) is compared by something stable, never by a list built during
  render, and is cleared once the piece is out of view, so coming back
  does not play it again.
- The HUD mounts while the loader still covers the garden. `GameHud` holds
  every entrance in its regions at the first frame until the garden shows,
  then the pieces pop in one after another; the loader fades out as the
  garden fades in. A piece that joins a row later pops at once.
- `GameNotice` and `GameEmptyState` bring their own entrance.
- The class names are in `gameMotionClassNames.ts`, which has no hooks, so
  server components can use them. Import from the folder's `index.ts`.
- In component tests, call `settleMotion` (`apps/garden/tests/motionTestSupport.ts`)
  on the piece before reading a box, starting a touch gesture, or pressing
  something in a dialog that has only just opened. A dialog closed before
  it has shown leaves at once, with no exit to observe. Call it between two
  presses on the same button too: a button still lifting under the pointer
  is not stable to Playwright, and its retries scroll the page. A dialog
  that is open when the fixture mounts enters as well: settle it before
  reading a box inside it.
- Turn reduced motion on in a component test with
  `page.emulateMedia({ reducedMotion: 'reduce' })`. `test.use({ reducedMotion })`
  has no effect there.
- A test of an entrance or exit must fail when the motion is removed.
  Assert the running animation or transition itself, not only the settled
  state. Read it from `getAnimations()`, not from the computed style.
- A transition that is already running keeps the timing it started with.
  A rule that starts to match later (the next piece mounted, a sibling
  opened) changes the computed style and not the motion. To change an exit
  that is under way, take it over with an animation that has its own
  `from`.
- A placeholder and what replaces it (the Suncokret thinking pill, then
  the answer) are one keyed item from the start. Two list items cannot
  hand over in place: one leaves a gap and the other enters again.
- A step that changes a card's height eases from the height it had to its
  own new one (`interpolate-size: allow-keywords`), in the same time, curve
  and delay as whatever folds beside it. A card that takes the taller
  height at once and then settles jumps, most of all when it is centred.
- A CSS module selector needs a local class, also inside `:is()` or
  `:has()`. The production build rejects a selector made only of
  attributes; component tests do not.

## Layout

These layouts were agreed in the 2026-11-29 review.

### Top HUD

- Top left: a profile card with the avatar, the garden name with the garden
  switcher, and notifications. Round medallion buttons for tasks, basket and
  inventory follow it.
- Round buttons have no text labels under them. Counts show as red badges and
  stay in the accessible name, for example "Zadaci, 3 od 5".
- The operations badge counts active farm work. The panel lists unpaid
  drafts in a separate "Radnje u košari" section.
- Top right: the sunflower balance on a sunflower chip, then the weather
  button. The forecast opens from it as a card under it, with a "Pitaj
  Suncokreta o prognozi" button. There is no separate in-game clock.
- When a daily reward is available, the sunflower card offers it as an
  optional action. The garden opens without a reward dialog.
- The guest sign-in banner is on the island. It clears the top row while
  the bed editor is open. The first-bed plan stays open behind the sign-in
  dialog so a guest can return to it.

### Bottom HUD

- The item tray is one card of sockets, each with a tag under it: Gredica,
  Alat, Dekoracija, Jesen and Blokovi. The open category's socket turns grass
  with a soft ring. Its items open above the tray in a card, with
  sub-categories as chip tabs.
- While a block is carried, the tray becomes the drop zone described in
  [docs/game-block-options.md](./docs/game-block-options.md).
- Camera rotate and sound are cream medallion buttons with game artwork.
- Suncokret is a speech bubble whose tail points at the sunflower. It has a
  small "Suncokret" name line and one short opening message drawn from the
  garden. For returning growers, a harvest, recorded change or next visit
  takes them directly to its bed or diary. The sunflower opens the chat.

### First garden tasks

- The starter plan shows an estimated price and proposed dates before it is
  added to the basket. Players can choose a companion crop for one empty
  field. The plan preview and editable bed use the same field order.
- A plant visit earns credit after the requested field or diary tab opens
  for a farm-confirmed planting. The first care task shows the forecast
  and bed moisture before the player chooses to water or wait. Both
  choices earn the same reward. Ordering watering uses the priced
  scheduling flow.

### Raised bed

- In the overview, each bed has one notification card. Its tail points at
  the bed. Hovering the card brings it forward and highlights that bed.
  When there are several unread items, the player can swipe, use the wheel,
  press the arrow keys or tap the arrows beside the progress dots. For more
  than 12 items, a progress bar and count replace the dots. Titles and notes
  align left. The marker slides between dots and the bar fills smoothly.
  Both update instantly with reduced motion. Browsing leaves
  them unread. Opening or dismissing an item clears only that item, including
  photos. Operation cards use the same artwork as the scheduling dialog.
- Always show the whole bed on one screen: all 18 fields in a 3 × 6 grid,
  phones included. Never half a bed.
- Fields show the state of the planting at a glance:
  - In the basket: a dashed tile with a small basket badge and “U košari.”
    Dates on draft planting and operation cards are proposed.
  - Ordered: a cream tile that says “Čeka sijanje” until farm work is
    recorded, “Provjera” while farm verification is pending, or
    “Blokirano” when the farm has recorded an obstacle.
  - Growing: a green progress bar along the bottom of the tile, which
    replaces the "Raste" pill and the old progress ring. Screen readers hear
    the percentage. It turns red when the plant has died or waits for removal.
    The owner chose the
    bar over a ring on 2026-12-01.
  - Ready: the sunflower tone with a glow and a Spremno label.
  - Empty: a dashed cream outline with the icon and "Posadi" centred both
    ways.
- Actions sit in a bar along the bottom: Zalij, Radnje and Suncokret.
- The fields are HTML drawn over the 3D bed, so the two share one frame.
  `raisedBedCloseupLayout.ts` lays the grid out between the title and the
  action bar, and the close-up camera follows it through
  `raisedBedCloseupFrame.ts`. Never size or move the grid in CSS alone.
- The grid is drawn at full size, with 80 px field columns, wherever it
  fits. On a shorter or narrower screen it shrinks with the camera, down to
  0.65, where a field is still a 44 px target. Badges and labels keep their
  size.
- From the tablet breakpoint up, the title card stands on the top edge of
  the bed, with Suncokret beside it.

### Phones

- Primary controls sit along the bottom edge, where the thumb is.
- The item tray on phones is a dock along the bottom edge. A category opens
  as a bottom sheet, and items are dragged out of it into the garden. The
  sheet closes with X, Escape, a tap outside or a swipe on its handle.
- The dock, its sheet and the placement confirm card are never wider than
  26rem, the dock's width on the widest phones. On small tablets below the
  tablet breakpoint they stand centred, so the slots keep a phone's spacing.
- The bottom-left medallions fold behind a gear medallion
  (`HudControlsDock`), so they never run under Suncokret. The gear pops
  them out beside it one after another and turns half a turn; while they
  are out, Suncokret's medallion and greeting shrink away, and they pop
  back once the row folds in. An open chat stays put. The controls help
  holds the row out while it shows, and folding the row in closes it.
  From the tablet breakpoint up the row always shows and the gear hides.
- On phones a touch tap on an item places it by tap-then-confirm (#5928,
  approved on 2026-12-01):
  - The sheet closes and the item waits in the garden with a footprint
    ring. A hint card says "Povuci <item> ili dodirni mjesto". Its info
    medallion opens the item's details above it: picture, name, short
    description and "Više informacija". Escape closes the details first.
  - Dragging the item or tapping a spot moves it. The camera stays put
    while the item is dragged; a drag elsewhere still pans.
  - A confirm card replaces the dock: Odustani, two rotate medallions and
    a grass "Postavi · <price>". Odustani or Escape brings the sheet back.
  - A blocked spot turns the footprint red and disables "Postavi".
  - "Postavi" sends one purchase with the position and the turn. The server
    checks the turned footprint before charging, so a rejected turn
    charges nothing and brings the preview back.
  - Dragging out of the sheet places at once. A drag and a tap with zero
    turns check the same footprint at the height of the chosen cell's
    stack. Both previews show a blocked spot if the item would overlap a
    block extending from a neighbouring cell.
  - A mouse click or the keyboard still opens the item's details card.
- In a scrollable item grid, swipe on any item to browse. Hold an item for
  320 ms until its socket lights up, then drag it into the garden. The
  hold alone never buys it. This works in the phone sheet and the wider
  flyout. When the items fit, touch dragging starts without a hold.
  Once ready to drag, the socket prevents native scrolling so a fling
  cannot swallow the next tap.
- While a raised bed is open on a phone:
  - The bed's title bar, with its name and "Završi uređivanje", takes the
    top row beside the sunflower balance and stops short of it. The profile
    card is hidden until the bed is closed; tasks and the basket stay under
    the title.
  - A balance of a million or more reads "1,2 M". The card it opens shows
    the exact amount, and screen readers always hear it.
  - The action bar is a pill along the bottom edge with one row of round
    buttons: the Zalij drop (its name stays for screen readers), the soil
    readings and Suncokret. It wraps rather than run off the screen.
  - Quick sowing is a pill of round buttons.
  - The round layer buttons stand left of the fields and quick sowing right
    of them, so nothing lies over a field.
  - A phone on its side is too short for the whole bed at a size that can
    be tapped; the fields then run under the bars. This is still open.

### Settings and dialogs

- Dialogs use `GameModal`: a medallion header and a cream medallion close
  button. Guides sit behind a "?" medallion beside the close button (a
  `help` link or an inline tip), not in the dialog body.
- A dialog title wraps onto balanced lines and is never cut short; a single
  very long word breaks anywhere. The header medallion stays centred beside
  the title. On phones a header action drops onto its own row below the
  title, so ordinary words never break mid-word. `GameModalHeader` keeps
  `pr-8` for the close medallion, and `GameModal` gives its own header
  `md:pr-20` when it has help, so every line stays clear of the close and
  "?" medallions. A header you place yourself needs the same right padding,
  as `RaisedBedPhotosModal` does.
- To focus something other than the dialog's first control when it opens,
  pass `initialFocus` to `GameModal`: a ref, or a function of how the
  dialog was opened. New dialogs use it rather than `autoFocus` or a
  `focus()` after opening; the referral code field in `ReferralsTab` still
  uses `autoFocus`. Left out, the desktop dialog focuses its first control
  and the phone sheet focuses itself, so no on-screen keyboard opens.
- A game piece edited in place, like the wooden sign, opens in a `GameModal`
  with `frameless`: no card, close button or header, only the piece over a
  lightly dimmed garden. It brings its own round cancel and confirm
  medallions right beside it, named for screen readers, and shows an error
  as a `GameNotice` above the piece. On phones it stands near the top edge,
  clear of the on-screen keyboard, and the keyboard waits for a tap. On a
  phone on its side the sign's buttons stand beside the board.
  While it saves it is not `dismissible`, so a failure is always seen. The
  sign shrinks its letters until the widest row fits, and Enter does
  nothing once both rows exist. Its colours are in
  `packages/game/src/data/woodenSignColors.ts`.
- On/off settings are `GameToggle` switches named by their row label.
  `GameCheckbox` is only for consent, such as "Razumijem posljedice
  brisanja".
- Buttons in settings cards size to their text at the card's end from 640 px
  up, and fill the card on phones.
- Size a grid in a dialog by its card, with a container query, not by the
  screen. The overview card is only 768 px wide on a 1280 px screen. The
  daily reward shows four day tiles a row until all seven fit, and its
  "Preuzmi" is a grass candy button under them (#5930).
- Sound sliders and unmuted mute medallions use the grass tone.
- Operation prices, photo requests included, show in euros, as the
  scheduling dialog does. In-game items show sunflower chips. Decided on
  2026-12-01.

### Advent calendar

Agreed with the owner on 2026-12-01, when the winter calendar moved to this
style. It lives in `packages/game/src/modals/advent` (`WinterAdvent*`).

- Each door is a game piece holding one of the game's own gift boxes. The
  boxes come in a fixed shuffled order with a small hue shift
  (`winterAdventGifts.ts`), so neighbouring doors never match. The gold box
  is kept for day 24, which is larger and stands above its tile.
- A door shows its state by shape:
  - Waiting: a raised cream tile under a low lip of snow.
  - Today: the sunflower tone with a soft ring, a "Danas" pill and a gift
    that rocks. When opening failed, the pill turns ripe and reads "Ponovi".
  - Opened: pressed in, a socket with the check artwork. An opened door
    never shows what was inside; the gift is behind the door and in "Moji
    adventski pokloni".
  - Missed: a flat dashed outline with nothing in it.
- A progress bar above the doors counts the opened ones towards the final
  gift. Its gift medallion turns grey and is struck through once the final
  gift cannot be earned.
- How the giveaway works, with its rules and privacy links, sits behind the
  "?" medallion ("O kalendaru"), not in the calendar.
- Suncokret, in his Santa hat, says where the calendar stands from a speech
  bubble in the winter scene. On a calendar narrower than 300 px the bubble
  spans the scene and he stands under it. Only the scene follows the game
  clock; the card and the doors follow the theme. After dark the lights of
  the advent tree come on: its bulbs glow and breathe, with a warm halo
  behind the tree and a pool of light on the snow.
- The scene and door artwork is cut from the game's block renders. After
  the tree or the gift boxes are re-rendered, run
  `pnpm --filter garden generate:advent-calendar-art`.
  Block renders use a summer date, where the advent pine has no snow.
  Render `PineAdvent` with a winter `BLOCK_SNAPSHOT_FREEZE_TIME` (from 21
  December) so the calendar tree stays snowy.

## Accessibility and interaction

- Touch targets are at least 44 × 44 px. A round button is at least the `md`
  medallion, which is 44 px.
- A slider drag stays with the finger that started it. Another finger, on
  the slider or anywhere else, neither moves the thumb nor ends or commits
  the drag, and the slider commits once, when the dragging finger lifts.
  The thumb squishes on press and follows a finger from its first pixel.
  In a phone sheet a finger on a slider drags the thumb and never swipes
  the sheet, even when the drag drifts down. The shared `@gredice/ui`
  `Slider` does this, so every slider gets it; its control has
  `data-pressed` while a pointer holds it and `data-base-ui-swipe-ignore`
  so the sheet leaves its touches alone.
- Decorative artwork and badges are `aria-hidden`. Name the control, with any
  count its badge shows.
- Every piece shows a 3 px `--primary` focus outline when focused from the
  keyboard.
- A disabled piece is desaturated. It stays focusable when it has to explain
  why it is unavailable, as block options tiles do.
- Restyling keeps the data attributes, roles and labels that tests use. Tests
  find elements by role, label or a `data-*` attribute, never by position in
  the DOM.

## Building

- Restyle with the pieces and leave behaviour, data flow and test hooks alone
  in the same change. Change behaviour in its own change.
- Some HUD sources are byte-pinned by the autumn release preflight:
  - `packages/game/src/hud/ItemsHud.tsx` and
    `packages/game/src/hud/autumnItemCollections.ts` are listed in
    `docs/autumn-release-2026/pilot-selection.json`. After editing one,
    update its `sha256` there and add its previous and new hash, with a
    note, to
    `docs/autumn-starter-pack-review-2026/party-toy-restyle-recapture.json`.
  - `packages/game/src/blockOptions/blockEditingState.ts` is also pinned in
    every proof of the reviewed evidence,
    `apps/api/lib/garden/autumnStarterPackEvidence.reviewed.json`. Changing
    it means refreshing those pins in a new recapture record, so keep UI
    changes out of it where possible.
  - Keep new state out of pinned files. Tap-then-confirm placement keeps
    its state in `packages/game/src/hud/pendingHudPlacement.ts`, one small
    store per game store, instead of `useGameState.ts`.
  - If the change can show in the arrangement captures, recapture instead,
    as [docs/autumn-release-preflight.md](./docs/autumn-release-preflight.md)
    describes.
- New reusable pieces and new states get Storybook stories. Storybook serves
  the garden's HUD artwork.

## Verify

During iteration, run the [focused checks](./QUALITY_SCORE.md#validation)
for the affected HUD behavior. Validate the integrated change once from
the repository root.

```sh
pnpm lint --filter @gredice/game
pnpm check:game
pnpm run heavy --filter @gredice/game unit
pnpm --filter garden test:component tests/<surface>.spec.tsx
```

Use `pnpm --filter @gredice/game test` for per-file isolation when checking
shared state or test infrastructure. Block options changes also run
`pnpm run heavy --filter garden exec playwright test --config playwright.ci-components.config.ts --project=chromium-webgl-block-options`.

Raised-bed close-up changes run `tests/raised-bed-closeup-hud.spec.tsx`,
which checks at phone, tablet and desktop sizes that no field or control
covers another (#5929's 320 × 568, 390 × 640 and 1280 × 600 included, by
day and at night), and `tests/raised-bed-closeup-scene.spec.tsx` in the
`chromium-webgl` project, which checks that the camera keeps the bed under
its fields. For screenshots of every size over the real scene, run
`playwright test -c playwright.raised-bed-closeup.config.ts` with
`RAISED_BED_CLOSEUP_CAPTURE_DIR` set to an output folder.

Sensor chart changes run `tests/raised-bed-sensor-chart-tooltip.spec.tsx`,
`GameModal` changes `tests/game-modal.spec.tsx`, and slider changes
`tests/game-settings-pieces.spec.tsx` and `tests/game-settings-tabs.spec.tsx`.
The tooltip, modal and pieces specs cover the light and dark themes; the
tabs spec's older two-finger cases run in the light theme only.

Look at the change at 360 px wide and on desktop, in the light and dark
themes, with reduced motion on, and over a bright midday scene and a night
scene.

## Review checklist

- [ ] Built from the game pieces, with no one-off card, button or colour.
- [ ] Every colour is a tone used for its meaning, with that tone's ink.
- [ ] Raised pieces have the thick bottom edge and press into it.
- [ ] Only game artwork on pieces, with no line icons.
- [ ] Round HUD buttons have no labels under them. Counts are badges and are
      in the accessible name.
- [ ] Targets are at least 44 px, focus is visible, and state is not shown by
      colour alone.
- [ ] Pops overshoot 6% to 10% and settle within 450 ms. Nothing moves under
      reduced motion.
- [ ] What appears, leaves or changes uses the game motion system, with no
      one-off keyframe, `transition-all` or endless decorative loop.
- [ ] Checked at 360 px and on desktop, in light and dark, by day and night.
- [ ] Pinned sources and the game icon usage baseline are updated.
- [ ] Nothing is copied from the reference game.
