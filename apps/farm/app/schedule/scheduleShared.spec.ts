import type { EntityStandardized } from '@gredice/storage';
import { expect, test } from '@playwright/test';
import { getScheduleLocationLabel } from './scheduleEntry';
import {
    formatTotalDuration,
    groupRaisedBedsForSchedule,
    isHarvestOperationData,
    isWateringOperationData,
    shouldDisplayScheduleOperation,
} from './scheduleShared';

const wateringOperationData = {
    id: 167,
    attributes: {
        visualReward: 'watering',
        stage: {
            id: 1,
            information: {
                name: 'maintenance',
                label: 'Održavanje',
            },
        },
    },
} satisfies EntityStandardized;

const harvestOperationData = {
    id: 169,
    attributes: {
        visualReward: 'harvest',
        stage: {
            id: 1,
            information: {
                name: 'maintenance',
                label: 'Održavanje',
            },
        },
    },
} satisfies EntityStandardized;

const maintenanceOperationData = {
    id: 12,
    attributes: {
        stage: {
            id: 2,
            information: {
                name: 'maintenance',
                label: 'Održavanje',
            },
        },
    },
} satisfies EntityStandardized;

test('identifies watering from its visual reward regardless of plant stage', () => {
    expect(isWateringOperationData(wateringOperationData)).toBe(true);
    expect(isWateringOperationData(maintenanceOperationData)).toBe(false);
    expect(isWateringOperationData(undefined)).toBe(false);
});

test('identifies harvest from its visual reward regardless of plant stage', () => {
    expect(isHarvestOperationData(harvestOperationData)).toBe(true);
    expect(isHarvestOperationData(maintenanceOperationData)).toBe(false);
    expect(isHarvestOperationData(undefined)).toBe(false);
});

test('moves only raised-bed watering and harvest into grouped schedule sections', () => {
    const raisedBedOperation = { raisedBedId: 42 };
    const farmOperation = { raisedBedId: null };

    expect(
        shouldDisplayScheduleOperation(
            raisedBedOperation,
            wateringOperationData,
            'watering',
        ),
    ).toBe(true);
    expect(
        shouldDisplayScheduleOperation(
            raisedBedOperation,
            wateringOperationData,
            'withoutGroupedOperations',
        ),
    ).toBe(false);
    expect(
        shouldDisplayScheduleOperation(
            raisedBedOperation,
            harvestOperationData,
            'harvest',
        ),
    ).toBe(true);
    expect(
        shouldDisplayScheduleOperation(
            raisedBedOperation,
            harvestOperationData,
            'watering',
        ),
    ).toBe(false);
    expect(
        shouldDisplayScheduleOperation(
            raisedBedOperation,
            harvestOperationData,
            'withoutGroupedOperations',
        ),
    ).toBe(false);
    expect(
        shouldDisplayScheduleOperation(
            raisedBedOperation,
            maintenanceOperationData,
            'withoutGroupedOperations',
        ),
    ).toBe(true);
    expect(
        shouldDisplayScheduleOperation(
            farmOperation,
            harvestOperationData,
            'withoutGroupedOperations',
        ),
    ).toBe(true);
});

test('keeps equally numbered physical beds and whole-farm work separate across farms', () => {
    const bed = {
        id: 4,
        physicalId: '4',
        farmId: 7,
        accountId: null,
        gardenId: null,
    };
    const groups = groupRaisedBedsForSchedule(
        [bed, { ...bed, id: 5, farmId: 8 }, { ...bed, id: 6 }],
        [4, 5, 6],
    );
    expect(
        groups.map((group) => group.raisedBeds.map((block) => block.id)),
    ).toEqual([[4, 6], [5]]);
    expect(getScheduleLocationLabel(true, 7)).toBe('Farma 7');
    expect(getScheduleLocationLabel(true, 8, 4)).toBe('Farma 8 · Gredica 4');
    expect(getScheduleLocationLabel(false, 7)).toBe('Cijela farma');
});

test('rounds daily totals up to minutes and omits empty units', () => {
    expect(formatTotalDuration(-3)).toBe('0 min');
    expect(formatTotalDuration(0)).toBe('0 min');
    expect(formatTotalDuration(14.1)).toBe('15 min');
    expect(formatTotalDuration(59.3)).toBe('1 h');
    expect(formatTotalDuration(80)).toBe('1 h 20 min');
});
