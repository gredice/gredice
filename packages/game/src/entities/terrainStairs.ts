import {
    legacyStoneCornerStairsBlockName,
    stoneCornerStairsBlockName,
} from '@gredice/js/blocks';

export {
    legacyStoneCornerStairsBlockName,
    resolveCurrentTerrainBlockName,
    stoneCornerStairsBlockName,
} from '@gredice/js/blocks';

export const terrainStraightStairBlockNames = [
    'Block_Stone_Stairs',
    'Block_Polished_Stone_Stairs',
] as const;

export const terrainCornerStairBlockNames = [
    stoneCornerStairsBlockName,
    'Block_Polished_Stone_Stairs_Corner',
    legacyStoneCornerStairsBlockName,
] as const;

export function isTerrainStraightStairBlockName(blockName: string) {
    return terrainStraightStairBlockNames.some(
        (candidate) => candidate === blockName,
    );
}

export function isTerrainCornerStairBlockName(blockName: string) {
    return terrainCornerStairBlockNames.some(
        (candidate) => candidate === blockName,
    );
}

export function isTerrainStairBlockName(blockName: string) {
    return (
        isTerrainStraightStairBlockName(blockName) ||
        isTerrainCornerStairBlockName(blockName)
    );
}
