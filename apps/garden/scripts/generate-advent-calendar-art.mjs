// Builds the artwork of the winter advent calendar from the game's own block
// renders, so the calendar follows the models when they are restyled:
// the wrapped gifts on the doors, the advent tree of the scene, and the
// bulbs-only layer that lights the tree at night.
//
// Run from the repository root after the block images are regenerated:
//   pnpm --filter garden generate:advent-calendar-art
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../..',
);
const blocks = path.join(root, 'apps/www/public/assets/blocks');
const art = path.join(
    root,
    'packages/game/src/modals/advent/winter-advent-art',
);

/** Block render, output name and the longest edge of the trimmed artwork. */
const crops = [
    ['GiftBox_RedWhite', 'gift-red-white', 224],
    ['GiftBox_GreenGold', 'gift-green-gold', 224],
    ['GiftBox_BlueWhite', 'gift-blue-white', 224],
    ['GiftBox_PurpleSilver', 'gift-purple-silver', 224],
    ['GiftBox_WhiteGreen', 'gift-white-green', 224],
    ['GiftBox_GoldRed', 'gift-gold-red', 224],
    ['PineAdvent', 'advent-tree', 360],
];
const webp = { quality: 90, alphaQuality: 100 };
const clear = { r: 0, g: 0, b: 0, alpha: 0 };

function toHsv(red, green, blue) {
    const max = Math.max(red, green, blue);
    const delta = max - Math.min(red, green, blue);
    let hue = 0;
    if (delta > 0) {
        if (max === red) hue = ((green - blue) / delta) % 6;
        else if (max === green) hue = (blue - red) / delta + 2;
        else hue = (red - green) / delta + 4;
        hue *= 60;
        if (hue < 0) hue += 360;
    }
    return [hue, max === 0 ? 0 : delta / max, max / 255];
}

function ramp(value, from, width) {
    return Math.min(1, Math.max(0, (value - from) / width));
}

// Trim the empty margins of each render, scale it and pad it by 8 px.
for (const [block, name, edge] of crops) {
    const trimmed = await sharp(path.join(blocks, `${block}.webp`))
        .trim({ threshold: 1 })
        .toBuffer();
    await sharp(trimmed)
        .resize({ width: edge, height: edge, fit: 'inside' })
        .extend({ top: 8, bottom: 8, left: 8, right: 8, background: clear })
        .webp(webp)
        .toFile(path.join(art, `${name}.webp`));
}

// The lights of the tree: keep the saturated red, orange, yellow and blue
// bulbs, drop the pale body, the green garland and the trunk, and give each
// bulb a soft halo. The scene adds this layer on top of the tree at night.
const { data, info } = await sharp(path.join(art, 'advent-tree.webp'))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
const bulbs = Buffer.alloc(data.length);
for (let index = 0; index < data.length; index += 4) {
    const red = data[index];
    const green = data[index + 1];
    const blue = data[index + 2];
    const [hue, saturation, value] = toHsv(red, green, blue);
    const row = Math.floor(index / 4 / info.width);
    const trunk = row > info.height * 0.9;
    const garland = hue > 70 && hue < 175;
    const strength =
        trunk || garland
            ? 0
            : ramp(saturation, 0.42, 0.2) * ramp(value, 0.45, 0.2);
    bulbs[index] = Math.min(255, Math.round(red * 1.15));
    bulbs[index + 1] = Math.min(255, Math.round(green * 1.15));
    bulbs[index + 2] = Math.min(255, Math.round(blue * 1.15));
    bulbs[index + 3] = Math.round(data[index + 3] * strength);
}
const raw = {
    raw: { width: info.width, height: info.height, channels: 4 },
};
const sharpBulbs = await sharp(bulbs, raw).png().toBuffer();
const halo = await sharp(bulbs, raw).blur(5).png().toBuffer();
const wideHalo = await sharp(bulbs, raw).blur(11).png().toBuffer();
await sharp({
    create: {
        width: info.width,
        height: info.height,
        channels: 4,
        background: clear,
    },
})
    .composite([
        { input: wideHalo },
        { input: halo },
        { input: halo },
        { input: sharpBulbs },
    ])
    .webp(webp)
    .toFile(path.join(art, 'advent-tree-lights.webp'));
