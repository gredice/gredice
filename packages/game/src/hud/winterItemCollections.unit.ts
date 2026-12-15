import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    winterCollection,
    winterCollectionNames,
} from '@gredice/js/winterCollection';
import { getLocalSandboxBlockData } from '../localSandboxBlockData';
import {
    getWinterItemCollections,
    isWinterTrayMonth,
} from './winterItemCollections';

const sandbox = getLocalSandboxBlockData();

function published(names: readonly string[]) {
    return sandbox
        .filter((block) => names.includes(block.information.name))
        .map((block) => ({ ...block, prices: { sunflowers: 10 } }));
}

const namesIn = (groups: ReturnType<typeof getWinterItemCollections>) =>
    groups.flatMap((group) => group.entityNames);

test('a player is offered no winter item before its catalogue row is published', () => {
    for (const blockData of [undefined, null, [], sandbox])
        assert.deepEqual(
            getWinterItemCollections({ blockData, isSandbox: false }),
            [],
        );
    // Snow has been on sale for a year and does not open the group alone.
    assert.deepEqual(
        getWinterItemCollections({
            blockData: published(['Block_Snow', 'Block_Snow_Angle']),
            isSandbox: false,
        }),
        [],
    );
});

test('a partly published collection shows just the groups with something to buy', () => {
    assert.deepEqual(
        getWinterItemCollections({
            blockData: published(['WinterFox', 'WinterLakeIce', 'Block_Snow']),
            isSandbox: false,
        }),
        [
            { label: 'Zimske životinje', entityNames: ['WinterFox'] },
            {
                label: 'Snijeg i led',
                entityNames: ['WinterLakeIce', 'Block_Snow'],
            },
        ],
    );
});

test('every winter item is in one group, for players and in the sandbox', () => {
    for (const groups of [
        getWinterItemCollections({
            blockData: published(winterCollectionNames),
            isSandbox: false,
        }),
        getWinterItemCollections({ blockData: sandbox, isSandbox: true }),
    ]) {
        const names = namesIn(groups).filter((name) =>
            name.startsWith('Winter'),
        );
        assert.deepEqual(names.toSorted(), winterCollectionNames.toSorted());
    }
});

test('every winter item has a price and its own description', () => {
    for (const { name, information, sunflowers } of winterCollection) {
        assert.ok(Number.isInteger(sunflowers) && sunflowers > 0, name);
        assert.notEqual(
            information.fullDescription,
            information.shortDescription,
            name,
        );
    }
    const descriptions = winterCollection.map(
        ({ information }) => information.fullDescription,
    );
    assert.equal(new Set(descriptions).size, descriptions.length);
});

test('winter takes the seasonal place in the tray from December to February', () => {
    const months = Array.from({ length: 12 }, (_, month) => month).filter(
        (month) => isWinterTrayMonth(new Date(2026, month, 15)),
    );
    assert.deepEqual(months, [0, 1, 11]);
});
