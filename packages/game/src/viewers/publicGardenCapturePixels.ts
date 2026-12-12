export type PublicGardenCaptureFrame = {
    height: number;
    pixels: Uint8Array<ArrayBuffer>;
    unpremultiplyAlpha: boolean;
    width: number;
};

export function flipCapturePixelRows(
    source: Uint8Array,
    width: number,
    height: number,
    unpremultiplyAlpha: boolean,
) {
    const bytesPerRow = width * 4;
    if (
        !Number.isSafeInteger(width) ||
        !Number.isSafeInteger(height) ||
        width < 1 ||
        height < 1 ||
        source.byteLength !== bytesPerRow * height
    ) {
        throw new Error('Garden preview pixel buffer has invalid dimensions.');
    }

    const flipped = new Uint8ClampedArray(source.byteLength);
    for (let targetRow = 0; targetRow < height; targetRow += 1) {
        const sourceRow = height - targetRow - 1;
        const sourceOffset = sourceRow * bytesPerRow;
        const targetOffset = targetRow * bytesPerRow;
        for (let column = 0; column < width; column += 1) {
            const sourcePixelOffset = sourceOffset + column * 4;
            const targetPixelOffset = targetOffset + column * 4;
            const alpha = source[sourcePixelOffset + 3] ?? 0;
            if (unpremultiplyAlpha && alpha > 0 && alpha < 255) {
                flipped[targetPixelOffset] = Math.min(
                    255,
                    Math.round(
                        ((source[sourcePixelOffset] ?? 0) * 255) / alpha,
                    ),
                );
                flipped[targetPixelOffset + 1] = Math.min(
                    255,
                    Math.round(
                        ((source[sourcePixelOffset + 1] ?? 0) * 255) / alpha,
                    ),
                );
                flipped[targetPixelOffset + 2] = Math.min(
                    255,
                    Math.round(
                        ((source[sourcePixelOffset + 2] ?? 0) * 255) / alpha,
                    ),
                );
            } else if (alpha === 0) {
                flipped[targetPixelOffset] = 0;
                flipped[targetPixelOffset + 1] = 0;
                flipped[targetPixelOffset + 2] = 0;
            } else {
                flipped[targetPixelOffset] = source[sourcePixelOffset] ?? 0;
                flipped[targetPixelOffset + 1] =
                    source[sourcePixelOffset + 1] ?? 0;
                flipped[targetPixelOffset + 2] =
                    source[sourcePixelOffset + 2] ?? 0;
            }
            flipped[targetPixelOffset + 3] = alpha;
        }
    }
    return flipped;
}

/** WebGPU canvas snapshots are top-down. Keep the worker's bottom-up pixel contract. */
export function reverseCapturePixelRows(
    source: Uint8ClampedArray,
    width: number,
    height: number,
) {
    const bytesPerRow = width * 4;
    const pixels = new Uint8Array(source.byteLength);
    for (let row = 0; row < height; row++) {
        const start = row * bytesPerRow;
        pixels.set(
            source.subarray(start, start + bytesPerRow),
            (height - row - 1) * bytesPerRow,
        );
    }
    return pixels;
}
