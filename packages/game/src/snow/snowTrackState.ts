import type { BlockData } from '@gredice/client';
import { avatarStrideLength } from '../audio/footstepState';
import {
    type ActiveDragPreviewTargetOffset,
    type ActiveDragPreviewTransform,
    activeDragPreviewTargetMatches,
    findActiveDragPreviewTargetOffset,
} from '../dragPreviewIdentity';
import { getSlopedGroundNormalizedHeight } from '../entities/groundSurfaceHeight';
import {
    getContactShadowReceiverSnow,
    getContactShadowReceiverVisualTop,
} from '../entities/helpers/staticContactShadowProfiles';
import {
    magicSnowBlockName,
    resolveMagicSnowfallAreas,
    snowBlockNames,
} from '../entities/magicSnowfallAreas';
import { resolveContactShadowLift } from '../scene/contactShadowStyle';
import type { Block } from '../types/Block';
import type { GardenStack } from '../types/Stack';
import { getStackBlockHeight, getStackHeight } from '../utils/stackHeightCore';
import type { LocalSnowCoverField } from './localSnowCover';
import { snowCoverRules } from './snowCoverRules';

// Shared by all walkers in a scene, independent of how long they walk.
export const snowTrackLimit = 64;
export const reducedSnowTrackLimit = 20;
const clearLifetime = 22;
const snowyLifetime = 5;

export type StrideFootKind = 'boot' | 'paw';
export type FootKind = StrideFootKind | 'stoatPaw';
// Each row describes one oval in foot space, with lateral and forward offsets
// then half-width and half-length. A boot has a heel and sole, a paw three toes.
export const snowTrackShapes = {
    boot: [
        [0, -0.076, 0.056, 0.04],
        [0, 0.036, 0.063, 0.074],
    ],
    paw: [
        [0, -0.02, 0.044, 0.035],
        [-0.043, 0.025, 0.017, 0.022],
        [0, 0.042, 0.018, 0.023],
        [0.043, 0.025, 0.017, 0.022],
    ],
    // The exported stoat's ground contact measures 0.032 × 0.041.
    stoatPaw: [
        [0, -0.006, 0.012, 0.0145],
        [-0.0115, 0.0085, 0.0045, 0.006],
        [0, 0.0135, 0.0045, 0.007],
        [0.0115, 0.0085, 0.0045, 0.006],
    ],
} satisfies Record<FootKind, [number, number, number, number][]>;

export type StepSample = {
    x: number;
    y: number;
    z: number;
    time: number;
    grounded: boolean;
};
export type SnowContact = Pick<StepSample, 'x' | 'y' | 'z'> & {
    kind: FootKind;
    dx: number;
    dz: number;
};

export function createSnowStride(
    kind: StrideFootKind,
    emit: (contact: SnowContact) => void,
) {
    const stride = kind === 'boot' ? avatarStrideLength / 2 : 0.22;
    let previous: StepSample | undefined;
    let distance = 0;
    let side = 1;
    return (sample: StepSample) => {
        const last = previous;
        previous = sample.grounded ? sample : undefined;
        if (!sample.grounded || !last) {
            distance = 0;
            return;
        }
        const dt = sample.time - last.time;
        const length = Math.hypot(sample.x - last.x, sample.z - last.z);
        if (
            !Number.isFinite(dt + length + sample.y) ||
            dt <= 0 ||
            dt > 0.25 ||
            length > 5 * dt + 0.03 ||
            Math.abs(sample.y - last.y) > 0.45
        ) {
            distance = 0;
            return;
        }
        distance += length;
        if (distance < stride) return;
        distance %= stride;
        const dx = (sample.x - last.x) / length;
        const dz = (sample.z - last.z) / length;
        const offset = side * (kind === 'boot' ? 0.094 : 0.045);
        side *= -1;
        emit({
            kind,
            dx,
            dz,
            x: sample.x + dz * offset,
            y: sample.y,
            z: sample.z - dx * offset,
        });
    };
}

const snowTerrain: ReadonlySet<string> = new Set(snowBlockNames);
const packedSnow: ReadonlySet<string> = new Set([
    'WinterCliff',
    'WinterSnowSteps',
    'WinterSledTrack',
    'WinterSledTrackCurve',
    'WinterSledTrack_Angle',
]);

