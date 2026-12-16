import { SeededRNG } from '../../generators/plant/lib/rng';
import {
    rotateQuarter,
    sideOffsets,
    terrainTopY,
} from '../terrainRim/terrainShapes';
import type { DetailTile } from './terrainDetailTiles';

export type DetailShape = {
    x: number;
    y: number;
    z: number;
    width: number;
    height: number;
    depth: number;
    turn: number;
    tilt: number;
    color: string;
};

const tau = Math.PI * 2;
const reeds = ['#406626', '#54702b', '#758425', '#395721'];
const straw = ['#a5782c', '#ab802c', '#ad9039', '#917221'];
const moss = ['#446a25', '#55772f', '#406322', '#56712b'];
const dryClods = ['#724927', '#81542e', '#805833'];
const clods = ['#805930', '#946c40', '#896038'];
const bedClods = ['#71432c', '#603923', '#50301e'];
const gravel = ['#756354', '#685442', '#867460', '#706669', '#9c8565'];

// One rounded primitive with per-instance transforms and colour. A fan of
// narrow forms reads as reeds, flattened forms as pebbles, pads and petals.
export function detailShapes(
    tile: DetailTile,
    gardenId: number,
    density: number,
) {
    // Snow and polished slabs share the marks batch without solid instances.
    if (tile.surface === 'snow' || tile.surface === 'polishedStone') return [];
    const rng = new SeededRNG(`surface:${gardenId}:${tile.x}:${tile.z}`);
    const random = () => rng.nextFloat();
    const pick = (colors: string[]) =>
        colors[Math.floor(random() * colors.length)];
    const parts: DetailShape[] = [];
    const { top, edges, shore, surface } = tile;
    const full = density > 0.5;
    const mid = density >= 0.5;
    function shape(
        x: number,
        y: number,
        z: number,
        width: number,
        height: number,
        depth: number,
        color: string,
        turn = 0,
        tilt = 0,
    ) {
        parts.push({
            x: x + tile.x,
            y: y + terrainTopY(top, x, z) - (surface === 'gravel' ? 0.012 : 0),
            z: z + tile.z,
            width,
            height,
            depth,
            turn,
            tilt,
            color,
        });
    }
    function edge(mask: number, inset: number) {
        let side = Math.floor(random() * 4);
        for (let i = 0; i < 4 && mask && !(mask & (1 << side)); i++)
            side = (side + 1) % 4;
        const { x, z } = sideOffsets[side];
        const along = (random() - 0.5) * 0.55;
        return { x: x * inset - z * along, z: z * inset + x * along };
    }
    function cluster(
        x: number,
        z: number,
        palette: string[],
        size: number,
        n: number,
        scatter = 0.11,
    ) {
        for (let i = 0; i < n; i++) {
            const angle = random() * tau;
            const r = (0.45 + random() * 0.65) * size;
            const off = random() * scatter;
            shape(
                x + Math.cos(angle) * off,
                0.004,
                z + Math.sin(angle) * off,
                r,
                r * 0.42,
                r * 0.78,
                pick(palette),
                random() * tau,
            );
        }
    }
    function fan(
        x: number,
        z: number,
        scale: number,
        palette: string[],
        n: number,
    ) {
        const rotation = random() * tau;
        for (let i = 0; i < n; i++) {
            const a = rotation + (tau * i) / n;
            const length = (0.11 + random() * 0.11) * scale;
            const tilt = 0.27 + random() * 0.68;
            const d = length * Math.sin(tilt);
            shape(
                x + Math.sin(a) * d,
                length * Math.cos(tilt) - 0.011,
                z + Math.cos(a) * d,
                0.037 * scale,
                length,
                0.025 * scale,
                pick(palette),
                a,
                tilt,
            );
        }
    }
    if (surface === 'swampWater') {
        // Keep open water between small rafts. Pink blooms are occasional.
        if (random() > (edges ? 0.36 : 0.085)) return parts;
        const a = random() * tau;
        const x = 0.115 * Math.sin(a),
            z = 0.115 * Math.cos(a);
        shape(x, 0.012, z, 0.18, 0.017, 0.155, '#438133', a);
        if (mid)
            shape(
                -1.45 * x,
                0.009,
                -1.45 * z,
                0.119,
                0.014,
                0.102,
                '#537f2b',
                a,
            );
        if (mid && random() < 0.19) {
            for (let i = 0; i < 6; i++) {
                const t = (i * tau) / 6;
                shape(
                    x + Math.sin(t) * 0.051,
                    0.052,
                    z + Math.cos(t) * 0.051,
                    0.031,
                    0.06,
                    0.021,
                    i % 2 ? '#e57c92' : '#f7b0b0',
                    t,
                    1.14,
                );
            }
            shape(x, 0.063, z, 0.034, 0.03, 0.034, '#f1a925');
        }
    } else if (surface === 'swampDirt') {
        const { x, z } = edge(shore || edges, shore ? 0.24 : 0.19);
        cluster(x, z, moss, 0.123, full ? 4 : 2);
        if (shore || random() < 0.59) {
            fan(x, z, 0.79 + random() * 0.45, reeds, full ? 7 : 3);
            if (shore ? random() < 0.83 : random() < 0.25) {
                const stems = full && random() < 0.55 ? 2 : 1;
                for (let i = 0; i < stems; i++) {
                    const h = 0.35 + random() * 0.19;
                    const dx = x + (i ? 0.054 : -0.041);
                    shape(dx, h * 0.51, z, 0.014, h * 0.54, 0.014, '#506224');
                    shape(
                        dx,
                        h,
                        z,
                        0.036,
                        0.103,
                        0.036,
                        i ? '#783312' : '#6a310e',
                    );
                }
            }
        }
        // A second clump is occasional, leaving stretches of visible mud.
        if (full && random() < 0.4) {
            const p = edge(edges, 0.26);
            if (Math.hypot(p.x - x, p.z - z) < 0.34) {
                p.x = -x;
                p.z = -z;
            }
            cluster(p.x, p.z, moss, 0.095, 4);
            if (shore || random() < 0.56) fan(p.x, p.z, 0.72, reeds, 5);
        }
    } else if (surface === 'sand') {
        const dryEdge = edges & ~shore;
        if (dryEdge && random() < 0.63) {
            const p = edge(dryEdge, 0.29);
            fan(p.x, p.z, 0.55 + random() * 0.35, straw, full ? 7 : 4);
            cluster(p.x, p.z, ['#b99561', '#a78050', '#9f865f'], 0.05, 3);
        }
        if (shore && random() < 0.69) {
            const { x, z } = edge(shore, 0.29);
            const a = random() * tau;
            for (let i = -2; i <= 2; i++) {
                const t = a + i * 0.37;
                shape(
                    x + Math.sin(t) * 0.064,
                    0.015,
                    z + Math.cos(t) * 0.064,
                    0.022,
                    0.021,
                    0.076 - Math.abs(i) * 0.009,
                    i % 2 ? '#d18b6e' : '#f1c190',
                    t,
                );
            }
        }
    } else if (surface === 'stone') {
        // Keep moss on about one in three tiles, along a centre seam.
        if (random() < 0.31) {
            const a = (random() - 0.5) * 0.56;
            const [x, z] = random() < 0.5 ? [a, 0] : [0, a];
            cluster(x, z, moss, 0.096, full ? 6 : 3);
            if (full)
                for (let j = -2; j <= 2; j++) {
                    const along = j * 0.084;
                    shape(
                        x === 0 ? 0 : x + along,
                        0.008,
                        z === 0 ? 0 : z + along,
                        0.043,
                        0.028,
                        0.068,
                        pick(moss),
                        x === 0 ? 0 : Math.PI / 2,
                    );
                }
            if (full && random() < 0.36) fan(x, z, 0.4, reeds, 5);
        }
    } else if (surface === 'gravel') {
        for (let i = 0; i < (full ? 3 : 1); i++) {
            const p = edge(edges, 0.337);
            cluster(p.x, p.z, gravel, 0.07, mid ? 4 : 2);
        }
    } else if (surface === 'raisedBedSoil') {
        // One broad, low clod between each pair of rows. Keep the crest
        // below the 0.026 mulch surface and the roots clear of plant centres.
        const row = random() < 0.5 ? -0.135 : 0.135;
        for (let i = 0; i < (full ? 2 : 1); i++) {
            const [x, z] = rotateQuarter(
                [
                    (random() < 0.5 ? -0.115 : 0.165) +
                        rng.nextRange(-0.03, 0.03),
                    (i ? -row : row) + rng.nextRange(-0.02, 0.02),
                ],
                top.rotation,
            );
            const radius = rng.nextRange(0.061, 0.087);
            shape(
                x,
                0.003,
                z,
                radius,
                0.022,
                radius * 0.72,
                pick(bedClods),
                random() * tau,
            );
        }
    } else {
        // Leave stretches of open earth between clumps. Only the exposed
        // verge attracts tufts; internal grid lines should never collect them.
        if (random() > (edges ? 0.72 : 0.34)) return parts;
        const dry = surface === 'dryDirt';
        const verge = edges && random() < 0.68;
        const p = verge
            ? edge(edges, 0.31)
            : { x: rng.nextRange(-0.33, 0.33), z: rng.nextRange(-0.33, 0.33) };
        cluster(p.x, p.z, dry ? dryClods : clods, 0.05, full ? 4 : 2);
        if (verge && full && random() < 0.28)
            fan(p.x, p.z, 0.37, dry ? straw : reeds, 5);
    }
    return parts;
}
