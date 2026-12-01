import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    raisedBedCloseupGridBlockHeight,
    raisedBedCloseupMinScale,
    resolveRaisedBedCloseupLayout,
} from './raisedBedCloseupLayout';

const titleHeight = 61;
const actionBarHeight = 69;

function phone(width: number, height: number) {
    return resolveRaisedBedCloseupLayout({
        actionBarHeight,
        compact: true,
        height,
        titleHeight,
        width,
    });
}

function wide(width: number, height: number) {
    return resolveRaisedBedCloseupLayout({
        actionBarHeight,
        compact: false,
        height,
        titleHeight,
        width,
    });
}

describe('resolveRaisedBedCloseupLayout', () => {
    it('keeps the full-size bed in the middle of a tablet or desktop', () => {
        for (const [width, height] of [
            [768, 1024],
            [1280, 800],
            [1920, 1080],
        ]) {
            const layout = wide(width, height);

            assert.equal(layout.scale, 1);
            assert.deepEqual(layout.grid, {
                left: width / 2 - 120,
                // The fields sit 1 px above the centre.
                top: height / 2 - 256,
                width: 240,
                height: 510,
            });
            // The title card stands on the top edge of the bed.
            assert.deepEqual(layout.title, {
                left: layout.grid.left,
                bottom: layout.grid.top - 10,
            });
            assert.deepEqual(layout.bedOffset, { x: 0, y: 0 });
        }
    });

    it('fits the whole bed between the title bar and the action bar of a small phone', () => {
        for (const [width, height] of [
            [360, 640],
            [375, 667],
            [375, 548],
            [390, 664],
        ]) {
            const layout = phone(width, height);
            const titleBottom = 8 + titleHeight;
            const actionBarTop = height - 8 - actionBarHeight;

            assert.ok(layout.scale < 1, `${width} × ${height} is scaled down`);
            assert.ok(layout.scale >= raisedBedCloseupMinScale);
            assert.equal(layout.grid.width, 240 * layout.scale);
            assert.equal(layout.grid.height, 510 * layout.scale);
            // A whole, even width keeps the bed centred on the pixel grid.
            assert.equal(layout.grid.width % 2, 0);
            assert.equal(layout.bedOffset.x, 0);
            assert.deepEqual(layout.title, { left: 8, bottom: titleBottom });
            assert.ok(layout.grid.top >= titleBottom + 14);
            assert.ok(
                layout.grid.top + layout.grid.height <= actionBarTop - 12 + 0.5,
            );
            // Room is left beside the fields for the side buttons.
            assert.ok(layout.grid.left >= 72);
            assert.ok(layout.grid.left + layout.grid.width <= width - 72);
        }
    });

    it('draws a tall phone at full size, centred between its bars', () => {
        const layout = phone(412, 915);
        const top = 8 + titleHeight + 14;
        const bottom = 915 - 8 - actionBarHeight - 12;

        assert.equal(layout.scale, 1);
        assert.equal(layout.grid.left, 86);
        assert.equal(layout.grid.top, top + (bottom - top - 510) / 2);
    });

    it('tells the camera where the middle of the bed is drawn', () => {
        const layout = phone(360, 640);

        assert.equal(
            layout.bedOffset.x,
            layout.grid.left + layout.grid.width / 2 - 180,
        );
        // The bed is 1 px below the middle of the fields.
        assert.equal(
            layout.bedOffset.y,
            layout.grid.top + layout.grid.height / 2 + 1 - 320,
        );
    });

    it('never draws a field smaller than a 44 px touch target', () => {
        const layout = phone(360, 420);

        assert.equal(layout.scale, raisedBedCloseupMinScale);
        // 4 px of space on each side of a field.
        assert.ok((240 * layout.scale) / 3 - 8 >= 44);
        assert.ok((510 * layout.scale) / 6 - 8 >= 44);
        // Too tall to fit: it runs over the title and the bar equally.
        const top = 8 + titleHeight + 14;
        const bottom = 420 - 8 - actionBarHeight - 12;
        assert.ok(layout.grid.top < top);
        assert.ok(
            Math.abs(
                layout.grid.top -
                    top -
                    (bottom - (layout.grid.top + layout.grid.height)),
            ) <= 0.5,
        );
    });

    it('scales a short desktop window down instead of running under the bars', () => {
        const layout = wide(1280, 620);
        const actionBarTop = 620 - 16 - actionBarHeight;

        assert.ok(layout.scale < 1);
        assert.ok(layout.scale > raisedBedCloseupMinScale);
        // The title card still stands on the bed, below the top edge.
        assert.ok(layout.title.bottom >= 72);
        assert.equal(layout.title.bottom, layout.grid.top - 10);
        assert.ok(
            layout.grid.top + layout.grid.height <= actionBarTop - 12 + 0.5,
        );
        assert.equal(layout.bedOffset.x, 0);
    });

    it('keeps clear of the safe-area insets', () => {
        const safeArea = { top: 47, right: 0, bottom: 34, left: 0 };
        const layout = resolveRaisedBedCloseupLayout({
            actionBarHeight,
            compact: true,
            height: 844,
            safeArea,
            titleHeight,
            width: 390,
        });

        assert.equal(layout.title.bottom, 47 + 8 + titleHeight);
        assert.ok(layout.grid.top >= layout.title.bottom + 14);
        assert.ok(
            layout.grid.top + layout.grid.height <=
                844 - 34 - 8 - actionBarHeight - 12 + 0.5,
        );
    });

    it('uses the space of the action bar when a bed has none', () => {
        const withBar = phone(360, 640);
        const withoutBar = resolveRaisedBedCloseupLayout({
            compact: true,
            height: 640,
            titleHeight,
            width: 360,
        });

        assert.ok(withoutBar.grid.height >= withBar.grid.height);
        assert.ok(
            withoutBar.grid.top + withoutBar.grid.height <= 640 - 8 + 0.5,
        );
    });

    it('lays out a single block of fields', () => {
        const layout = resolveRaisedBedCloseupLayout({
            compact: false,
            gridHeight: raisedBedCloseupGridBlockHeight,
            height: 800,
            width: 1280,
        });

        assert.equal(layout.scale, 1);
        assert.deepEqual(layout.grid, {
            left: 520,
            top: 279,
            width: 240,
            height: 240,
        });
    });
});
