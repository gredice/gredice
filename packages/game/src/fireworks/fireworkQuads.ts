import {
    CustomBlending,
    DataTexture,
    DynamicDrawUsage,
    Group,
    InstancedBufferAttribute,
    InstancedMesh,
    LinearFilter,
    LinearMipmapLinearFilter,
    Matrix4,
    MeshBasicMaterial,
    OneFactor,
    OneMinusSrcAlphaFactor,
    PlaneGeometry,
    RGBAFormat,
    SRGBColorSpace,
} from 'three';
import type { FireworkQuadTarget } from '../newYear/fireworks/fireworkField';

/**
 * How a star is drawn. The garden is bright at every hour, even its night
 * is a light violet, so added light alone washes out to white. Each star
 * covers what is behind it: at night with a soft glow around it, by day as
 * a clean spot of colour.
 */
export type FireworkLook = 'glow' | 'paint';

const textureSize = 64;
/** In front of the falling snow and the cloud band, which is order 38. */
const renderOrder = 39;
const glowCapacity = 32;

/**
 * Without smaller levels a thin trail breaks up into dots that flicker. The
 * graphics card would average them as light, but the canvas blends colours as
 * they are shown, and then every edge gets a pale outline.
 */
function createMipmaps(data: Uint8Array, size: number) {
    const levels = [{ data, height: size, width: size }];
    for (let from = data, width = size / 2; width >= 1; width /= 2) {
        const level = new Uint8Array(width * width * 4);
        const row = width * 2 * 4;
        for (let index = 0; index < level.length; index += 1) {
            const channel = index % 4;
            const x = Math.floor(index / 4) % width;
            const y = Math.floor(index / 4 / width);
            const corner = y * 2 * row + x * 8 + channel;
            level[index] = Math.round(
                (from[corner] +
                    from[corner + 4] +
                    from[corner + row] +
                    from[corner + row + 4]) /
                    4,
            );
        }
        levels.push({ data: level, height: width, width });
        from = level;
    }
    return levels;
}

function createDotTexture(
    shade: (distance: number) => readonly [value: number, alpha: number],
) {
    const data = new Uint8Array(textureSize * textureSize * 4);
    const center = (textureSize - 1) / 2;
    for (let y = 0; y < textureSize; y += 1) {
        for (let x = 0; x < textureSize; x += 1) {
            const [value, alpha] = shade(
                Math.min(1, Math.hypot(x - center, y - center) / center),
            );
            const index = (y * textureSize + x) * 4;
            data.fill(Math.round(value * 255), index, index + 3);
            data[index + 3] = Math.round(Math.min(1, alpha) * 255);
        }
    }
    const texture = new DataTexture(data, textureSize, textureSize, RGBAFormat);
    texture.mipmaps = createMipmaps(data, textureSize);
    texture.colorSpace = SRGBColorSpace;
    texture.magFilter = LinearFilter;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.needsUpdate = true;
    return texture;
}

function smooth(from: number, to: number, value: number) {
    const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return share * share * (3 - 2 * share);
}

/** The light a star adds, and how much of the garden behind it hides. */
const shades: Record<
    FireworkLook,
    (distance: number) => readonly [light: number, cover: number]
> = {
    glow: (distance) => {
        const cover = 1 - smooth(0.2, 0.5, distance);
        const skirt = 0.34 * (1 - distance * distance) ** 3;
        return [Math.max(cover, skirt), cover];
    },
    paint: (distance) => {
        const cover = 1 - smooth(0.8, 0.98, distance);
        // A slightly darker edge holds gold against a pale sky.
        return [cover * (1 - 0.2 * smooth(0.45, 0.8, distance)), cover];
    },
};

/** The flash of a fresh burst only adds light, and only at night. */
function shadeFlash(distance: number) {
    return [0.6 * (1 - distance * distance) ** 3, 0] as const;
}

function createQuads(name: string, capacity: number) {
    const geometry = new PlaneGeometry(1, 1);
    const material = new MeshBasicMaterial({
        blending: CustomBlending,
        blendDst: OneMinusSrcAlphaFactor,
        blendSrc: OneFactor,
        depthWrite: false,
        fog: false,
        toneMapped: false,
        transparent: true,
    });
    const mesh = new InstancedMesh(geometry, material, capacity);
    mesh.name = name;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    const colors = new InstancedBufferAttribute(
        new Float32Array(capacity * 3),
        3,
    );
    colors.setUsage(DynamicDrawUsage);
    mesh.instanceColor = colors;
    mesh.frustumCulled = false;
    mesh.renderOrder = renderOrder;
    // Fireworks are never picked, and a pick would walk every instance.
    mesh.raycast = () => {};
    mesh.count = 0;
    mesh.visible = false;
    const target: FireworkQuadTarget = {
        capacity,
        colors: new Float32Array(colors.array.buffer),
        matrices: new Float32Array(mesh.instanceMatrix.array.buffer),
    };
    return {
        material,
        mesh,
        target,
        show(count: number) {
            mesh.count = count;
            mesh.visible = count > 0;
            if (count === 0) return;
            for (const attribute of [mesh.instanceMatrix, colors]) {
                attribute.clearUpdateRanges();
                attribute.addUpdateRange(0, count * attribute.itemSize);
                attribute.needsUpdate = true;
            }
        },
        dispose() {
            mesh.dispose();
            geometry.dispose();
            material.dispose();
        },
    };
}

/** The two draws every firework in the scene shares. */
export function createFireworkQuads(capacity: number) {
    const stars = createQuads('Fireworks:Stars', capacity);
    const glows = createQuads('Fireworks:Glows', glowCapacity);
    const flash = createDotTexture(shadeFlash);
    const textures = {
        glow: createDotTexture(shades.glow),
        paint: createDotTexture(shades.paint),
    };
    const group = new Group();
    group.name = 'Fireworks';
    group.add(glows.mesh, stars.mesh);
    let look: FireworkLook = 'glow';
    glows.material.map = flash;
    stars.material.map = textures[look];

    return {
        group,
        glows,
        stars,
        getLook: () => look,
        setLook(next: FireworkLook) {
            if (look === next) return;
            look = next;
            stars.material.map = textures[look];
        },
        /** Puts the program, texture and buffers on the GPU, unseen. */
        warm() {
            const hidden = new Matrix4().makeScale(0, 0, 0);
            for (const { mesh, show } of [stars, glows]) {
                mesh.setMatrixAt(0, hidden);
                show(1);
            }
        },
        dispose() {
            group.removeFromParent();
            stars.dispose();
            glows.dispose();
            flash.dispose();
            textures.glow.dispose();
            textures.paint.dispose();
        },
    };
}

export type FireworkQuads = ReturnType<typeof createFireworkQuads>;
