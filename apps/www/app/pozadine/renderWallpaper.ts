import type { PublicGardenCaptureFrame } from '@gredice/game/capture-pixels';
import type {
    WallpaperRenderJob,
    WallpaperRenderResult,
} from './wallpaper.worker';
import {
    composeWallpaper,
    getWallpaperLogoBounds,
    loadWallpaperLogo,
    resolveWallpaperPalette,
    type WallpaperComposition,
} from './wallpaperComposer';

const workerTimeoutMs = 15_000;

async function createLogoBitmap(composition: WallpaperComposition) {
    const { phase, theme } = composition;
    const image = await loadWallpaperLogo(
        resolveWallpaperPalette(theme, phase).logo,
    );
    const { height, left, top, width } = getWallpaperLogoBounds(composition);
    // Rasterize the SVG at its final size and subpixel offset. The worker only
    // needs this small bitmap and does not have access to the studio's SVG.
    const canvas = document.createElement('canvas');
    canvas.width = width + 1;
    canvas.height = height + 1;
    const context = canvas.getContext('2d');
    if (!context) {
        throw new Error('Gredice logotip nije dostupan.');
    }
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, left % 1, top % 1, width, height);
    return createImageBitmap(canvas);
}

function renderInWorker(
    job: WallpaperRenderJob,
    signal: AbortSignal,
): Promise<WallpaperRenderResult | null> {
    return new Promise((resolve) => {
        let worker: Worker;
        try {
            worker = new Worker(
                new URL('./wallpaper.worker.ts', import.meta.url),
                {
                    type: 'module',
                },
            );
        } catch {
            resolve(null);
            return;
        }

        const finish = (result: WallpaperRenderResult | null) => {
            window.clearTimeout(timeout);
            signal.removeEventListener('abort', onAbort);
            worker.terminate();
            resolve(result);
        };
        const onAbort = () => finish(null);
        const timeout = window.setTimeout(onAbort, workerTimeoutMs);
        signal.addEventListener('abort', onAbort, { once: true });
        worker.onerror = (event) => {
            event.preventDefault();
            finish(null);
        };
        worker.onmessageerror = onAbort;
        worker.onmessage = ({ data }: MessageEvent<WallpaperRenderResult>) =>
            finish(data);
        try {
            worker.postMessage(
                job,
                job.logo
                    ? [job.frame.pixels.buffer, job.logo]
                    : [job.frame.pixels.buffer],
            );
        } catch {
            finish(null);
        }
    });
}

export async function renderWallpaper(
    frame: PublicGardenCaptureFrame,
    composition: WallpaperComposition,
    encodeScene: (pixels?: Uint8Array<ArrayBuffer>) => Promise<Blob>,
    signal: AbortSignal,
) {
    let result: WallpaperRenderResult | null = null;
    if (
        typeof Worker !== 'undefined' &&
        typeof OffscreenCanvas !== 'undefined' &&
        typeof createImageBitmap === 'function'
    ) {
        let logo: ImageBitmap | null = null;
        try {
            logo =
                composition.branding === 'gredice'
                    ? await createLogoBitmap(composition)
                    : null;
            signal.throwIfAborted();
            result = await renderInWorker({ composition, frame, logo }, signal);
        } catch {
            // Some browsers expose the APIs but cannot create or send a bitmap.
        } finally {
            logo?.close();
        }
    }

    if (
        result &&
        'png' in result &&
        result.png.type === 'image/png' &&
        result.png.size > 0
    ) {
        return result.png;
    }

    signal.throwIfAborted();
    const pixels = result && 'pixels' in result ? result.pixels : undefined;
    return composeWallpaper(await encodeScene(pixels), composition);
}
