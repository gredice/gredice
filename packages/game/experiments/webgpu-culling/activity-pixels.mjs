import assert from 'node:assert/strict';
import { join } from 'node:path';

export const activityPixelRoles = [
    'Bird',
    'Bird-1',
    'Bird-2',
    'Butterfly',
    'grounding',
    'leaf',
    'water',
];

async function readPixels(sharp, output, file) {
    return sharp(join(output, file))
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
}

function assertSameDimensions(first, second) {
    for (const key of ['width', 'height', 'channels'])
        assert.equal(second.info[key], first.info[key], `Image ${key} differs`);
    assert.equal(first.info.channels, 4);
}

// A frozen pose must survive all the hide/restore passes pixel-for-pixel.
// Compare decoded RGBA to include the alpha channel and ignore PNG metadata.
export async function verifyActivityRestored(sharp, output, backend) {
    const [on, restored] = await Promise.all(
        ['settled', 'settled-restored'].map((name) =>
            readPixels(sharp, output, `${backend}-${name}.png`),
        ),
    );
    assertSameDimensions(on, restored);
    let changedPixels = 0;
    if (!on.data.equals(restored.data)) {
        for (let i = 0; i < on.data.length; i += 4) {
            for (let c = 0; c < 4; c++) {
                if (on.data[i + c] !== restored.data[i + c]) {
                    changedPixels++;
                    break;
                }
            }
        }
    }
    assert.equal(
        changedPixels,
        0,
        `${backend} restored view changed ${changedPixels} RGBA pixels`,
    );
    return { changedPixels, totalPixels: on.info.width * on.info.height };
}

// A same-backend subtraction isolates pixels that the submitted family actually
// affected, after depth, textures, lighting, blending and background occlusion.
export async function compareActivityPixels(sharp, output, role) {
    const [[glOn, glOff], [gpuOn, gpuOff]] = await Promise.all(
        ['webgl', 'webgpu'].map((backend) =>
            Promise.all(
                ['settled', `without-${role}`].map((name) =>
                    readPixels(sharp, output, `${backend}-${name}.png`),
                ),
            ),
        ),
    );
    for (const image of [glOff, gpuOn, gpuOff])
        assertSameDimensions(glOn, image);
    const { width, height } = glOn.info;
    const channelThreshold = 2;
    let webglPixels = 0,
        webgpuPixels = 0,
        union = 0,
        intersection = 0;
    let rgbError = 0,
        contributionError = 0;
    let left = width,
        top = height,
        right = 0,
        bottom = 0;
    const mask = Buffer.alloc(width * height * 3);
    for (let p = 0; p < width * height; p++) {
        const i = p * 4;
        let glPeak = 0,
            gpuPeak = 0,
            pixelError = 0,
            pixelContributionError = 0;
        for (let c = 0; c < 3; c++) {
            const glContribution = glOn.data[i + c] - glOff.data[i + c];
            const gpuContribution = gpuOn.data[i + c] - gpuOff.data[i + c];
            glPeak = Math.max(glPeak, Math.abs(glContribution));
            gpuPeak = Math.max(gpuPeak, Math.abs(gpuContribution));
            pixelError += Math.abs(glOn.data[i + c] - gpuOn.data[i + c]);
            pixelContributionError += Math.abs(
                glContribution - gpuContribution,
            );
        }
        const glVisible = glPeak > channelThreshold;
        const gpuVisible = gpuPeak > channelThreshold;
        if (!glVisible && !gpuVisible) continue;
        if (glVisible) webglPixels++;
        if (gpuVisible) webgpuPixels++;
        union++;
        if (glVisible && gpuVisible) intersection++;
        left = Math.min(left, p % width);
        right = Math.max(right, p % width);
        top = Math.min(top, Math.floor(p / width));
        bottom = Math.max(bottom, Math.floor(p / width));
        rgbError += pixelError;
        contributionError += pixelContributionError;
        mask[p * 3] = glVisible ? 255 : 0;
        mask[p * 3 + 1] = gpuVisible ? 255 : 0;
    }
    assert(
        webglPixels > 0 && webgpuPixels > 0,
        `${role} left no visible pixels: WebGL ${webglPixels}, WebGPU ${webgpuPixels}`,
    );
    assert(
        intersection / union > 0.8,
        `${role} pixel masks diverge: WebGL ${webglPixels}, WebGPU ${webgpuPixels}, shared ${intersection}`,
    );
    const region = { left: Math.max(0, left - 6), top: Math.max(0, top - 6) };
    region.width = Math.min(width, right + 7) - region.left;
    region.height = Math.min(height, bottom + 7) - region.top;
    const inputs = await Promise.all(
        [
            [glOn.data, 4],
            [gpuOn.data, 4],
            [mask, 3],
        ].map(([data, channels]) =>
            sharp(data, { raw: { width, height, channels } })
                .removeAlpha()
                .extract(region)
                .png()
                .toBuffer(),
        ),
    );
    await sharp({
        create: {
            width: region.width * 3,
            height: region.height,
            channels: 3,
            background: '#000',
        },
    })
        .composite(
            inputs.map((input, i) => ({
                input,
                left: i * region.width,
                top: 0,
            })),
        )
        .png()
        .toFile(join(output, `detail-${role}.png`));
    return {
        webglPixels,
        webgpuPixels,
        channelThreshold,
        union,
        intersection,
        overlap: intersection / union,
        rgbMeanAbsoluteError: rgbError / (3 * union),
        signedDeltaMeanAbsoluteError: contributionError / (3 * union),
        region,
    };
}