export function hasSnowTrackSurface(stacks: readonly GardenStack[]) {
    return stacks.some((stack) =>
        stack.blocks.some(
            ({ name }) => snowTerrain.has(name) || packedSnow.has(name),
        ),
    );
}

function cellKey(x: number, z: number) {
    return `${Math.round(x)}|${Math.round(z)}`;
}

type Carried = ActiveDragPreviewTargetOffset[] | undefined;
type Offset = ActiveDragPreviewTransform['relative'];

// Hover height and pointer deltas change continuously, but only picking up or
// releasing a block changes which surfaces and connected snow patches remain.
export function createSnowTrackSurfaceReader(
    stacks: readonly GardenStack[],
    data: BlockData[] | undefined | null,
) {
    let previous: Carried;
    let surfaces = snowTrackSurfaces(stacks, data);
    return (carried: Carried) => {
        if (
            previous !== carried &&
            (previous?.length !== carried?.length ||
                !carried?.every((target, i) =>
                    activeDragPreviewTargetMatches(previous?.[i], target),
                ))
        ) {
            surfaces = snowTrackSurfaces(stacks, data, carried);
            previous = carried;
        }
        return surfaces;
    };
}

/** Preserve the support identity across unrelated stack edits. */
export function snowTrackSurfaces(
    stacks: readonly GardenStack[],
    data: BlockData[] | undefined | null,
    carried?: ActiveDragPreviewTargetOffset[],
) {
    const cells = new Map<
        string,
        {
            key: string;
            snow: boolean;
            receiver: ReturnType<typeof getContactShadowReceiverSnow>;
            height: (x: number, z: number) => number;
        }
    >();
    const lifted = (stack: GardenStack, block: Block, blockIndex: number) =>
        Boolean(
            findActiveDragPreviewTargetOffset(carried, {
                blockId: block.id,
                blockIndex,
                stackPosition: stack.position,
            }),
        );
    // Falling snow follows a carried magic block. Lying cover stays put while
    // the drag is in progress, and can continue melting after the drop.
    const areas = stacks.some((stack) =>
        stack.blocks.some((block) => block.name === magicSnowBlockName),
    )
        ? resolveMagicSnowfallAreas(stacks, lifted)
        : [];
    const surfaces = { cells, areas };
    if (!data?.length) return surfaces;
    for (const stack of stacks) {
        const top = stack.blocks.at(-1)?.name;
        const supportIndex =
            stack.blocks.length -
            (top === 'WinterFox' || top === 'WinterStoat' ? 2 : 1);
        const block = stack.blocks[supportIndex];
        if (!block) continue;
        if (
            carried?.length &&
            stack.blocks.some(
                (piece, index) =>
                    index <= supportIndex && lifted(stack, piece, index),
            )
        )
            continue;
        const name = block.name;
        const snow = snowTerrain.has(name) || packedSnow.has(name);
        const receiver = getContactShadowReceiverSnow(
            snowTerrain.has(name)
                ? 'Block_Snow'
                : packedSnow.has(name) && name !== 'WinterCliff'
                  ? 'WinterSledTrack'
                  : name.replace(/_(?:Angle|(?:Reverse_)?Corner)$/, ''),
        );
        if (!snow && !receiver.maxThickness) continue;
        const base = getStackHeight(data, stack, block);
        const height = Math.max(
            getStackBlockHeight(data, stack, block, supportIndex),
            getContactShadowReceiverVisualTop(name),
        );
        const angle = (block.rotation * Math.PI) / 2;
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        const center = stack.position;
        cells.set(cellKey(center.x, center.z), {
            key: `${block.id}|${name}|${block.rotation}|${base}|${height}`,
            snow,
            receiver,
            height(x, z) {
                const u = x - center.x;
                const v = z - center.z;
                return (
                    base +
                    height *
                        (getSlopedGroundNormalizedHeight(
                            name,
                            u * c - v * s,
                            u * s + v * c,
                        ) ?? 1)
                );
            },
        });
    }
    return surfaces;
}

type SnowSurface = ReturnType<typeof snowTrackSurfaces>;
type Support = { cell: string; key: string; x: number; z: number };
type Footprint = SnowContact & {
    supports: Support[];
    age: number;
    remaining: number;
    riseX: number;
    riseZ: number;
    top: number;
};

