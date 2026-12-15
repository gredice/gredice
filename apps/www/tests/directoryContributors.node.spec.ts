import assert from 'node:assert/strict';
import test from 'node:test';
import { NextRequest } from 'next/server';

test('only published directory pages expose fresh public credits, with plant sections inherited by varieties', async (t) => {
    const catalogueReads: string[] = [];
    const lookups: number[] = [];
    const cache = new Map<string, unknown>();
    let published = true;
    const tables = ['entities', 'attribute_values'];
    t.mock.module('@gredice/storage', {
        exports: {
            publicCatalogTables: tables,
            publicReadCached: async (
                key: string,
                read: () => Promise<unknown>,
                dependencies: string[],
            ) => {
                assert.equal(dependencies, tables);
                assert.match(key, /^www:directory-credit-targets:v1:/u);
                if (!cache.has(key)) cache.set(key, await read());
                return cache.get(key);
            },
            getEntitiesFormatted: async (type: string) => {
                catalogueReads.push(type);
                if (type === 'plantSort') {
                    return [
                        { id: 2, information: { plant: { id: 1 } } },
                        { id: 3, information: { plant: { id: 42 } } },
                    ];
                }
                return published ? [{ id: 1 }] : [];
            },
        },
    });
    let displayName = 'Ana';
    t.mock.module('../lib/community/getEntityContributors.ts', {
        exports: {
            getEntityContributors: async (id: number) => {
                lookups.push(id);
                const contributors = [
                    {
                        publicId: `u_${id}`,
                        displayName,
                        avatarUrl: `/${displayName}.png`,
                        lastEditedAt: '2026-10-10T00:00:00Z',
                        editCount: 1,
                    },
                ];
                return {
                    contributors,
                    lastEditedAt: contributors[0].lastEditedAt,
                    sections: {
                        overview: contributors,
                        'new-disease': contributors,
                        'new-plant-tip': contributors,
                        'new-pest': contributors,
                    },
                };
            },
        },
    });
    const { GET } = await import('../app/api/directory-contributors/route');
    const get = async (query: string) => {
        const response = await GET(
            new NextRequest(
                `https://www.gredice.com/api/directory-contributors?${query}`,
            ),
        );
        assert.equal(
            response.headers.get('cache-control'),
            'private, no-store',
        );
        return response;
    };

    for (const query of [
        'type=unknown&id=1',
        'type=plant&id=-1',
        'type=plant&id=1.5',
        'type=plant&id=9007199254740992',
        'type=block',
    ]) {
        assert.equal((await get(query)).status, 400);
    }
    assert.deepEqual(catalogueReads, []);
    assert.equal((await get('type=plant&id=99')).status, 404);
    assert.equal((await get('type=plantSort&id=3')).status, 404);
    assert.deepEqual(lookups, []);

    const initial = await (await get('type=plantSort&id=2')).json();
    assert.equal(initial.contributors[0].displayName, 'Ana');
    assert.equal(initial.sections.overview[0].publicId, 'u_2');
    for (const section of ['new-plant-tip', 'new-disease', 'new-pest']) {
        assert.equal(initial.sections[section][0].publicId, 'u_1');
    }
    assert.deepEqual(lookups, [2, 1]);

    const readsBeforeRename = catalogueReads.length;
    displayName = 'Iva';
    const renamed = await (await get('type=plantSort&id=2')).json();
    assert.equal(renamed.contributors[0].displayName, 'Iva');
    assert.equal(renamed.sections.overview[0].avatarUrl, '/Iva.png');
    assert.equal(catalogueReads.length, readsBeforeRename);

    for (const type of [
        'plant',
        'block',
        'operation',
        'plantDisease',
        'plantPest',
    ]) {
        const page = await (await get(`type=${type}&id=1`)).json();
        assert.equal(page.contributors[0].publicId, 'u_1');
    }
    const beforeRemoval = lookups.length;
    published = false;
    cache.clear();
    assert.equal((await get('type=plant&id=1')).status, 404);
    assert.equal((await get('type=plantSort&id=2')).status, 404);
    assert.equal(lookups.length, beforeRemoval);
});
