import type { PlantSortData } from '@gredice/client';
import type { TutorialChecklistState } from '../../../packages/game/src/hooks/useTutorialChecklist';
import {
    buildCartItem,
    buildField,
    type FieldConfig,
    testSorts,
} from './raisedBedFieldHudScenarios';

export const raisedBedCloseupFixtureGardenId = 1;
export const raisedBedCloseupFixtureRaisedBedId = 1;
export const raisedBedCloseupFixtureBedName = 'Zabavna Plaža';
/** Opens the close-up, as a shared link to the bed does. */
export const raisedBedCloseupFixtureSearchParams = `?gredica=${encodeURIComponent(raisedBedCloseupFixtureBedName)}`;
/** Plant pictures are served by the spec from this origin. */
export const raisedBedCloseupFixtureImageOrigin =
    'https://raised-bed-closeup.test';

/** The one task of the fixture's tutorial checklist, in group `day-1`. */
export const raisedBedCloseupFixtureTutorialTaskKey = 'plant-first-plant';

const raisedBedBlockId = 'raised-bed-closeup';

/** The bed's block, as the game store holds it while its close-up is open. */
export const raisedBedCloseupFixtureBlock = {
    id: raisedBedBlockId,
    name: 'Raised_Bed',
    rotation: 0,
};

/**
 * The middle of the bed on the ground: its block stands on the garden's
 * origin and the bed reaches one block further along z.
 */
export const raisedBedCloseupFixtureBedCenter = { x: 0, z: 0.5 };
export const raisedBedCloseupFixtureDayTime = '2026-06-10T10:00:00+02:00';
export const raisedBedCloseupFixtureNightTime = '2026-06-10T23:30:00+02:00';
const fieldCount = 18;

export type RaisedBedCloseupFixtureBed =
    /** All 18 fields planted: growing, ready, stopped and with history. */
    | 'full'
    /**
     * Sixteen planted, one waiting in the basket and one empty, so quick
     * sowing, the basket and the tasks button all show.
     */
    | 'crowded';

function fixtureSort(
    sort: PlantSortData,
    id: number,
    name: string,
    picture: string,
): PlantSortData {
    return {
        ...sort,
        id,
        information: { ...sort.information, name },
        image: {
            cover: {
                url: `${raisedBedCloseupFixtureImageOrigin}/plants/${picture}.svg`,
            },
        },
    };
}

export const raisedBedCloseupFixtureSorts = [
    fixtureSort(testSorts.tomato, 101, 'Mrkva Nantes', 'carrot'),
    fixtureSort(testSorts.basil, 102, 'Luk Stuttgarter', 'onion'),
    fixtureSort(testSorts.lettuce, 103, 'Češnjak', 'garlic'),
    fixtureSort(testSorts.tomato, 104, 'Artičoka', 'artichoke'),
    fixtureSort(testSorts.basil, 105, 'Kupus', 'cabbage'),
    fixtureSort(testSorts.lettuce, 106, 'Brokula', 'broccoli'),
    fixtureSort(testSorts.tomato, 107, 'Bosiljak', 'basil'),
    fixtureSort(testSorts.basil, 108, 'Kadulja', 'sage'),
];

function daysBefore(time: string, days: number) {
    const date = new Date(time);
    date.setDate(date.getDate() - days);
    return date.toISOString();
}

function fixtureFields(bed: RaisedBedCloseupFixtureBed, time: string) {
    const configs: FieldConfig[] = [];
    for (let positionIndex = 0; positionIndex < fieldCount; positionIndex++) {
        const sort =
            raisedBedCloseupFixtureSorts[
                positionIndex % raisedBedCloseupFixtureSorts.length
            ];
        if (bed === 'crowded' && (positionIndex === 4 || positionIndex === 7)) {
            // Field 5 stays empty and field 8 waits in the basket.
            continue;
        }

        const isReady = positionIndex === 0 || positionIndex === 5;
        const isStopped = positionIndex === 9;
        const sowDaysAgo = 20 + positionIndex * 4;
        if (positionIndex === 13 || positionIndex === 14) {
            // An earlier, harvested plant: the field gets a history badge.
            configs.push({
                active: false,
                plantHarvestedDate: daysBefore(time, sowDaysAgo + 5),
                plantSortId: raisedBedCloseupFixtureSorts[3].id,
                plantSowDate: daysBefore(time, sowDaysAgo + 90),
                plantStatus: 'harvested',
                positionIndex,
                stoppedDate: daysBefore(time, sowDaysAgo + 5),
            });
        }
        configs.push({
            plantDeadDate: isStopped ? daysBefore(time, 2) : undefined,
            plantGrowthDate: daysBefore(time, sowDaysAgo - 8),
            plantReadyDate: isReady ? daysBefore(time, 1) : undefined,
            plantSortId: sort.id,
            plantSowDate: daysBefore(time, sowDaysAgo),
            plantStatus: isReady ? 'ready' : isStopped ? 'died' : 'sprouted',
            positionIndex,
        });
    }

    return configs.map((config, index) => buildField(config, index + 1));
}

