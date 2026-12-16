/**
 * Pick and drag sizes of placeable blocks, and the visual heights of blocks
 * whose model height differs from a whole cell. Shared by
 * upsertBlockHitboxAttributes.ts and syncPublishedBlockValues.ts.
 */
export type HitboxSize = {
    width: number;
    height: number;
    depth: number;
};

const cell = (height: number): HitboxSize => ({
    width: 1,
    height,
    depth: 1,
});

export const blockHitboxes = {
    BaleHey: { width: 0.44, height: 0.36, depth: 0.82 },
    BirdHouse: { width: 0.72, height: 1.3, depth: 0.72 },
    ChickenCoop: { width: 0.76, height: 0.86, depth: 0.97 },
    RabbitHutch: { width: 0.89, height: 0.971, depth: 1.021 },
    HorseStable: { width: 1.869, height: 1.703, depth: 1.72 },
    CowShelter: { width: 1.88, height: 1.485, depth: 1.65 },
    GoatShelter: { width: 0.98, height: 1, depth: 0.979 },
    SheepFold: { width: 1.72, height: 1.445, depth: 1.52 },
    Goat: { width: 0.5, height: 0.72, depth: 0.72 },
    Block_Grass: cell(0.4),
    Block_Grass_Angle: cell(0.4),
    Block_Grass_Corner: cell(0.4),
    Block_Grass_Reverse_Corner: cell(0.4),
    Block_Ground: cell(0.4),
    Block_Ground_Angle: cell(0.4),
    Block_Ground_Corner: cell(0.4),
    Block_Ground_Reverse_Corner: cell(0.4),
    Block_Dry_Ground: cell(0.4),
    Block_Dry_Ground_Angle: cell(0.4),
    Block_Dry_Ground_Corner: cell(0.4),
    Block_Dry_Ground_Reverse_Corner: cell(0.4),
    Block_Sand: cell(0.4),
    Block_Sand_Angle: cell(0.4),
    Block_Sand_Corner: cell(0.4),
    Block_Sand_Reverse_Corner: cell(0.4),
    Block_Snow: cell(0.4),
    Block_Snow_Angle: cell(0.4),
    Block_Snow_Corner: cell(0.4),
    Block_Snow_Falling: cell(0.4),
    Block_Snow_Reverse_Corner: cell(0.4),
    Block_Water: cell(0.4),
    Bucket: { width: 0.45, height: 0.5, depth: 0.45 },
    Bush: { width: 0.72, height: 0.5, depth: 0.72 },
    CactusBarrel: { width: 0.78, height: 0.6, depth: 0.78 },
    CactusColumnCluster: { width: 0.72, height: 1, depth: 0.62 },
    CactusPricklyPear: { width: 0.66, height: 0.95, depth: 0.45 },
    CatPillow: { width: 0.95, height: 0.25, depth: 0.68 },
    Composter: { width: 0.82, height: 0.63, depth: 0.82 },
    DeadTreeStump: { width: 0.66, height: 0.6, depth: 0.66 },
    DeadTreeTall: { width: 1.4, height: 1.8, depth: 0.75 },
    DesertStoneLarge: { width: 0.75, height: 0.64, depth: 0.57 },
    DesertStoneMedium: { width: 0.62, height: 0.37, depth: 0.45 },
    DesertStoneSmall: { width: 0.41, height: 0.25, depth: 0.29 },
    DogHouse: { width: 0.78, height: 0.72, depth: 0.86 },
    Fence: cell(0.58),
    PolishedStoneFence: cell(0.68),
    StoneFence: cell(0.68),
    WhiteFence: cell(0.72),
    FireflyJar: { width: 0.5, height: 0.65, depth: 0.5 },
    GardenBox: { width: 0.96, height: 0.78, depth: 0.8 },
    GiftBox_BlueWhite: { width: 0.6, height: 0.62, depth: 0.6 },
    GiftBox_GoldRed: { width: 0.6, height: 0.62, depth: 0.6 },
    GiftBox_GreenGold: { width: 0.6, height: 0.62, depth: 0.6 },
    GiftBox_PurpleSilver: { width: 0.6, height: 0.62, depth: 0.6 },
    GiftBox_RedWhite: { width: 0.6, height: 0.62, depth: 0.6 },
    GiftBox_WhiteGreen: { width: 0.6, height: 0.62, depth: 0.6 },
    MulchCoconut: { width: 0.96, height: 0.08, depth: 0.96 },
    MulchHey: { width: 0.96, height: 0.08, depth: 0.96 },
    MulchWood: { width: 0.96, height: 0.08, depth: 0.96 },
    Pine: { width: 1.12, height: 2.77, depth: 1.12 },
    PineAdvent: { width: 1.12, height: 2.77, depth: 1.12 },
    PigletPen: { width: 0.94, height: 0.82, depth: 0.89 },
    PotBulbousNeck: { width: 0.56, height: 0.47, depth: 0.56 },
    PotHourglass: { width: 0.52, height: 0.43, depth: 0.5 },
    PotLowBowl: { width: 0.58, height: 0.22, depth: 0.58 },
    PotNarrowFootBowl: { width: 0.6, height: 0.35, depth: 0.6 },
    PotRoundedBowl: { width: 0.48, height: 0.39, depth: 0.48 },
    PotSquatRidged: { width: 0.53, height: 0.38, depth: 0.53 },
    PotStraightShortTub: { width: 0.45, height: 0.36, depth: 0.45 },
    PotTallSlenderCone: { width: 0.47, height: 0.58, depth: 0.45 },
    PotTallTapered: { width: 0.5, height: 0.5, depth: 0.48 },
    PotWideLippedCup: { width: 0.66, height: 0.45, depth: 0.66 },
    Raised_Bed: cell(0.35),
    SandcastleSmallA: { width: 0.74, height: 0.58, depth: 0.36 },
    Shade: cell(1.05),
    ShovelSmall: { width: 0.32, height: 1.03, depth: 0.16 },
    Snowman: { width: 0.42, height: 0.5, depth: 0.42 },
    StoneLarge: { width: 0.86, height: 0.69, depth: 0.82 },
    StoneMedium: { width: 0.69, height: 0.37, depth: 0.66 },
    StoneSmall: { width: 0.46, height: 0.24, depth: 0.51 },
    Stool: { width: 0.66, height: 0.39, depth: 0.66 },
    Tree: { width: 1.36, height: 2.38, depth: 1.43 },
    Tulip: { width: 0.24, height: 0.4, depth: 0.24 },
    WaterWell: { width: 1.22, height: 1.36, depth: 0.95 },
    WateringCan: { width: 1, height: 0.56, depth: 0.45 },
    WoodenHandLantern: { width: 0.44, height: 0.75, depth: 0.4 },
} satisfies Record<string, HitboxSize>;

