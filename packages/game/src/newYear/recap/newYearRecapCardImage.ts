import type {
    NewYearRecapCard,
    NewYearRecapCardFact,
} from './newYearRecapContent';
import { newYearRecapPalette as palette } from './newYearRecapPalette';

export const newYearRecapCardSize = { width: 1080, height: 1350 };

const margin = 72;
const contentWidth = newYearRecapCardSize.width - margin * 2;
const centerX = newYearRecapCardSize.width / 2;

/** The garden and the fireworks in the hero, without the empty sky. */
const heroSubject = { centerX: 762, centerY: 498, width: 790, height: 800 };

type CardImages = {
    hero: ImageBitmap | null;
    logotype: HTMLImageElement | null;
    icons: ReadonlyMap<NewYearRecapCardFact['id'], HTMLImageElement>;
};

type Context = CanvasRenderingContext2D;

function createFont(weight: 600 | 800, size: number, family: string) {
    return `${weight} ${size}px ${family}`;
}

/** The largest size up to `size` at which the text fits the width. */
function fitFontSize(
    context: Context,
    text: string,
    {
        family,
        maxWidth,
        size,
        weight,
    }: { family: string; maxWidth: number; size: number; weight: 600 | 800 },
) {
    context.font = createFont(weight, size, family);
    const width = context.measureText(text).width;
    return width > maxWidth ? Math.floor((size * maxWidth) / width) : size;
}

/** One line, a little smaller if that helps, or two of the same length. */
function balanceLines(context: Context, text: string, maxWidth: number) {
    if (context.measureText(text).width <= maxWidth * 1.15) return [text];
    const words = text.split(' ');
    const splits = words
        .slice(1)
        .map((_, index) => [
            words.slice(0, index + 1).join(' '),
            words.slice(index + 1).join(' '),
        ]);
    const widest = (lines: string[]) =>
        Math.max(...lines.map((line) => context.measureText(line).width));
    return splits.reduce(
        (best, lines) => (widest(lines) < widest(best) ? lines : best),
        splits[0] ?? [text],
    );
}

function fillRoundedRect(
    context: Context,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
) {
    context.beginPath();
    context.moveTo(x + radius, y);
    context.arcTo(x + width, y, x + width, y + height, radius);
    context.arcTo(x + width, y + height, x, y + height, radius);
    context.arcTo(x, y + height, x, y, radius);
    context.arcTo(x, y, x + width, y, radius);
    context.closePath();
    context.fill();
}

/** One to six pieces in rows that stay full or centred. */
function getTileRows(count: number) {
    if (count === 0) return [];
    if (count <= 3) return [count];
    if (count === 4) return [2, 2];
    return [3, count - 3];
}

function getTileLayout(count: number) {
    const rows = getTileRows(count);
    const perRow = Math.max(0, ...rows);
    const gap = 24;
    // A single number may be large; six have to share the picture.
    const width =
        perRow === 3
            ? (contentWidth - gap * 2) / 3
            : perRow === 2
              ? (contentWidth - gap) / 2 - (rows.length > 1 ? 40 : 0)
              : 520;
    const height = perRow === 1 ? 250 : 184;
    const iconSize = perRow === 1 ? 148 : 112;
    // The artwork stands on the edge of its piece.
    const iconRise = Math.round(iconSize * 0.55);
    const rowHeight = height + iconRise + 22;
    return {
        gap,
        height,
        iconRise,
        iconSize,
        rowHeight,
        rows,
        totalHeight: rows.length * rowHeight - (rows.length ? 22 : 0),
        width,
    };
}

