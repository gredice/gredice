import {
    flipCapturePixelRows,
    type PublicGardenCaptureFrame,
} from '@gredice/game/capture-pixels';
import {
    drawWallpaper,
    getWallpaperLogoBounds,
    type WallpaperComposition,
    wallpaperLogoOpacity,
} from './wallpaperComposer';

export type WallpaperRenderJob = {
    composition: WallpaperComposition;
    frame: PublicGardenCaptureFrame;
    logo: ImageBitmap | null;
};

export type WallpaperRenderResult =
    | { png: Blob }
    | { pixels: Uint8Array<ArrayBuffer> };

declare const self: {
    onmessage: ((event: MessageEvent<WallpaperRenderJob>) => void) | null;
    postMessage: (
        result: WallpaperRenderResult,
        transfer?: Transferable[],
    ) => void;
};

async function renderWallpaper({
    composition,
    frame,
    logo,
}: WallpaperRenderJob) {
    const { height, width } = frame;
    const scene = new OffscreenCanvas(width, height);
    const sceneContext = scene.getContext('2d');
    const output = new OffscreenCanvas(composition.width, composition.height);
    const outputContext = output.getContext('2d');
    if (!sceneContext || !outputContext) {
        throw new Error('Offscreen 2D canvas is unavailable.');
    }

    sceneContext.putImageData(
        new ImageData(
            flipCapturePixelRows(
                frame.pixels,
                width,
                height,
                frame.unpremultiplyAlpha,
            ),
            width,
            height,
        ),
        0,
        0,
    );
    drawWallpaper(outputContext, scene, composition);
    if (logo) {
        const { left, top } = getWallpaperLogoBounds(composition);
        outputContext.globalAlpha = wallpaperLogoOpacity(composition.phase);
        outputContext.drawImage(logo, Math.floor(left), Math.floor(top));
    }
    return output.convertToBlob({ type: 'image/png' });
}

self.onmessage = async ({ data }) => {
    try {
        self.postMessage({ png: await renderWallpaper(data) });
    } catch {
        // Keep the original frame available to the fallback.
        self.postMessage({ pixels: data.frame.pixels }, [
            data.frame.pixels.buffer,
        ]);
    } finally {
        data.logo?.close();
    }
};
