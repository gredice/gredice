import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    describeMacOSDynamicWallpaperProgress,
    formatMacOSDynamicWallpaperElapsed,
    type MacOSDynamicWallpaperProgress,
    readMacOSDynamicWallpaperResponse,
} from './macOSDynamicWallpaperProgress.ts';

const startedAt = 1_000_000;

function percentOf(progress: MacOSDynamicWallpaperProgress, now = startedAt) {
    return describeMacOSDynamicWallpaperProgress(progress, now).percent;
}

describe('macOS dynamic wallpaper progress', () => {
    it('names the frame being rendered and uploaded', () => {
        assert.equal(
            describeMacOSDynamicWallpaperProgress(
                { frameIndex: 0, phase: 'morning', step: 'render' },
                startedAt,
            ).label,
            'Izrađujemo jutarnju sliku (1/4)',
        );
        assert.equal(
            describeMacOSDynamicWallpaperProgress(
                {
                    fraction: 0.5,
                    frameIndex: 3,
                    phase: 'night',
                    step: 'upload',
                },
                startedAt,
            ).label,
            'Šaljemo noćnu sliku (4/4)',
        );
    });

    it('only moves forward through every step', () => {
        const steps: MacOSDynamicWallpaperProgress[] = [
            { step: 'prepare' },
            { frameIndex: 0, phase: 'morning', step: 'render' },
            { fraction: 0, frameIndex: 0, phase: 'morning', step: 'upload' },
            { fraction: 1, frameIndex: 0, phase: 'morning', step: 'upload' },
            { frameIndex: 1, phase: 'day', step: 'render' },
            { fraction: 0.5, frameIndex: 1, phase: 'day', step: 'upload' },
            { frameIndex: 2, phase: 'evening', step: 'render' },
            { frameIndex: 3, phase: 'night', step: 'render' },
            { fraction: 1, frameIndex: 3, phase: 'night', step: 'upload' },
            { startedAt, step: 'convert' },
            { fraction: null, step: 'download' },
            { fraction: 1, step: 'download' },
            { step: 'save' },
            { step: 'done' },
        ];
        const percents = steps.map((step) => percentOf(step));

        for (let index = 1; index < percents.length; index += 1) {
            assert.ok(
                (percents[index] ?? 0) >= (percents[index - 1] ?? 0),
                `step ${index.toString()} went backwards: ${percents.join(', ')}`,
            );
        }
        assert.equal(percents.at(-1), 100);
    });

    it('keeps the conversion bar moving without finishing early', () => {
        const convert: MacOSDynamicWallpaperProgress = {
            startedAt,
            step: 'convert',
        };
        const afterTenSeconds = percentOf(convert, startedAt + 10_000);
        const afterMinute = percentOf(convert, startedAt + 60_000);
        const afterTenMinutes = percentOf(convert, startedAt + 600_000);

        assert.ok(afterTenSeconds > percentOf(convert));
        assert.ok(afterMinute > afterTenSeconds);
        assert.ok(
            afterTenMinutes < percentOf({ fraction: 0, step: 'download' }),
        );
    });

    it('shows elapsed time and warns when conversion is slow', () => {
        const convert: MacOSDynamicWallpaperProgress = {
            startedAt,
            step: 'convert',
        };
        assert.equal(
            describeMacOSDynamicWallpaperProgress(convert, startedAt + 23_400)
                .detail,
            'Obično traje do minute · 0:23',
        );
        assert.equal(
            describeMacOSDynamicWallpaperProgress(convert, startedAt + 95_000)
                .detail,
            'Traje dulje nego obično, ali još radimo · 1:35',
        );
        assert.equal(formatMacOSDynamicWallpaperElapsed(-500), '0:00');
    });

    it('reports download progress from the response size', async () => {
        const bytes = new Uint8Array(1024).fill(7);
        const fractions: (number | null)[] = [];
        const blob = await readMacOSDynamicWallpaperResponse(
            new Response(bytes, {
                headers: {
                    'Content-Length': bytes.byteLength.toString(),
                    'Content-Type': 'application/octet-stream',
                },
            }),
            (fraction) => fractions.push(fraction),
        );

        assert.equal(blob.type, 'application/octet-stream');
        assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), bytes);
        assert.equal(fractions[0], 0);
        assert.equal(fractions.at(-1), 1);
    });

    it('falls back to an unknown download size', async () => {
        const fractions: (number | null)[] = [];
        const blob = await readMacOSDynamicWallpaperResponse(
            new Response('heic', {
                headers: { 'Content-Type': 'application/octet-stream' },
            }),
            (fraction) => fractions.push(fraction),
        );

        assert.equal(await blob.text(), 'heic');
        assert.deepEqual(fractions, [null]);
    });
});
