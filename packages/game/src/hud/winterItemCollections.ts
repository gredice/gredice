import type { BlockData } from '@gredice/client';
import {
    winterAnimalNames,
    type winterCollectionNames,
} from '@gredice/js/winterCollection';
import { isInternalSceneBlockData } from '../internalSceneBlockData';

type WinterItemName = (typeof winterCollectionNames)[number];

// Groups of ordinary individual purchases, as in `autumnItemCollections`.
const winterItemCollections: {
    label: string;
    names: readonly WinterItemName[];
    /** Pieces from the rest of the catalogue that complete the group. */
    companions?: readonly string[];
}[] = [
    {
        label: 'Zimske životinje',
        names: [...winterAnimalNames, 'WinterHollowTree'],
    },
    {
        label: 'Snježne igre',
        names: [
            'WinterSled',
            'WinterSnowHare',
            'WinterSnowFort',
            'WinterSkis',
            'WinterSnowballs',
            'WinterSkates',
        ],
    },
    {
        label: 'Snijeg i led',
        names: [
            'WinterLakeIce',
            'WinterMagicIce',
            'WinterIceBricks',
            'WinterSledTrack',
            'WinterSledTrackCurve',
            'WinterSledTrack_Angle',
            'WinterSnowSteps',
            'WinterCliff',
        ],
        companions: [
            'Block_Snow',
            'Block_Snow_Angle',
            'Block_Snow_Corner',
            'Block_Snow_Reverse_Corner',
        ],
    },
    {
        label: 'Zimski vrt',
        names: [
            'WinterHollyPot',
            'WinterSnowdrops',
            'WinterColdFrame',
            'WinterBerryShrub',
            'WinterWheelbarrow',
        ],
    },
    {
        label: 'Zimska staza',
        names: [
            'WinterIceLantern',
            'WinterSteppingStones',
            'WinterSnowBorder',
            'WinterSnowBorderCurve',
            'WinterGate',
            'WinterIceSwan',
        ],
    },
    {
        label: 'Blagdanski kutak',
        names: [
            'WinterFir',
            'WinterWheat',
            'WinterAdventWreath',
            'WinterLogReindeer',
        ],
    },
    {
        label: 'Adventski sajam',
        names: [
            'WinterFrituleStall',
            'WinterLicitarStand',
            'WinterCocoaTable',
            'WinterMandarins',
            'WinterPostbox',
        ],
    },
];

/**
 * The winter groups with something in them to place. An item counts once its
 * published catalogue row has a price; a sandbox previews every supported
 * model for free. A companion never opens a group alone.
 */
export function getWinterItemCollections({
    blockData,
    isSandbox,
}: {
    blockData: BlockData[] | null | undefined;
    isSandbox: boolean;
}) {
    const available = new Set(
        blockData
            ?.filter(
                (block) =>
                    !isInternalSceneBlockData(block) &&
                    (isSandbox || (block.prices.sunflowers ?? 0) > 0),
            )
            .map((block) => block.information.name),
    );
    return winterItemCollections.flatMap(
        ({ label, names, companions = [] }) => {
            const released = names.filter((name) => available.has(name));
            return released.length > 0
                ? [
                      {
                          label,
                          entityNames: [
                              ...released,
                              ...companions.filter((name) =>
                                  available.has(name),
                              ),
                          ],
                      },
                  ]
                : [];
        },
    );
}

/** December to February: the winter items take the seasonal place in the tray. */
export function isWinterTrayMonth(date: Date) {
    const month = date.getMonth();
    return month === 11 || month < 2;
}