function drawTile(
    context: Context,
    fact: NewYearRecapCardFact,
    icon: HTMLImageElement | undefined,
    family: string,
    {
        height,
        iconRise,
        iconSize,
        width,
        x,
        y,
    }: {
        height: number;
        iconRise: number;
        iconSize: number;
        width: number;
        x: number;
        y: number;
    },
) {
    const middle = x + width / 2;
    context.fillStyle = palette.pieceRim;
    fillRoundedRect(context, x, y, width, height, 34);
    context.fillStyle = palette.piece;
    fillRoundedRect(context, x + 5, y + 5, width - 10, height - 16, 30);
    if (icon) {
        context.drawImage(
            icon,
            middle - iconSize / 2,
            y - iconRise,
            iconSize,
            iconSize,
        );
    }

    const large = iconSize > 120;
    const padding = 18;
    const labelSize = large ? 36 : 28;
    context.font = createFont(600, labelSize, family);
    const maxWidth = width - padding * 2;
    const lines = balanceLines(context, fact.label, maxWidth);
    const labelFit = Math.min(
        ...lines.map((line) =>
            fitFontSize(context, line, {
                family,
                maxWidth,
                size: labelSize,
                weight: 600,
            }),
        ),
    );
    const numberSize = fitFontSize(context, fact.value, {
        family,
        maxWidth,
        size: large ? 116 : lines.length > 1 ? 54 : 70,
        weight: 800,
    });

    // Number and label stand together in the middle of what the icon leaves.
    const lineHeight = labelFit * 1.12;
    const labelGap = lines.length > 1 ? 9 : 14;
    const blockHeight =
        numberSize * 0.74 + labelGap + lines.length * lineHeight;
    const top = y + iconSize - iconRise;
    const free = height - 14 - (iconSize - iconRise);
    const numberBaseline =
        top + Math.max(0, (free - blockHeight) / 2) + numberSize * 0.74;
    context.fillStyle = palette.pieceInk;
    context.font = createFont(800, numberSize, family);
    context.fillText(fact.value, middle, numberBaseline);
    context.fillStyle = palette.pieceSoftInk;
    context.font = createFont(600, labelFit, family);
    lines.forEach((line, index) => {
        context.fillText(
            line,
            middle,
            numberBaseline + labelGap + lineHeight * (index + 0.78),
        );
    });
}

function drawLogotype(context: Context, logotype: HTMLImageElement) {
    const height = 62;
    const width = Math.round((height * 163) / 44);
    // The brand file is green; the night needs it white.
    const canvas = document.createElement('canvas');
    canvas.width = width * 2;
    canvas.height = height * 2;
    const tint = canvas.getContext('2d');
    if (!tint) return;
    tint.drawImage(logotype, 0, 0, canvas.width, canvas.height);
    tint.globalCompositeOperation = 'source-in';
    tint.fillStyle = palette.ink;
    tint.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(canvas, margin, 1248, width, height);
}

function drawCard(
    context: Context,
    card: NewYearRecapCard,
    images: CardImages,
    family: string,
) {
    const { height, width } = newYearRecapCardSize;
    context.fillStyle = palette.sky;
    context.fillRect(0, 0, width, height);
    context.imageSmoothingQuality = 'high';
    context.textAlign = 'center';
    context.textBaseline = 'alphabetic';

    const headerBottom = card.membership ? 212 : 160;
    const wishBaseline = 1186;
    const tiles = getTileLayout(card.facts.length);
    const tilesBottom = wishBaseline - 78;
    const tilesTop = tilesBottom - tiles.totalHeight;

    if (images.hero) {
        // The garden fills what the numbers leave, a little behind them.
        const overlap = tiles.rows.length ? 34 : 0;
        const space = tilesTop + overlap - headerBottom;
        const scale = Math.min(
            space / heroSubject.height,
            width / heroSubject.width,
            1.2,
        );
        context.drawImage(
            images.hero,
            centerX - heroSubject.centerX * scale,
            headerBottom + space / 2 - heroSubject.centerY * scale,
            images.hero.width * scale,
            images.hero.height * scale,
        );
    }

    context.fillStyle = palette.ink;
    context.font = createFont(
        800,
        fitFontSize(context, card.title, {
            family,
            maxWidth: contentWidth,
            size: 80,
            weight: 800,
        }),
        family,
    );
    context.fillText(card.title, centerX, 138);
    if (card.membership) {
        context.fillStyle = palette.softInk;
        context.font = createFont(600, 34, family);
        context.fillText(card.membership, centerX, 196);
    }

    let drawn = 0;
    tiles.rows.forEach((count, row) => {
        const rowWidth = count * tiles.width + (count - 1) * tiles.gap;
        const y = tilesTop + row * tiles.rowHeight + tiles.iconRise;
        for (const [column, fact] of card.facts
            .slice(drawn, drawn + count)
            .entries()) {
            drawTile(context, fact, images.icons.get(fact.id), family, {
                ...tiles,
                x: centerX - rowWidth / 2 + column * (tiles.width + tiles.gap),
                y,
            });
        }
        drawn += count;
    });

    context.fillStyle = palette.gold;
    context.font = createFont(
        800,
        fitFontSize(context, card.wish, {
            family,
            maxWidth: contentWidth,
            size: 46,
            weight: 800,
        }),
        family,
    );
    context.fillText(card.wish, centerX, wishBaseline);

    if (images.logotype) drawLogotype(context, images.logotype);
    context.fillStyle = palette.ink;
    context.textAlign = 'right';
    context.font = createFont(800, 36, family);
    context.fillText('www.gredice.com', width - margin, 1293);
}

