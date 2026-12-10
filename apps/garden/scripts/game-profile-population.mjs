const gardenProfileGeneratedPlantFields = [
    'generatedPlantExpectedInstanceCount',
    'generatedPlantFieldCount',
    'generatedPlantInstanceCount',
    'generatedPlantVisibleFieldCount',
    'generatedPlantVisibleInstanceCount',
];

export function readGardenProfilePopulation(runtime, gardenProfile) {
    const stackCount =
        runtime?.stackCount ?? runtime?.profileGardenStackCount ?? null;
    const blockCount =
        runtime?.blockCount ?? runtime?.profileGardenBlockCount ?? null;
    const raisedBedCount =
        runtime?.raisedBedCount ?? runtime?.profileGardenRaisedBedCount ?? null;
    // The dense fixture adds raised beds only in its plant-heavy variant.
    // Require measured, populated garden counts before inferring an empty planting.
    const emptyFixture =
        (gardenProfile === 'dense' || gardenProfile === 'dense-autumn') &&
        Number.isSafeInteger(stackCount) &&
        stackCount > 0 &&
        Number.isSafeInteger(blockCount) &&
        blockCount > 0 &&
        raisedBedCount === 0;
    const plants = Object.fromEntries(
        gardenProfileGeneratedPlantFields.map((field) => [
            field,
            runtime?.[field] ?? (emptyFixture ? 0 : null),
        ]),
    );
    return { stackCount, blockCount, raisedBedCount, ...plants };
}
