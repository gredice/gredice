import type { Block } from '../types/Block';
import {
    type CardinalNeighbors,
    isFenceGateBlockName,
} from './fenceConnections';

export const fenceGateClosedVariant = 0;
export const fenceGateOpenVariant = 1;

/** A white fence supplies the picket at the end of every connecting arm. */
export function getWhiteGatePosts(fences: CardinalNeighbors, rotation: number) {
    // At rotation zero local +X points north. A quarter turn points east.
    const directions = [fences.n, fences.e, fences.s, fences.w];
    return {
        hinge: !directions[(rotation + 2) % 4],
        latch: !directions[rotation % 4],
    };
}

export function isFenceGateOpen(block: Pick<Block, 'name' | 'variant'>) {
    return (
        isFenceGateBlockName(block.name) &&
        block.variant === fenceGateOpenVariant
    );
}

export function getToggledFenceGateVariant(
    block: Pick<Block, 'name' | 'variant'>,
) {
    return isFenceGateOpen(block)
        ? fenceGateClosedVariant
        : fenceGateOpenVariant;
}
