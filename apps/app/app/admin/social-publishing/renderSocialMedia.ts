import type { SocialPublishTarget } from '../../(actions)/socialPublishPayload';
import { isVideo } from './composerModel';
import type { Placement } from './composerPlacements';
import {
    MAX_SOCIAL_MEDIA_SIZE_BYTES,
    uploadSocialFile,
} from './SocialMediaUploadField';
import { canPreviewMedia } from './SocialPreviewMedia';
import {
    drawStoryText,
    frameSizes,
    mediaPosition,
    type SocialFrame,
} from './socialFrame';

async function loadAsset(url: string) {
    if (!canPreviewMedia(url))
        throw new Error(
            'Za obrezivanje ili tekst na Storyju učitaj datoteku putem „Dodaj medije”.',
        );
    const response = await fetch(url, {
        credentials: 'omit',
        redirect: 'error',
        signal: AbortSignal.timeout(60000),
    });
    if (!response.ok || !response.body)
        throw new Error('Nije moguće preuzeti medij. Ponovno učitaj datoteku.');
    const chunks: BlobPart[] = [];
    const reader = response.body.getReader();
    let size = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_SOCIAL_MEDIA_SIZE_BYTES) {
            await reader.cancel();
            throw new Error('Za uređivanje odaberi medij do 100 MB.');
        }
        chunks.push(value);
    }
    return new Blob(chunks, {
        type: response.headers.get('content-type') ?? '',
    });
}

export async function renderSocialMedia(
    source: Blob,
    video: boolean,
    frame: SocialFrame | undefined,
    text: string,
) {
    const [width, height] = frameSizes[frame?.ratio ?? '9:16'];
    const overlay = document.createElement('canvas');
    if (text) {
        overlay.width = width;
        overlay.height = height;
        const context = overlay.getContext('2d');
        if (!context)
            throw new Error('Preglednik ne podržava uređivanje slika.');
        drawStoryText(context, text);
    }
    function draw(
        ctx: CanvasRenderingContext2D,
        sourceWidth: number,
        sourceHeight: number,
        paint: (x: number, y: number, width: number, height: number) => void,
    ) {
        const position = mediaPosition(
            width,
            height,
            sourceWidth,
            sourceHeight,
            frame,
        );
        ctx.fillStyle = 'black';
        ctx.fillRect(0, 0, width, height);
        paint(position.x, position.y, position.width, position.height);
        if (text) ctx.drawImage(overlay, 0, 0);
    }
    if (video || source.type.startsWith('video/')) {
        const { renderSocialVideo } = await import('./renderSocialVideo');
        return renderSocialVideo(source, width, height, draw);
    }
    if (source.type === 'image/gif')
        throw new Error('Za uređivanje GIF-a prvo ga pretvori u video.');
    const bitmap = await createImageBitmap(source);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    try {
        const context = canvas.getContext('2d');
        if (!context)
            throw new Error('Preglednik ne podržava uređivanje slika.');
        draw(context, bitmap.width, bitmap.height, (...position) =>
            context.drawImage(bitmap, ...position),
        );
    } finally {
        bitmap.close();
    }
    const jpeg = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.93),
    );
    if (!jpeg) throw new Error('Spremanje slike nije uspjelo.');
    return new File([jpeg], 'gredice.jpg', { type: jpeg.type });
}

export async function prepareSocialTargets(
    placements: Placement[],
    frames: { feed?: SocialFrame; story?: SocialFrame },
    files: Map<string, File>,
    onProcessing: (targetId: string) => void,
) {
    const rendered = new Map<string, string>();
    const targets: SocialPublishTarget[] = [];
    for (const { placement, attachments, target } of placements) {
        const text = placement === 'story' ? (target.body?.trim() ?? '') : '';
        const frame = frames[placement];
        if (!(frame || text) || !attachments.length) {
            targets.push(target);
            continue;
        }
        onProcessing(target.id);
        const urls: string[] = [];
        for (const url of attachments) {
            const key = JSON.stringify([url, frame, text]);
            let result = rendered.get(key);
            if (!result) {
                const source = files.get(url) ?? (await loadAsset(url));
                const file = await renderSocialMedia(
                    source,
                    isVideo(url),
                    frame,
                    text,
                );
                const uploaded = await uploadSocialFile(
                    file,
                    target.provider,
                    target.providerAccountKey,
                );
                result = uploaded.url;
                rendered.set(key, result);
            }
            urls.push(result);
        }
        targets.push({ ...target, mediaUrls: urls.join('\n') });
    }
    return targets;
}
