import type { LocalSnowCoverArea } from '../snow/localSnowCover';
import type { GardenStack } from '../types/Stack';
import { resolveMagicSnowfallAreas } from './magicSnowfallAreas';

/**
 * The local snow cover of a garden: one area per patch of snow that holds a
 * magic snow block, the same rectangle its snow falls over
 * (`resolveMagicSnowfallAreas`). The cover is full over the patch and fades
 * out past its edge (`localSnowCoverStyle.fadeTiles`).
 *
 * An area keeps the id of its magic block as its key, so a patch that grows
 * or a block that moves stays one area and its cover glides instead of
 * starting over.
 */
export function resolveMagicSnowCoverAreas(
    stacks: readonly GardenStack[] | undefined,
): LocalSnowCoverArea[] {
    return resolveMagicSnowfallAreas(stacks).map((area) => ({
        key: area.block.id,
        x: area.x,
        z: area.z,
        halfWidth: area.width / 2,
        halfDepth: area.depth / 2,
    }));
}
