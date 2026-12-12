import { expect, test } from '@playwright/experimental-ct-react';
import {
    getPhysicalPositionOffset,
    getPlantDetailsPositionIndex,
    getRaisedBedPositionIndexesDescending,
} from './raisedBedPositionOrder';

test('places position 18 top-left and position 1 bottom-right', () => {
    expect(
        getRaisedBedPositionIndexesDescending(
            Array.from({ length: 18 }, (_, index) => index),
        ),
    ).toEqual(Array.from({ length: 18 }, (_, index) => 17 - index));
});

for (const positions of [[], [0, 2], Array.from({ length: 9 }, (_, i) => i)]) {
    test(`preserves all 18 physical spaces with ${positions.length} recorded fields`, () => {
        expect(getRaisedBedPositionIndexesDescending(positions)).toEqual(
            Array.from({ length: 18 }, (_, index) => 17 - index),
        );
    });
}

test('completes a partial top row so field 1 remains bottom-right', () => {
    expect(getRaisedBedPositionIndexesDescending([0, 18])).toEqual(
        Array.from({ length: 21 }, (_, index) => 20 - index),
    );
});

test('uses the recorded anchor for a selected footprint rather than its lowest membership', () => {
    // Fields 18, 17, 15, 14 have minimum membership index 13 and anchor index 17.
    const selectedPlant = {
        positionIndex: 13,
        planting: { anchorPositionIndex: 17 },
    };
    expect(getPlantDetailsPositionIndex(selectedPlant) + 1).toBe(18);
    expect(
        getPlantDetailsPositionIndex({ positionIndex: 13, planting: null }) + 1,
    ).toBe(14);
});

test('uses continuous display numbers only within the same physical bed and keeps local indices for commands', () => {
    const first = {
        id: 20,
        physicalId: '15',
        farmId: 1,
        gardenId: 2,
        accountId: 'a',
    };
    const second = { ...first, id: 23 };
    const beds = [
        second,
        { ...first, id: 13, accountId: 'b' },
        first,
        { ...first, id: 14, gardenId: 3 },
        { ...first, id: 15, farmId: 2 },
    ];
    expect(getPhysicalPositionOffset(first, beds)).toBe(0);
    const offset = getPhysicalPositionOffset(second, beds);
    expect([1, 9].map((n) => n + offset)).toEqual([10, 18]);
    expect(getPlantDetailsPositionIndex({ positionIndex: 0 })).toBe(0);
});
