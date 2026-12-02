import type { MulchBlockName, MulchPieceDetail } from './mulchPatchGeometry';
import { raisedBedFrameInset } from './raisedBedMulchPlacement';

export type RaisedBedMulchRenderPatch<TInstance> = {
    blockName: MulchBlockName;
    instance: TInstance;
    mask: number;
    scale: [number, number, number];
};

export type RaisedBedMulchRenderGroup<TInstance> = {
    blockName: MulchBlockName;
    instances: TInstance[];
    key: string;
    mask: number;
    scale: [number, number, number];
};

function raisedBedMulchRenderGroupKey(
    patch: RaisedBedMulchRenderPatch<unknown>,
) {
    return [
        patch.blockName,
        patch.mask,
        patch.scale[0],
        patch.scale[1],
        patch.scale[2],
    ].join(':');
}

export function getRaisedBedMulchRenderGroups<TInstance>(
    patches: readonly RaisedBedMulchRenderPatch<TInstance>[],
) {
    const groups = new Map<string, RaisedBedMulchRenderGroup<TInstance>>();

    for (const patch of patches) {
        const key = raisedBedMulchRenderGroupKey(patch);
        const group = groups.get(key);
        if (group) {
            group.instances.push(patch.instance);
            continue;
        }

        groups.set(key, {
            blockName: patch.blockName,
            instances: [patch.instance],
            key,
            mask: patch.mask,
            scale: patch.scale,
        });
    }

    return [...groups.values()];
}

/** A patch this narrow covers one field of a raised bed, not the whole bed. */
const fieldMulchPatchMaxSize = 0.5;
/**
 * Pieces on a field patch are drawn larger than on a ground tile: a field is
 * under a third of a tile wide, and pieces at tile scale would turn into
 * noise on it. The patch shows the few pieces from the layout's middle.
 */
const fieldMulchPieceScale = 1.5;
/**
 * Pieces on a field patch stay on its bed, this far inside the edge of an
 * open side, in patch units. A field at the edge of the raised bed reaches
 * up to 0.03 under the frame, and its inset bed ends within a millimetre of
 * the frame's inner face, so a piece hanging over that edge would stand in
 * the planks. Every open side keeps the same limit, so fields that share a
 * mask still share a render group.
 */
const fieldMulchPieceOverhang = -0.01;
/**
 * A whole-bed patch lies inside the bed's frame. Its pieces are drawn a
 * little smaller, so the ones that reach over a ground tile's edge onto the
 * next tile stay inside the frame here and the bed is covered up to it.
 */
const bedMulchPieceScale = 0.91;

/**
 * How the mulch pieces lie on a raised-bed patch. Everything follows from
 * the group's mask and scale, so it adds no render groups.
 *
 * - A field patch shows larger pieces, turned by its mask so neighbouring
 *   fields, which have different masks, do not repeat.
 * - A whole-bed patch is stretched along the bed, so it repeats the layout
 *   along its long side instead of stretching the pieces. It covers the
 *   soil, which reaches a little under the frame, so its pieces keep inside
 *   the frame's inner faces.
 */
export function resolveRaisedBedMulchPieceOptions({
    mask,
    scale: [width, , depth],
}: Pick<RaisedBedMulchRenderGroup<unknown>, 'mask' | 'scale'>) {
    if (Math.max(width, depth) < fieldMulchPatchMaxSize) {
        return {
            pieceOverhang: fieldMulchPieceOverhang,
            pieceRepeat: [1, 1],
            pieceScale: fieldMulchPieceScale,
            pieceTurns: (mask ^ (mask >> 2) ^ (mask >> 5)) & 3,
        } satisfies RaisedBedMulchPieceOptions;
    }

    const tile = Math.min(width, depth);

    return {
        pieceRepeat: [
            Math.max(1, Math.round(width / tile)),
            Math.max(1, Math.round(depth / tile)),
        ],
        pieceScale: bedMulchPieceScale,
        pieceTurns: 0,
        pieceWallInset: [
            raisedBedFrameInset / width,
            raisedBedFrameInset / depth,
        ],
    } satisfies RaisedBedMulchPieceOptions;
}

/**
 * The pieces a raised-bed patch draws on a tier that draws `detail`. A
 * field patch keeps every piece on every tier: it shows only the few,
 * larger pieces from the layout's middle, and the low tier's thinner set
 * would leave a single chip on a field among mulched fields. The whole-bed
 * patch thins like a ground tile.
 */
export function resolveRaisedBedMulchPieceDetail(
    {
        scale: [width, , depth],
    }: Pick<RaisedBedMulchRenderGroup<unknown>, 'scale'>,
    detail: MulchPieceDetail,
): MulchPieceDetail {
    return Math.max(width, depth) < fieldMulchPatchMaxSize ? 'full' : detail;
}

export type RaisedBedMulchPieceOptions = {
    pieceOverhang?: number;
    pieceRepeat: [number, number];
    pieceScale: number;
    pieceTurns: number;
    pieceWallInset?: [number, number];
};
