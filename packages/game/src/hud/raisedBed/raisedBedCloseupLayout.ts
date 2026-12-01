/**
 * Where the raised-bed close-up puts its field grid, and how large it draws
 * it, so that the title, the fields and the action bar all fit on the
 * screen without covering each other. The close-up camera frames the bed to
 * match (see `raisedBedCloseupFrame.ts`), so the 3D bed stays under the
 * fields at every size.
 */

/** Width of the field grid at full size: three 80 px columns. */
export const raisedBedCloseupGridWidth = 240;

/** Height of one block of fields at full size. */
export const raisedBedCloseupGridBlockHeight = 240;

/** Height of the 3 × 6 grid of a bed at full size: two blocks and the join. */
export const raisedBedCloseupDoubleGridHeight = 510;

/**
 * The smallest the grid is drawn. A field keeps 4 px of space on each side,
 * so at this scale its tile is still a 44 px touch target.
 */
export const raisedBedCloseupMinScale = 0.65;

/** Height of the title card before it has been measured. */
export const raisedBedCloseupTitleHeight = 61;

/** Space between the title card and the top row of fields. */
const titleGap = 10;
/** Space between the bottom row of fields and the action bar. */
const actionBarGap = 12;
/** Inset of the phone HUD from the edges of the screen. */
const compactEdge = 8;
/**
 * Phones keep more room above the fields: the title is a bar across the
 * top there, and the badges of the top row stand out above their tiles.
 */
const compactTitleGap = 14;
/**
 * Room a phone keeps beside the grid for the round buttons on its left
 * and the quick sowing card on its right.
 */
const compactSideRoom = 72;
/** Distance of the wide action bar from the bottom of the screen. */
const wideEdge = 16;
/** The title card of a wide screen never rises above this line. */
const wideTitleMinBottom = 72;

export type RaisedBedCloseupInsets = {
    top: number;
    right: number;
    bottom: number;
    left: number;
};

export type RaisedBedCloseupLayoutInput = {
    /** Size of the HUD, which is also the size of the scene behind it. */
    width: number;
    height: number;
    /** Phone layout: the title is a bar along the top of the screen. */
    compact: boolean;
    safeArea?: RaisedBedCloseupInsets;
    /** Height of the grid at full size. */
    gridHeight?: number;
    /** Measured height of the title card. */
    titleHeight?: number;
    /** Measured height of the action bar, or 0 when the bed has none. */
    actionBarHeight?: number;
};

export type RaisedBedCloseupLayout = {
    compact: boolean;
    /** 1 draws a field column 80 px wide, at 300 px per garden block. */
    scale: number;
    grid: { left: number; top: number; width: number; height: number };
    /** The title card: its left edge and the line it stands on. */
    title: { left: number; bottom: number };
    /** Where the middle of the bed is drawn, from the middle of the HUD. */
    bedOffset: { x: number; y: number };
};

const noInsets: RaisedBedCloseupInsets = {
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
};

function clamp(value: number, min: number, max: number) {
    return Math.min(Math.max(value, min), max);
}

/**
 * Puts something `size` long between `start` and `end`, as close to
 * `preferred` as it fits. When it cannot fit, it is centred so it runs
 * over both ends equally.
 */
function placeBetween(
    preferred: number,
    size: number,
    start: number,
    end: number,
) {
    if (end - start < size) {
        return start + (end - start - size) / 2;
    }
    return clamp(preferred, start, end - size);
}

function round(value: number) {
    return Math.round(value * 2) / 2;
}

/**
 * Rounds a scale down so the grid is a whole, even number of pixels wide:
 * it then centres on whole or half pixels, and a resize of a pixel or two
 * does not send the camera a new frame.
 */
function snapScale(scale: number) {
    const steps = raisedBedCloseupGridWidth / 2;
    return Math.floor(scale * steps) / steps;
}

export function resolveRaisedBedCloseupLayout({
    width,
    height,
    compact,
    safeArea = noInsets,
    gridHeight: fullGridHeight = raisedBedCloseupDoubleGridHeight,
    titleHeight = raisedBedCloseupTitleHeight,
    actionBarHeight = 0,
}: RaisedBedCloseupLayoutInput): RaisedBedCloseupLayout {
    const edge = compact ? compactEdge : wideEdge;
    // The fields start below the title and stop above the action bar.
    const titleMinBottom = compact
        ? safeArea.top + compactEdge + titleHeight
        : safeArea.top + wideTitleMinBottom;
    const top = titleMinBottom + (compact ? compactTitleGap : titleGap);
    const bottom =
        height -
        safeArea.bottom -
        (actionBarHeight > 0 ? edge + actionBarHeight + actionBarGap : edge);
    const availableHeight = Math.max(0, bottom - top);
    const availableWidth = compact
        ? width -
          2 * (Math.max(safeArea.left, safeArea.right) + compactSideRoom)
        : Number.POSITIVE_INFINITY;
    const scale = clamp(
        snapScale(
            Math.min(
                availableHeight / fullGridHeight,
                availableWidth / raisedBedCloseupGridWidth,
            ),
        ),
        raisedBedCloseupMinScale,
        1,
    );

    const gridWidth = raisedBedCloseupGridWidth * scale;
    const gridHeight = fullGridHeight * scale;
    // The grid sits 1 px above the bed it is drawn over. A wide screen
    // keeps the bed in the middle of the scene while there is room; a
    // phone centres it between its two bars.
    const bedTop = placeBetween(
        compact
            ? top + (availableHeight - gridHeight) / 2 + 1
            : (height - gridHeight) / 2,
        gridHeight,
        top + 1,
        bottom + 1,
    );
    const gridLeft = round((width - gridWidth) / 2);
    const gridTop = round(bedTop - 1);

    return {
        compact,
        scale,
        grid: {
            left: gridLeft,
            top: gridTop,
            width: gridWidth,
            height: gridHeight,
        },
        title: compact
            ? { left: safeArea.left + compactEdge, bottom: titleMinBottom }
            : {
                  left: gridLeft,
                  // The title card stands on the top edge of the bed; on a
                  // short screen it stays below the top of the screen.
                  bottom: Math.max(titleMinBottom, gridTop - titleGap),
              },
        bedOffset: {
            x: gridLeft + gridWidth / 2 - width / 2,
            y: gridTop + 1 + gridHeight / 2 - height / 2,
        },
    };
}
