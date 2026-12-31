# Farm garden

Open `/garden` directly in Farm. There is no navigation entry. A farmer can
view and edit assigned farms, and an admin can choose any non-deleted farm.
Use `/garden?farmId=42` to open a specific farm.

The physical numbering follows the raised-bed overview. Read from right to left, starting at
the bottom. In the opening 3D view, bed 1 is on the right, beds 2 and 3 run
diagonally down to the left, and the next rows recede toward the upper left.

```text
…  8  7
6  5  4
3  2  1
```

Each visit checks the farm's physical identifiers and fills gaps up to the
highest number. Every bed, including an empty one, carries the grey Garden
number plate on the short end facing the camera. The **Gredice** picker
marks empty positions as **prazna**.

Each new bed starts on dirt with a one-tile border of coconut mulch. Adjacent
beds share their border. The wooden fence runs across the bottom, two tiles
from the front bed ends, then up the side by bed 3 and the pine. The side
by bed 1 and the well stays open. New rows extend the pine-side fence only
if it still reaches the old top edge. Moving or removing items leaves the
other pieces in place.

Multiple records for one identifier share a position. A replacement bed
takes over its position, even if a farmer previously moved the empty bed.
A new identifier whose default position is occupied gets a nearby free
spot. The plot grows if necessary.

Farm runs Garden's `GameSceneWrapper`, `GameScene` and `GameHud` in a controlled
sandbox. The game handles rendering, input, placement, weather, the item tray,
sound and walking. Farm supplies a private scene snapshot, the physical bed
picker and the save destination. The sandbox disables account controls,
backpack, purchases, sunflower balances, chat and customer garden writes.
New sandbox controls are available here through the shared scene.

Opening the scene reads current fields and selected plantings for active
beds. Crops move and turn with the bed. The saved plan contains no crop
snapshot. For older split beds, each logical block contributes nine field
positions in ID order. If different gardens still have active records with
the same physical number, the newest active bed determines the source garden.

## Moving around the farm

Use the curved arrows or **Q** and **W** to turn the camera. Drag on empty
ground to pan and pinch or use the mouse wheel to zoom. **Gredice** searches physical
identifiers, including empty beds, and centers the camera on the selection.
Camera movements leave the saved layout alone. **Prošetaj vrtom** enters
walking mode. The game's photo tool keeps plant models in the image and
omits number plates and private messages.

## Editing the layout

Drag a bed or object in the 3D view. On a touchscreen, hold it briefly,
then drag. A quick swipe pans the camera.
Either half of a bed can be grabbed. Move toward the edge of the scene
to pan while carrying it.

You can also drag a bed number, object or surface directly from the tray.
In a scrollable picker on a touchscreen, hold the item before dragging.
Dragging a number relocates that physical bed, including any plants.
Red tiles indicate a blocked position. A blocked drop, releasing outside
the scene or pressing **Escape** leaves the layout unchanged. A successful
drop takes one undo step.

Hold and release an object to open its game menu. Choosing a number in
**Gredice** also opens that bed's menu. **Pomakni** lets you tap a destination.
**Okreni** turns the selected piece. **Obriši** removes a surrounding object.
Physical beds can move and rotate. Their number and crops stay attached.

Use **Alat** and **Dekoracija** to add items from the sandbox catalogue.
**Blokovi** adds layers of terrain above the fixed plot. **Proširi** fills
an area with a supported item. An object that spans several cells needs level
ground across its footprint. The paint roller changes the background colour.

If the browser cannot display the 3D scene, Farm shows a notice. Enable
hardware acceleration or try another browser.

**Poništi** undoes a change.
**Spremi** saves the layout for everyone with access to that farm. Reload
before editing again if someone else saved first or new positions appeared
while editing.

## Weather and time

The temperature opens current conditions for the selected farm and the
regional forecast. **Prikaz** previews weather in the scene. Choose
**Uživo** to return to live conditions. The clock previews another date
or time of day. **Vrati na sada** returns to the current time. These previews
last only for the current 3D view and leave forecast data unchanged.

## Storage

The only write is a versioned layout in `settings` under
`farm.layout.v1.<farmId>`. The plan stores positions, rotations, terrain
layers, item variants, sign text and the background palette.
Opening the editor creates no records. Editing leaves customer gardens,
raised-bed records and sunflower balances unchanged. The editor supports
up to 1,000 physical positions including gaps, 3,032 surrounding objects
including fences and 16,000 stored terrain layers per farm to bound the scene size.
