import type { AutumnLeafVariant } from '../../scene/autumnLeafClusterGeometry';

/** Only named top surfaces opt in. Narrow supports pin a single leaf
 * along the surface instead of choosing a seeded cluster rotation.
 */
export type AutumnLeafSurface = {
    id: string;
    position: readonly [number, number, number];
    gradientX?: number;
    gradientZ?: number;
    variant?: AutumnLeafVariant;
};

const benchSlatSurfaces: readonly AutumnLeafSurface[] = [
    { id: 'left', position: [-0.4, 0.065, 0], variant: 'single-x' },
    { id: 'right', position: [0.4, 0.065, 0], variant: 'single-x' },
];

// Part-local anchors follow the live rendered part.
export const autumnPartLeafSurfaces: Readonly<
    Record<string, readonly AutumnLeafSurface[]>
> = {
    WoodenBench_SeatSlatFront: benchSlatSurfaces,
    WoodenBench_SeatSlatCenter: benchSlatSurfaces,
    WoodenBench_SeatSlatBack: benchSlatSurfaces,
    OutletDisplayTable_TopPlanks: [
        { id: 'nw', position: [-0.27, 0.67, -0.255] },
        { id: 'ne', position: [0.27, 0.67, -0.255] },
        { id: 'sw', position: [-0.27, 0.67, 0.255] },
        { id: 'se', position: [0.27, 0.67, 0.255] },
    ],
    GardenBox_Lid_HingeOrigin: [
        { id: 'left', position: [-0.18, 0.06, 0.3] },
        { id: 'right', position: [0.21, 0.06, 0.3] },
    ],
    FenceGate_Posts: [
        { id: 'left', position: [-0.43, 0.55, 0], variant: 'single-x' },
        { id: 'right', position: [0.43, 0.55, 0], variant: 'single-z' },
    ],
    StoneFenceGate_Posts_Mesh: [
        { id: 'left', position: [-0.43, 0.68, 0] },
        { id: 'right', position: [0.43, 0.68, 0] },
    ],
    PolishedStoneFenceGate_Posts: [
        { id: 'left', position: [-0.43, 0.68, 0] },
        { id: 'right', position: [0.43, 0.68, 0] },
    ],
};

const giftBoxSurfaces: readonly AutumnLeafSurface[] = [
    { id: 'GiftBox_Box:nw', position: [-0.15, 0.5, -0.15] },
    { id: 'GiftBox_Box:se', position: [0.15, 0.5, 0.15] },
    { id: 'GiftBox_Box:sw', position: [-0.15, 0.5, 0.15] },
    { id: 'GiftBox_Box:ne', position: [0.15, 0.5, -0.15] },
];

// Block-local anchors include the asset's runtime scale and offset.
export const autumnLeafSurfaces: Readonly<
    Record<string, readonly AutumnLeafSurface[]>
> = {
    GiftBox_RedWhite: giftBoxSurfaces,
    GiftBox_GreenGold: giftBoxSurfaces,
    GiftBox_BlueWhite: giftBoxSurfaces,
    GiftBox_PurpleSilver: giftBoxSurfaces,
    GiftBox_GoldRed: giftBoxSurfaces,
    GiftBox_WhiteGreen: giftBoxSurfaces,
    Stool: [
        { id: 'Stool:seat-nw', position: [-0.13, 0.357412, -0.12] },
        { id: 'Stool:seat-se', position: [0.13, 0.357412, 0.12] },
        { id: 'Stool:seat-sw', position: [-0.13, 0.357412, 0.12] },
        { id: 'Stool:seat-ne', position: [0.13, 0.357412, -0.12] },
    ],
    // Stone_Medium is scaled [0.236, 0.269, 0.205] by both render paths;
    // the anchors sit on the rounded stone's top east and south of its summit.
    StoneMedium: [
        {
            id: 'Stone_Medium:top-east',
            position: [0.08, 0.3149, 0.06],
            gradientX: -0.186,
            gradientZ: -0.0217,
        },
        {
            id: 'Stone_Medium:top-south',
            position: [0, 0.3146, 0.12],
            gradientX: 0.0108,
            gradientZ: -0.2259,
        },
    ],
    // Stone_Large is scaled [0.263, 0.426, 0.291] by both render paths.
    StoneLarge: [
        // Just off the summit, so both rotations sit over the broad crown.
        {
            id: 'Stone_Large:top',
            position: [-0.01, 0.671, -0.05],
        },
    ],
    // Each U segment is expanded by the same footprint helper as RaisedBedInstances.
    Raised_Bed: [
        {
            id: 'Raised_Bed_U_2:rim-north',
            position: [0, 0.3, -0.43],
            variant: 'single-x',
        },
        {
            id: 'Raised_Bed_U_2:rim-south',
            position: [0, 0.3, 0.43],
            variant: 'single-x',
        },
        {
            id: 'Raised_Bed_U_2:rim-west-north',
            position: [-0.43, 0.3, -0.22],
            variant: 'single-z',
        },
        {
            id: 'Raised_Bed_U_2:rim-west-south',
            position: [-0.43, 0.3, 0.22],
            variant: 'single-z',
        },
    ],
    // The central post cap is identical and rotation-invariant in all connected variants.
    Fence: [
        { id: 'Fence:post-cap', position: [0, 0.55, 0], variant: 'single-x' },
    ],
};

export const autumnLeafEntityNames = Object.keys(autumnLeafSurfaces);
