export const frameSizes = {
    '1:1': [1080, 1080],
    '4:5': [1080, 1350],
    '16:9': [1920, 1080],
    '9:16': [1080, 1920],
} as const;

export type SocialFrame = {
    ratio: keyof typeof frameSizes;
    x: number;
    y: number;
};

export function mediaPosition(
    width: number,
    height: number,
    sourceWidth: number,
    sourceHeight: number,
    frame?: SocialFrame,
) {
    // Match object-fit and object-position in the preview.
    const scale = (frame ? Math.max : Math.min)(
        width / sourceWidth,
        height / sourceHeight,
    );
    const w = sourceWidth * scale;
    const h = sourceHeight * scale;
    return {
        x: ((width - w) * (frame?.x ?? 50)) / 100,
        y: ((height - h) * (frame?.y ?? 50)) / 100,
        width: w,
        height: h,
    };
}

export const storyTextLimit = 160;

// Native Story stickers need a manual finish. Use the same artwork in preview and export.
export function drawStoryText(ctx: CanvasRenderingContext2D, text: string) {
    const words = text.trim().split(/\s+/u).filter(Boolean);
    if (!words.length) return;
    ctx.save();
    const lines: string[] = [];
    const maxWidth = 900;
    ctx.font = 'bold 54px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let line = '';
    for (const word of words) {
        const next = line ? `${line} ${word}` : word;
        if (ctx.measureText(next).width <= maxWidth) {
            line = next;
            continue;
        }
        if (line) lines.push(line);
        line = '';
        for (const letter of Array.from(word)) {
            if (ctx.measureText(line + letter).width > maxWidth) {
                lines.push(line);
                line = '';
            }
            line += letter;
        }
    }
    if (line) lines.push(line);
    const step = Math.min(70, 1200 / lines.length);
    const y = 1510 - lines.length * step;
    const boxWidth =
        Math.max(...lines.map((part) => ctx.measureText(part).width)) + 72;
    ctx.fillStyle = 'rgba(0,0,0,0.78)';
    ctx.beginPath();
    ctx.roundRect(
        (1080 - boxWidth) / 2,
        y - 20,
        boxWidth,
        lines.length * step + 40,
        28,
    );
    ctx.fill();
    ctx.fillStyle = 'white';
    if (step < 70)
        ctx.font = `bold ${Math.floor(step * 0.76)}px Arial, sans-serif`;
    for (const [index, part] of lines.entries())
        ctx.fillText(part, 540, y + step * (index + 0.5), maxWidth);
    ctx.restore();
}