export const blockVisualHeights = {
    Block_Grass_Angle: 0.4,
    Block_Grass_Corner: 0.4,
    Block_Grass_Reverse_Corner: 0.4,
    Block_Ground_Angle: 0.4,
    Block_Ground_Corner: 0.4,
    Block_Ground_Reverse_Corner: 0.4,
    Block_Dry_Ground_Angle: 0.4,
    Block_Dry_Ground_Corner: 0.4,
    Block_Dry_Ground_Reverse_Corner: 0.4,
    Block_Sand_Angle: 0.4,
    Block_Sand_Corner: 0.4,
    Block_Sand_Reverse_Corner: 0.4,
    ChickenCoop: 0.86,
    RabbitHutch: 0.971,
    HorseStable: 1.703,
    CowShelter: 1.485,
    GoatShelter: 1,
    SheepFold: 1.445,
    Goat: 0.72,
    PigletPen: 0.82,
    Stool: 0.39,
    // Model heights from the 2026 garden redesign.
    PaintRoller: 0.19,
    DeadTreeStump: 0.6,
    CatPillow: 0.25,
    StoneSmall: 0.24,
    StoneMedium: 0.37,
    StoneLarge: 0.69,
    DesertStoneSmall: 0.25,
    DesertStoneMedium: 0.37,
    DesertStoneLarge: 0.64,
    SandcastleSmallA: 0.58,
    WoodenHandLantern: 0.75,
} satisfies Record<string, number>;

/** The size attributes of each listed block, as stored in the CMS. */
export function getBlockSizeSpecs() {
    const specs = new Map<string, Record<string, string>>();
    for (const [name, hitbox] of Object.entries(blockHitboxes))
        specs.set(name, {
            'attributes.hitboxWidth': String(hitbox.width),
            'attributes.hitboxHeight': String(hitbox.height),
            'attributes.hitboxDepth': String(hitbox.depth),
        });
    for (const [name, height] of Object.entries(blockVisualHeights))
        specs.set(name, {
            ...specs.get(name),
            'attributes.height': String(height),
        });
    return [...specs].map(([name, attributes]) => ({ name, attributes }));
}
