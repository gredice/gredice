import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const inventoryRoutesSource = readFileSync(
    fileURLToPath(
        new URL('../../app/api/_handlers/inventoryRoutes.ts', import.meta.url),
    ),
    'utf8',
);

test('legacy GardenBox replacement cannot mint inventory from a request payload', () => {
    assert.doesNotMatch(inventoryRoutesSource, /\bsetGardenBoxInventory\b/u);

    const putStart = inventoryRoutesSource.search(
        /putGardenBoxesByGardenIdByBlockId:\s*route\(\s*'\/garden-boxes\/:gardenId\/:blockId'/u,
    );
    assert.ok(putStart >= 0);
    const remaining = inventoryRoutesSource.slice(putStart);
    const nextRoute = remaining.search(/\n\s*post\w+:\s*route\(/u);
    assert.ok(nextRoute > 0);

    const putRoute = remaining.slice(0, nextRoute);
    assert.match(putRoute, /GARDEN_BOX_INVENTORY_REPLACEMENT_DISABLED/u);
    assert.match(putRoute, /context\.header\('Allow', 'GET'\)/u);
    assert.match(putRoute, /405/u);
    assert.doesNotMatch(putRoute, /zValidator\('json'/u);
});
