import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    addMacOSDynamicWallpaperXmp,
    hasMacOSDynamicWallpaperFrames,
    hasMacOSDynamicWallpaperMetadata,
    macOSDynamicWallpaperPhases,
    macOSDynamicWallpaperXmp,
    readPngDimensions,
} from './macOSDynamicWallpaper';

function pngHeader(width: number, height: number) {
    const bytes = new Uint8Array(33);
    bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const view = new DataView(bytes.buffer);
    view.setUint32(8, 13);
    bytes.set(new TextEncoder().encode('IHDR'), 12);
    view.setUint32(16, width);
    view.setUint32(20, height);
    return bytes;
}

describe('macOS dynamic wallpaper metadata', () => {
    it('uses the HEIC image order referenced by the native schedule', () => {
        assert.deepEqual(macOSDynamicWallpaperPhases, [
            'day',
            'evening',
            'night',
            'morning',
        ]);
        assert.match(
            macOSDynamicWallpaperXmp(),
            /<apple_desktop:solar>YnBsaXN0/,
        );
    });

    it('reads PNG dimensions from the IHDR chunk', () => {
        assert.deepEqual(readPngDimensions(pngHeader(3440, 1440)), {
            height: 1440,
            width: 3440,
        });
        assert.equal(readPngDimensions(new Uint8Array([1, 2, 3])), null);
    });

    it('adds uncompressed XMP metadata directly after the PNG header', () => {
        const output = addMacOSDynamicWallpaperXmp(pngHeader(3840, 2160));

        assert.equal(new TextDecoder().decode(output.subarray(37, 41)), 'iTXt');
        assert.match(
            new TextDecoder().decode(output.subarray(41)),
            /XML:com\.adobe\.xmp.*apple_desktop:solar/s,
        );
        assert.equal(hasMacOSDynamicWallpaperMetadata(output), true);
    });

    it('rejects a solar tag without the garden schedule', () => {
        assert.equal(
            hasMacOSDynamicWallpaperMetadata(
                new TextEncoder().encode(
                    '<apple_desktop:solar>YnBsaXN0</apple_desktop:solar>',
                ),
            ),
            false,
        );
    });

    it('requires four native-sized images and XMP on the first, primary image', () => {
        const dimensions = { height: 2880, width: 5120 };
        const primary = 'image: 5120x2880 (id=1), primary\n';
        const xmp = 'metadata:\n  XMP: 600 bytes\n';
        const secondary = 'image: 5120x2880 (id=3)\n';
        const undersized = 'image: 4096x2304 (id=5)\n';

        assert.equal(
            hasMacOSDynamicWallpaperFrames(
                primary + xmp + secondary.repeat(3),
                dimensions,
            ),
            true,
        );
        assert.equal(
            hasMacOSDynamicWallpaperFrames(
                primary + xmp + secondary.repeat(2),
                dimensions,
            ),
            false,
        );
        assert.equal(
            hasMacOSDynamicWallpaperFrames(
                primary + secondary.repeat(3) + xmp,
                dimensions,
            ),
            false,
        );
        assert.equal(
            hasMacOSDynamicWallpaperFrames(
                secondary + xmp + primary + secondary.repeat(2),
                dimensions,
            ),
            false,
        );
        assert.equal(
            hasMacOSDynamicWallpaperFrames(
                primary + xmp + secondary.repeat(2) + undersized,
                dimensions,
            ),
            false,
        );
    });

    it('rejects non-PNG input before metadata injection', () => {
        assert.throws(
            () => addMacOSDynamicWallpaperXmp(new Uint8Array([1, 2, 3])),
            /PNG/,
        );
    });
});