function fixtureStacks() {
    const stacks = [];
    for (let z = -4; z <= 5; z++) {
        for (let x = -4; x <= 4; x++) {
            const blocks = [
                { id: `ground:${x}:${z}`, name: 'Block_Grass', rotation: 0 },
            ];
            if (x === 0 && z === 0) {
                blocks.push(raisedBedCloseupFixtureBlock);
            }
            stacks.push({ position: { x, y: 0, z }, blocks });
        }
    }

    return stacks;
}

export function raisedBedCloseupFixtureGarden(
    bed: RaisedBedCloseupFixtureBed,
    time: string,
) {
    return {
        id: raisedBedCloseupFixtureGardenId,
        name: 'Vrt uz more',
        isSandbox: false,
        isPublic: false,
        homeCamera: null,
        backgroundPalette: 'golden',
        farmId: null,
        location: { lat: 45.8, lon: 16 },
        raisedBeds: [
            {
                id: raisedBedCloseupFixtureRaisedBedId,
                name: raisedBedCloseupFixtureBedName,
                blockId: raisedBedBlockId,
                status: 'active',
                isValid: true,
                // A bed along the garden's z axis: the close-up camera turns it upright.
                orientation: 'horizontal',
                physicalId: '7',
                abandonReason: null,
                weedState: null,
                fields: fixtureFields(bed, time),
                plantings: [],
                appliedOperations: [],
                createdAt: '2026-05-01T08:00:00.000Z',
                updatedAt: '2026-05-01T08:00:00.000Z',
            },
        ],
        stacks: fixtureStacks(),
    };
}

/**
 * The tasks of the tutorial checklist: one still open on the crowded bed,
 * so the tasks button shows, and all done on the full one.
 */
export function raisedBedCloseupFixtureTutorialChecklist(
    bed: RaisedBedCloseupFixtureBed,
) {
    const completed = bed === 'full';
    const task = {
        actionTarget: 'field',
        claimable: false,
        claimedAt: completed ? '2026-06-01T08:00:00.000Z' : null,
        completed,
        completion: 'manual',
        description: 'Odaberi polje i posadi biljku.',
        groupId: 'day-1',
        key: raisedBedCloseupFixtureTutorialTaskKey,
        rewardSunflowers: 100,
        status: completed ? 'claimed' : 'available',
        title: 'Posadi prvu biljku',
    } satisfies TutorialChecklistState['groups'][number]['tasks'][number];

    return {
        groups: [
            {
                claimableCount: 0,
                completedCount: completed ? 1 : 0,
                description: 'Upoznaj svoj vrt.',
                id: 'day-1',
                tasks: [task],
                title: 'Dan 1',
                totalCount: 1,
            },
        ],
        totals: {
            availableSunflowers: 0,
            claimableCount: 0,
            completedCount: completed ? 1 : 0,
            earnedSunflowers: completed ? task.rewardSunflowers : 0,
            totalCount: 1,
        },
    } satisfies TutorialChecklistState;
}

/** The plant waiting in the basket on the crowded bed's field 8. */
export function raisedBedCloseupFixtureCartItems(
    bed: RaisedBedCloseupFixtureBed,
) {
    return bed === 'crowded'
        ? [
              buildCartItem({
                  id: 1,
                  positionIndex: 7,
                  sort: raisedBedCloseupFixtureSorts[2],
              }),
          ]
        : [];
}