type SnowConditions = {
    cover: number;
    snowfall: number;
    local?: Pick<LocalSnowCoverField, 'resolveCover'>;
};

function coverAt({ cover, local }: SnowConditions, x: number, z: number) {
    return Math.max(cover, local?.resolveCover(x, z) ?? 0);
}

// A grounded contact can share adjacent snow tiles, but no part of its sole
// should hang over a missing tile or step. Project each oval's bounds into
// world space, keeping only the distinct supports for later frame checks.
function supportedPrint(
    contact: SnowContact,
    { cells }: SnowSurface,
    conditions: SnowConditions,
) {
    const { x, y, z, dx, dz } = contact;
    const center = cellKey(x, z);
    const cell = cells.get(center);
    if (!cell) return;
    const cover = coverAt(conditions, x, z);
    const ground = cell.height(x, z);
    if (
        (!cell.snow && cover < snowCoverRules.ramp[1]) ||
        Math.abs(ground - y) > 0.15
    )
        return;
    const supports = [{ cell: center, key: cell.key, x, z }];
    const delta = 0.001;
    const riseX =
        (cell.height(x + delta, z) - cell.height(x - delta, z)) / (2 * delta);
    const riseZ =
        (cell.height(x, z + delta) - cell.height(x, z - delta)) / (2 * delta);
    if (Math.max(Math.abs(riseX), Math.abs(riseZ)) > 1) return;
    for (const [side, forward, width, length] of snowTrackShapes[
        contact.kind
    ]) {
        const cx = x + side * dz + forward * dx;
        const cz = z - side * dx + forward * dz;
        const rx = Math.hypot(width * dz, length * dx);
        const rz = Math.hypot(width * dx, length * dz);
        for (const px of [cx - rx, cx + rx]) {
            for (const pz of [cz - rz, cz + rz]) {
                const id = cellKey(px, pz);
                const under = cells.get(id);
                if (
                    !under ||
                    (!under.snow &&
                        coverAt(conditions, px, pz) < snowCoverRules.ramp[1])
                )
                    return;
                const projected = ground + (px - x) * riseX + (pz - z) * riseZ;
                if (Math.abs(under.height(px, pz) - projected) > 0.008) return;
                if (!supports.some((s) => s.cell === id))
                    supports.push({ cell: id, key: under.key, x: px, z: pz });
            }
        }
    }
    return {
        ...contact,
        supports,
        age: 0,
        remaining: 1,
        riseX,
        riseZ,
        top: ground + resolveContactShadowLift(cover, cell.receiver),
    };
}

export function createSnowTracks(limit: number) {
    const marks: Footprint[] = [];
    function place(
        contact: SnowContact,
        surfaces: SnowSurface,
        conditions: SnowConditions,
    ) {
        const mark = supportedPrint(contact, surfaces, conditions);
        if (!mark) return;
        if (marks.length >= limit) marks.shift();
        marks.push(mark);
    }

    function advance(
        dt: number,
        { cells, areas }: SnowSurface,
        conditions: SnowConditions,
        offset?: Offset,
    ) {
        let next = 0;
        for (const mark of marks) {
            const { x, z, supports } = mark;
            const cell = cells.get(supports[0].cell);
            if (
                !cell ||
                !supports.every((s) => {
                    const under = cells.get(s.cell);
                    return (
                        under?.key === s.key &&
                        (under.snow ||
                            coverAt(conditions, s.x, s.z) >=
                                snowCoverRules.ramp[1])
                    );
                })
            )
                continue;
            const cover = coverAt(conditions, x, z);
            const localFlakes = areas.some((area) => {
                const carry = area.lifted ? offset : undefined;
                const dx = x - area.x - (carry?.x ?? 0);
                const dz = z - area.z - (carry?.z ?? 0);
                return (
                    Math.abs(dx) <= area.width / 2 &&
                    Math.abs(dz) <= area.depth / 2
                );
            });
            const falling = localFlakes
                ? 1
                : Math.min(1, Math.max(0, conditions.snowfall));
            mark.age += dt;
            mark.remaining -=
                dt * ((1 - falling) / clearLifetime + falling / snowyLifetime);
            if (mark.remaining <= 0) continue;
            mark.top =
                cell.height(x, z) +
                resolveContactShadowLift(cover, cell.receiver);
            marks[next++] = mark;
        }
        marks.length = next;
    }
    return { marks, place, advance };
}