function loadImage(url: string) {
    return new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error(`Could not load ${url}`));
        image.src = url;
    });
}

/** A picture without one of its artworks is still worth sharing. */
function loadOptionalImage(url: string | null) {
    return url ? loadImage(url).catch(() => null) : null;
}

/**
 * The hero is also on the first page of the recap. While Safari decodes it
 * there, a second image element with the same address draws nothing at all,
 * so the picture decodes a copy of its own.
 */
async function loadHero(url: string) {
    try {
        const response = await fetch(url);
        return await createImageBitmap(await response.blob());
    } catch {
        return null;
    }
}

async function loadFonts(card: NewYearRecapCard, fontFamily: string) {
    // Only the first face: a missing local fallback can reject the whole stack.
    const family = fontFamily.split(',', 1)[0] ?? fontFamily;
    // The real text, so that the files with č, ć, đ, š and ž load too.
    const text = [
        card.title,
        card.membership,
        card.wish,
        'www.gredice.com',
        ...card.facts.flatMap(({ label, value }) => [label, value]),
    ].join(' ');
    await Promise.all([
        document.fonts.load(createFont(600, 40, family), text),
        document.fonts.load(createFont(800, 40, family), text),
    ]).catch(() => undefined);
}

/** Draws the picture and returns it as a PNG. */
export async function createNewYearRecapCardImage({
    card,
    fontFamily,
    heroUrl,
    iconUrls,
    logotypeUrl,
}: {
    card: NewYearRecapCard;
    fontFamily: string;
    heroUrl: string;
    iconUrls: ReadonlyMap<NewYearRecapCardFact['id'], string>;
    logotypeUrl: string;
}) {
    const [hero, logotype, icons] = await Promise.all([
        loadHero(heroUrl),
        loadOptionalImage(logotypeUrl),
        Promise.all(
            card.facts.map(async ({ id }) => ({
                id,
                image: await loadOptionalImage(iconUrls.get(id) ?? null),
            })),
        ),
        loadFonts(card, fontFamily),
    ]);

    const canvas = document.createElement('canvas');
    canvas.width = newYearRecapCardSize.width;
    canvas.height = newYearRecapCardSize.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D is not available');
    drawCard(
        context,
        card,
        {
            hero,
            logotype,
            icons: new Map(
                icons.flatMap(({ id, image }) => (image ? [[id, image]] : [])),
            ),
        },
        fontFamily,
    );
    return await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((blob) => {
            if (blob) resolve(blob);
            else reject(new Error('The recap picture could not be encoded'));
        }, 'image/png');
    });
}
