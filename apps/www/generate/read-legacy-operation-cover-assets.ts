import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import type { readOperationCoverIllustrations } from './read-operation-cover-illustrations';

export const legacyOperationCoverDirectory = new URL(
    '../public/assets/operation-icons/',
    import.meta.url,
);

const blockSnapshotDirectory = new URL(
    '../public/assets/blocks/',
    import.meta.url,
);
const legacyPublicUrl = 'https://www.gredice.com/assets/operation-icons/';
const canvasSize = 640;
const contentSize = Math.round(canvasSize * 0.72);
const transparent = { r: 0, g: 0, b: 0, alpha: 0 };

type LegacyCover = [fileName: string, bytes: Buffer];

const bottleSnapshots = [
    'LiquidPreparationBottleAphidControl.webp',
    'LiquidPreparationBottleBeetleControl.webp',
    'LiquidPreparationBottleDiseaseControl.webp',
    'LiquidPreparationBottleFertilizer.webp',
    'LiquidPreparationBottlePestControl.webp',
    'LiquidPreparationBottleSlugControl.webp',
    'LiquidPreparationBottleTomatoEggplantResistance.webp',
    'LiquidPreparationBottleVoleControl.webp',
    'LiquidPreparationBottleWeevilControl.webp',
];

async function repackageBottleSnapshot(fileName: string) {
    const source = await readFile(new URL(fileName, blockSnapshotDirectory));
    const artwork = await sharp(source)
        .trim({ background: transparent, threshold: 1 })
        .resize(contentSize, contentSize, { fit: 'inside' })
        .png()
        .toBuffer();

    return sharp({
        create: {
            width: canvasSize,
            height: canvasSize,
            channels: 4,
            background: transparent,
        },
    })
        .composite([{ input: artwork, gravity: 'centre' }])
        .webp({ quality: 90 })
        .toBuffer();
}

export async function readLegacyOperationCoverAssets(
    illustrations: Awaited<ReturnType<typeof readOperationCoverIllustrations>>,
) {
    const sameNameIllustrations = [...illustrations].filter(
        ([name, entry]) =>
            /^[A-Za-z][A-Za-z0-9_-]*$/u.test(name) &&
            entry.previousUrl === `${legacyPublicUrl}${name}.webp`,
    );

    const assets = await Promise.all([
        ...sameNameIllustrations.map(async ([name]): Promise<LegacyCover> => {
            const fileName = `${name}.webp`;
            const bytes = await readFile(
                new URL(
                    `illustrated/${fileName}`,
                    legacyOperationCoverDirectory,
                ),
            );
            return [fileName, bytes];
        }),
        ...bottleSnapshots.map(
            async (fileName): Promise<LegacyCover> => [
                fileName,
                await repackageBottleSnapshot(fileName),
            ],
        ),
    ]);

    return new Map(assets);
}
