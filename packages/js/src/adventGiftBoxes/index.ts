export const adventTreeBlockName = 'PineAdvent';
export const adventTreeEntityId = '386';
export const advent2026GiftBoxVariant = 2026;
export const advent2026GiftBoxUnlockAt = '2026-12-24T23:00:00.000Z';

const adventGiftBoxBlocks = new Map([
    ['GiftBox_RedWhite', '389'],
    ['GiftBox_GreenGold', '390'],
    ['GiftBox_BlueWhite', '391'],
    ['GiftBox_PurpleSilver', '392'],
    ['GiftBox_GoldRed', '393'],
    ['GiftBox_WhiteGreen', '394'],
]);
const adventGiftBoxEntityIds = new Set(adventGiftBoxBlocks.values());

export function isAdventGiftBoxBlockName(name: string) {
    return adventGiftBoxBlocks.has(name);
}

export function isAdventGiftBoxEntityId(entityId: string) {
    return adventGiftBoxEntityIds.has(entityId);
}
