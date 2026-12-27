import assert from 'node:assert/strict';
import test from 'node:test';
import { collectRevalidationPaths } from '../app/api/revalidate/directories/revalidationPaths.ts';

test('calendar edits invalidate the plant archive once and skip the redirect', () => {
    for (const entity of ['plant', 'plantSort'] as const) {
        const paths = collectRevalidationPaths([entity]).map(
            ({ path }) => path,
        );
        assert.equal(paths.filter((path) => path === '/biljke').length, 1);
        assert.equal(paths.includes('/kalendar-sjetve'), false);
    }
});

test('edits, renames and unpublishes invalidate all aliases of the affected detail pages', () => {
    for (const [pattern, dependencies] of [
        [
            '/biljke/[alias]',
            ['plant', 'plantSort', 'operation', 'plantDisease', 'plantPest'],
        ],
        [
            '/biljke/[alias]/sorte/[sortAlias]',
            [
                'plant',
                'plantSort',
                'operation',
                'plantDisease',
                'plantPest',
                'seed',
                'brand',
            ],
        ],
        ['/blokovi/[alias]', ['block']],
        ['/radnje/[alias]', ['operation', 'plant']],
        ['/bolesti/[alias]', ['plantDisease', 'plant', 'operation']],
        ['/stetnici/[alias]', ['plantPest', 'plant', 'operation']],
    ] as const) {
        for (const dependency of dependencies) {
            assert.ok(
                collectRevalidationPaths([dependency]).some(
                    ({ path, type }) => path === pattern && type === 'page',
                ),
                `${dependency} → ${pattern}`,
            );
        }
    }
});

test('seed changes revalidate plant-sort pages that render seed cards', () => {
    assert.ok(
        collectRevalidationPaths(['seed']).some(
            ({ path, type }) =>
                path === '/biljke/[alias]/sorte/[sortAlias]' && type === 'page',
        ),
    );
});

test('plant health changes revalidate plant-sort pages that inherit plant health', () => {
    for (const entityType of ['plantDisease', 'plantPest'] as const) {
        assert.ok(
            collectRevalidationPaths([entityType]).some(
                ({ path, type }) =>
                    path === '/biljke/[alias]/sorte/[sortAlias]' &&
                    type === 'page',
            ),
        );
    }
});

test('sunflower package changes revalidate package offer pages', () => {
    const paths = collectRevalidationPaths(['sunflowerPackage']);

    assert.ok(paths.some(({ path }) => path === '/suncokreti'));
    assert.ok(paths.some(({ path }) => path === '/cjenik'));
});

test('occasion changes revalidate the legal layout and sitemap', () => {
    assert.deepEqual(collectRevalidationPaths(['occasions']), [
        { path: '/legalno', type: 'layout' },
        { path: '/privacy', type: 'layout' },
        { path: '/sitemap.xml' },
    ]);
});

test('referenced models invalidate each directory that renders them', () => {
    for (const [model, paths] of [
        ['plant', ['/bolesti', '/stetnici', '/sjeme/brendovi']],
        ['plantSort', ['/biljke', '/sjeme/brendovi']],
        ['operation', ['/biljke/[alias]/sorte/[sortAlias]']],
        ['hqLocations', ['/']],
    ] as const) {
        const invalidated = new Set(
            collectRevalidationPaths([model]).map(({ path }) => path),
        );
        for (const path of paths)
            assert.ok(invalidated.has(path), `${model} → ${path}`);
    }
    assert.deepEqual(collectRevalidationPaths(['catalog']), [
        { path: '/', type: 'layout' },
    ]);
});

test('combined entity changes keep shared revalidation paths unique', () => {
    const paths = collectRevalidationPaths(['plantSort', 'seed']);
    const pathKeys = paths.map(({ path, type }) => `${type ?? 'path'}:${path}`);

    assert.equal(new Set(pathKeys).size, pathKeys.length);
});

test('sort and delivery price changes invalidate the public price list', () => {
    for (const type of ['plantSort', 'hqLocations'] as const) {
        assert.ok(
            collectRevalidationPaths([type]).some(
                ({ path }) => path === '/cjenik',
            ),
        );
    }
    assert.ok(
        collectRevalidationPaths(['hqLocations']).some(
            ({ path }) => path === '/dostava',
        ),
    );
});
