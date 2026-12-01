import type { WallpaperPhase } from './wallpaperComposer';

/** Where a Mac dynamic HEIC download currently is. */
export type MacOSDynamicWallpaperProgress =
    | { step: 'prepare' }
    | { frameIndex: number; phase: WallpaperPhase; step: 'render' }
    | {
          fraction: number;
          frameIndex: number;
          phase: WallpaperPhase;
          step: 'upload';
      }
    | { startedAt: number; step: 'convert' }
    | { fraction: number | null; step: 'download' }
    | { step: 'save' }
    | { step: 'done' };

export const macOSDynamicWallpaperFrameCount = 4;

const phaseFrameNames = {
    morning: 'jutarnju',
    day: 'dnevnu',
    evening: 'večernju',
    night: 'noćnu',
} satisfies Record<WallpaperPhase, string>;

// Share of the bar each stage fills, roughly matching how long it takes.
const prepareEndPercent = 2;
const framesEndPercent = 50;
const convertEndPercent = 92;
const downloadEndPercent = 99;
const framePercent =
    (framesEndPercent - prepareEndPercent) / macOSDynamicWallpaperFrameCount;
const renderShareOfFrame = 0.5;
// The server conversion reports nothing until it finishes, so its part of the
// bar eases towards the end of its band and never stops moving completely.
const convertTimeConstantMs = 20_000;
const convertSlowAfterMs = 75_000;

function clampFraction(value: number) {
    if (!Number.isFinite(value)) {
        return 0;
    }
    return Math.min(Math.max(value, 0), 1);
}

function frameNumber(frameIndex: number) {
    return `${(frameIndex + 1).toString()}/${macOSDynamicWallpaperFrameCount.toString()}`;
}

function frameStartPercent(frameIndex: number) {
    return prepareEndPercent + framePercent * frameIndex;
}

export function formatMacOSDynamicWallpaperElapsed(elapsedMs: number) {
    const totalSeconds = Math.floor(Math.max(elapsedMs, 0) / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes.toString()}:${seconds.toString().padStart(2, '0')}`;
}

export function describeMacOSDynamicWallpaperProgress(
    progress: MacOSDynamicWallpaperProgress,
    now: number,
) {
    switch (progress.step) {
        case 'prepare':
            return {
                detail: 'Pozadina se sastoji od četiri slike: jutro, dan, večer i noć.',
                label: 'Pripremamo izradu pozadine',
                percent: 0,
            };
        case 'render':
            return {
                detail: 'Slike se izrađuju u tvom pregledniku. Ostavi ovu karticu otvorenom.',
                label: `Izrađujemo ${phaseFrameNames[progress.phase]} sliku (${frameNumber(progress.frameIndex)})`,
                percent: Math.round(frameStartPercent(progress.frameIndex)),
            };
        case 'upload':
            return {
                detail: 'Slika je šifrirana prije slanja.',
                label: `Šaljemo ${phaseFrameNames[progress.phase]} sliku (${frameNumber(progress.frameIndex)})`,
                percent: Math.round(
                    frameStartPercent(progress.frameIndex) +
                        framePercent *
                            (renderShareOfFrame +
                                (1 - renderShareOfFrame) *
                                    clampFraction(progress.fraction)),
                ),
            };
        case 'convert': {
            const elapsedMs = Math.max(now - progress.startedAt, 0);
            const eased = 1 - Math.exp(-elapsedMs / convertTimeConstantMs);
            const elapsed = formatMacOSDynamicWallpaperElapsed(elapsedMs);
            return {
                detail:
                    elapsedMs < convertSlowAfterMs
                        ? `Obično traje do minute · ${elapsed}`
                        : `Traje dulje nego obično, ali još radimo · ${elapsed}`,
                label: 'Spajamo slike u dinamičku HEIC pozadinu',
                percent: Math.floor(
                    framesEndPercent +
                        (convertEndPercent - framesEndPercent) * eased,
                ),
            };
        }
        case 'download':
            return {
                detail: null,
                label: 'Preuzimamo gotovu pozadinu',
                percent: Math.round(
                    convertEndPercent +
                        (downloadEndPercent - convertEndPercent) *
                            clampFraction(progress.fraction ?? 0),
                ),
            };
        case 'save':
            return {
                detail: null,
                label: 'Spremamo datoteku',
                percent: downloadEndPercent,
            };
        case 'done':
            return {
                detail: 'Datoteku potraži u mapi za preuzimanja.',
                label: 'Pozadina je preuzeta',
                percent: 100,
            };
    }
}

/** Reads a response body while reporting how much of it has arrived. */
export async function readMacOSDynamicWallpaperResponse(
    response: Response,
    onProgress: (fraction: number | null) => void,
) {
    const total = Number.parseInt(
        response.headers.get('Content-Length') ?? '',
        10,
    );
    if (!response.body || !Number.isFinite(total) || total <= 0) {
        onProgress(null);
        return response.blob();
    }

    const reader = response.body.getReader();
    const chunks: BlobPart[] = [];
    let loaded = 0;
    onProgress(0);
    for (;;) {
        const { done, value } = await reader.read();
        if (done) {
            break;
        }
        chunks.push(value);
        loaded += value.byteLength;
        onProgress(Math.min(loaded / total, 1));
    }
    return new Blob(chunks, {
        type: response.headers.get('Content-Type') ?? '',
    });
}
